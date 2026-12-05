import { prisma } from "@/lib/db";
import {
  extractGoogleScholarUserId,
  extractOrcid,
  extractResearchGateProfileSlug,
  extractScopusAuthorId,
} from "@/lib/research/externalProfileMetrics";
import {
  normalizeDoi,
  normalizeTitle,
  titleYearKey,
} from "@/lib/research/intelligence/normalize";
import { cacheExtractedCount } from "@/lib/research/extractedPublications";
import {
  filterExtractedOnly,
  type ExtractedPublication,
  type PublicationSourceKind,
} from "@/lib/research/extractedPublicationsShared";
import { isResearchGateSourceEnabled } from "./flags";
import { readAllSourceCaches, toSourceView } from "./cache";
import type {
  GoogleScholarPayload,
  IndependentSource,
  OrcidPayload,
  ScopusPayload,
  SourceProfileView,
} from "./types";

function activeSources(): IndependentSource[] {
  const sources: IndependentSource[] = [
    "ORCID",
    "SCOPUS",
    "GOOGLE_SCHOLAR",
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
  | "GOOGLE_SCHOLAR";

export async function readIndependentSourceProfiles(userId: string): Promise<{
  sources: SourceProfileView[];
  links: {
    orcid: string | null;
    scopus: string | null;
    researchGate: string | null;
    googleScholar: string | null;
  };
}> {
  const linksRow = await prisma.researcherLinks.findUnique({
    where: { userId },
    select: {
      orcid: true,
      scopus: true,
      researchGate: true,
      googleScholar: true,
    },
  });
  const links = {
    orcid: linksRow?.orcid ?? null,
    scopus: linksRow?.scopus ?? null,
    researchGate: linksRow?.researchGate ?? null,
    googleScholar: linksRow?.googleScholar ?? null,
  };
  const currentIds: Record<ActiveSource, string | null> = {
    ORCID: extractOrcid(links.orcid),
    SCOPUS: extractScopusAuthorId(links.scopus),
    RESEARCHGATE: extractResearchGateProfileSlug(links.researchGate),
    GOOGLE_SCHOLAR: extractGoogleScholarUserId(links.googleScholar),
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

function mergeExtractedLists(
  lists: ExtractedPublication[][]
): ExtractedPublication[] {
  const byDoi = new Map<string, ExtractedPublication>();
  const byTitle = new Map<string, ExtractedPublication>();

  const mergeInto = (
    existing: ExtractedPublication,
    item: ExtractedPublication
  ): ExtractedPublication => ({
    ...existing,
    title:
      existing.title.length >= item.title.length ? existing.title : item.title,
    year: existing.year ?? item.year,
    citedByCount: Math.max(existing.citedByCount, item.citedByCount),
    doi: existing.doi ?? item.doi,
    venue: existing.venue ?? item.venue,
    openAlexUrl: existing.openAlexUrl ?? item.openAlexUrl,
    url: existing.url ?? item.url,
    sources: Array.from(new Set([...existing.sources, ...item.sources])),
    categories: Array.from(new Set([...existing.categories, ...item.categories])),
  });

  for (const list of lists) {
    for (const item of list) {
      if (!item.title?.trim()) continue;
      const doi = normalizeDoi(item.doi);
      if (doi) {
        const existing = byDoi.get(doi);
        byDoi.set(doi, existing ? mergeInto(existing, { ...item, doi }) : { ...item, doi });
        continue;
      }
      const key = titleYearKey(item.title, item.year);
      if (!normalizeTitle(item.title)) continue;
      const existing = byTitle.get(key);
      byTitle.set(key, existing ? mergeInto(existing, item) : { ...item });
    }
  }

  // اربط تطابق العنوان مع DOI إن وُجد DOI لاحقاً على نفس المفتاح
  for (const [key, item] of byTitle) {
    const doi = normalizeDoi(item.doi);
    if (!doi) continue;
    const existing = byDoi.get(doi);
    if (existing) {
      byDoi.set(doi, mergeInto(existing, item));
      byTitle.delete(key);
    } else {
      byDoi.set(doi, { ...item, doi });
      byTitle.delete(key);
    }
  }

  return [...byDoi.values(), ...byTitle.values()].sort((a, b) => {
    const ya = a.year ?? 0;
    const yb = b.year ?? 0;
    if (yb !== ya) return yb - ya;
    return a.title.localeCompare(b.title, "ar");
  });
}

function fromOrcidPayload(payload: OrcidPayload): ExtractedPublication[] {
  return payload.works.map((w) => ({
    title: w.title,
    year: w.year,
    citedByCount: 0,
    doi: w.doi,
    venue: w.journal,
    openAlexUrl: null,
    url: w.url,
    sources: ["orcid"] as PublicationSourceKind[],
    categories: [],
  }));
}

function fromScopusPayload(payload: ScopusPayload): ExtractedPublication[] {
  return payload.documents.map((d) => ({
    title: d.title,
    year: d.year,
    citedByCount: typeof d.citedByCount === "number" ? d.citedByCount : 0,
    doi: d.doi,
    venue: d.publicationName,
    openAlexUrl: null,
    url: d.url,
    sources: ["scopus"] as PublicationSourceKind[],
    categories: [],
  }));
}

function fromGoogleScholarPayload(
  payload: GoogleScholarPayload
): ExtractedPublication[] {
  return payload.publications.map((p) => ({
    title: p.title,
    year: p.year,
    citedByCount: typeof p.citedBy === "number" ? p.citedBy : 0,
    doi: null,
    venue: p.venue,
    openAlexUrl: null,
    url: p.url,
    sources: ["googlescholar"] as PublicationSourceKind[],
    categories: [],
  }));
}

/**
 * منشورات مستخرجة من ORCID + Scopus + Google Scholar
 * مع إزالة التكرار (DOI ثم العنوان+السنة) واستبعاد ما يطابق البحوث اليدوية.
 */
export async function getOrcidExtractedPublicationsForPlatform(
  userId: string
): Promise<ExtractedPublication[]> {
  const [{ sources }, manual] = await Promise.all([
    readIndependentSourceProfiles(userId),
    prisma.research.findMany({
      where: { researcherId: userId },
      select: { doi: true, title: true, year: true },
    }),
  ]);

  const lists: ExtractedPublication[][] = [];
  for (const view of sources) {
    if (!view.payload || view.status === "STALE") continue;
    if (view.payload.source === "ORCID") {
      lists.push(fromOrcidPayload(view.payload));
    } else if (view.payload.source === "SCOPUS") {
      lists.push(fromScopusPayload(view.payload));
    } else if (view.payload.source === "GOOGLE_SCHOLAR") {
      lists.push(fromGoogleScholarPayload(view.payload));
    }
  }

  const merged = mergeExtractedLists(lists);

  const manualDois = new Set(
    manual
      .map((r) => normalizeDoi(r.doi))
      .filter((d): d is string => Boolean(d))
  );
  const manualTitles = new Set(
    manual.map((r) => titleYearKey(r.title, r.year)).filter((k) => !k.startsWith("::"))
  );

  const items = filterExtractedOnly(
    merged.filter((item) => {
      const doi = normalizeDoi(item.doi);
      if (doi && manualDois.has(doi)) return false;
      const key = titleYearKey(item.title, item.year);
      if (manualTitles.has(key)) return false;
      return true;
    })
  );

  await cacheExtractedCount(userId, items.length);
  return items;
}
