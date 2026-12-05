import { prisma } from "@/lib/db";
import {
  extractGoogleScholarUserId,
  extractOrcid,
  extractResearchGateProfileSlug,
  extractScopusAuthorId,
  extractWebOfScienceResearcherId,
} from "@/lib/research/externalProfileMetrics";
import { normalizeDoi } from "@/lib/research/intelligence/normalize";
import {
  filterExtractedOnly,
  type ExtractedPublication,
} from "@/lib/research/extractedPublicationsShared";
import { isResearchGateSourceEnabled } from "./flags";
import { readAllSourceCaches, toSourceView } from "./cache";
import type {
  IndependentSource,
  OrcidPayload,
  SourceProfileView,
} from "./types";

function activeSources(): IndependentSource[] {
  const sources: IndependentSource[] = [
    "ORCID",
    "SCOPUS",
    "GOOGLE_SCHOLAR",
    "WEB_OF_SCIENCE",
  ];
  if (isResearchGateSourceEnabled()) {
    sources.splice(2, 0, "RESEARCHGATE");
  }
  return sources;
}

type ActiveSource =
  | "ORCID"
  | "SCOPUS"
  | "RESEARCHGATE"
  | "GOOGLE_SCHOLAR"
  | "WEB_OF_SCIENCE";

export async function readIndependentSourceProfiles(userId: string): Promise<{
  sources: SourceProfileView[];
  links: {
    orcid: string | null;
    scopus: string | null;
    researchGate: string | null;
    googleScholar: string | null;
    webOfScience: string | null;
  };
}> {
  const linksRow = await prisma.researcherLinks.findUnique({
    where: { userId },
    select: {
      orcid: true,
      scopus: true,
      researchGate: true,
      googleScholar: true,
      webOfScience: true,
    },
  });
  const links = {
    orcid: linksRow?.orcid ?? null,
    scopus: linksRow?.scopus ?? null,
    researchGate: linksRow?.researchGate ?? null,
    googleScholar: linksRow?.googleScholar ?? null,
    webOfScience: linksRow?.webOfScience ?? null,
  };
  const currentIds: Record<ActiveSource, string | null> = {
    ORCID: extractOrcid(links.orcid),
    SCOPUS: extractScopusAuthorId(links.scopus),
    RESEARCHGATE: extractResearchGateProfileSlug(links.researchGate),
    GOOGLE_SCHOLAR: extractGoogleScholarUserId(links.googleScholar),
    WEB_OF_SCIENCE: extractWebOfScienceResearcherId(links.webOfScience),
  };

  const rows = await readAllSourceCaches(userId);
  const freshMap = new Map(rows.map((r) => [r.source, r]));

  const sources: SourceProfileView[] = activeSources().map((source) => {
    const key = source as ActiveSource;
    const row = freshMap.get(source) ?? null;
    const view = toSourceView(row, currentIds[key]);
    if (view) return { ...view, source };
    return {
      source,
      externalId: currentIds[key],
      profileUrl: null,
      status: currentIds[key] ? "STALE" : "MISSING_LINK",
      syncing: false,
      fetchedAt: null,
      expiresAt: null,
      errorCode: currentIds[key] ? null : "MISSING_LINK",
      errorMessage: currentIds[key]
        ? "لا توجد بيانات مخزّنة — اضغط تحديث."
        : "لم تتم إضافة رابط هذا المصدر في الروابط البحثية.",
      payload: null,
    };
  });

  return { sources, links };
}

export async function getOrcidWorksFromCache(
  userId: string
): Promise<OrcidPayload | null> {
  const { sources } = await readIndependentSourceProfiles(userId);
  const orcid = sources.find((s) => s.source === "ORCID");
  if (!orcid?.payload || orcid.payload.source !== "ORCID") return null;
  if (orcid.status === "STALE" || orcid.externalId !== orcid.payload.externalId) {
    return null;
  }
  return orcid.payload;
}

/** ORCID works for CV / research activities, deduped against manual Research. */
export async function getOrcidExtractedPublicationsForPlatform(
  userId: string
): Promise<ExtractedPublication[]> {
  const payload = await getOrcidWorksFromCache(userId);
  if (!payload) return [];

  const manual = await prisma.research.findMany({
    where: { researcherId: userId },
    select: { doi: true },
  });
  const manualDois = new Set(
    manual
      .map((r) => normalizeDoi(r.doi))
      .filter((d): d is string => Boolean(d))
  );

  const items: ExtractedPublication[] = [];
  for (const w of payload.works) {
    const doi = normalizeDoi(w.doi);
    if (doi && manualDois.has(doi)) continue;
    items.push({
      title: w.title,
      year: w.year,
      citedByCount: 0,
      doi: w.doi,
      venue: w.journal,
      openAlexUrl: null,
      url: w.url,
      sources: ["orcid"],
      categories: [],
    });
  }
  return filterExtractedOnly(items);
}
