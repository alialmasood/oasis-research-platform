import { prisma } from "@/lib/db";
import {
  extractGoogleScholarUserId,
  extractOrcid,
  extractResearchGateProfileSlug,
  extractScopusAuthorId,
} from "@/lib/research/externalProfileMetrics";
import {
  normalizeDoi,
  titleYearKey,
} from "@/lib/research/intelligence/normalize";
import { groupPublications } from "@/lib/research/publicationDedupe";
import { cacheExtractedCount } from "@/lib/research/extractedPublications";
import {
  filterExtractedOnly,
  type ExtractedPublication,
  type PublicationSourceKind,
} from "@/lib/research/extractedPublicationsShared";
import { isGoogleScholarSourceEnabled, isResearchGateSourceEnabled } from "./flags";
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
    "OPENALEX",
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
  | "OPENALEX"
  | "GOOGLE_SCHOLAR";

const INVALID_LINK_MESSAGE: Record<ActiveSource, string> = {
  ORCID:
    "رابط ORCID المحفوظ غير صالح. الصيغة الصحيحة: https://orcid.org/0000-0000-0000-0000",
  SCOPUS:
    "رابط Scopus المحفوظ لا يحتوي Author ID. افتح صفحة المؤلف وانسخ رابطها، مثل: https://www.scopus.com/authid/detail.uri?authorId=…",
  OPENALEX:
    "رابط ORCID المحفوظ غير صالح، وهو مطلوب لجلب مؤشرات OpenAlex.",
  RESEARCHGATE:
    "رابط ResearchGate المحفوظ غير صالح. الصيغة الصحيحة: https://www.researchgate.net/profile/…",
  GOOGLE_SCHOLAR:
    "رابط Google Scholar المحفوظ ليس رابط ملف باحث. الصيغة الصحيحة: https://scholar.google.com/citations?user=…",
};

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
    OPENALEX: extractOrcid(links.orcid),
    RESEARCHGATE: extractResearchGateProfileSlug(links.researchGate),
    GOOGLE_SCHOLAR: extractGoogleScholarUserId(links.googleScholar),
  };

  const rawLinks: Record<ActiveSource, string | null> = {
    ORCID: links.orcid,
    SCOPUS: links.scopus,
    OPENALEX: links.orcid,
    RESEARCHGATE: links.researchGate,
    GOOGLE_SCHOLAR: links.googleScholar,
  };

  const rows = await readAllSourceCaches(userId);
  const freshMap = new Map(rows.map((r) => [r.source, r]));

  const views: SourceProfileView[] = activeSources().map((source) => {
    const key = source as ActiveSource;
    const row = freshMap.get(source) ?? null;
    const view = toSourceView(row, currentIds[key]);
    // الرابط محفوظ لكن لا يمكن استخراج المعرّف منه — ليس "لم تتم الإضافة".
    if (!currentIds[key] && rawLinks[key]?.trim()) {
      return {
        source,
        externalId: null,
        profileUrl: null,
        status: "MISSING_LINK",
        syncing: false,
        fetchedAt: null,
        expiresAt: null,
        errorCode: "INVALID_LINK",
        errorMessage: INVALID_LINK_MESSAGE[key],
        payload: null,
      };
    }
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
        ? source === "GOOGLE_SCHOLAR"
          ? "لا توجد بيانات سكولار موزّعة بعد. تظهر هنا بعد رفع ملف المؤشرات من الإدارة."
          : "لا توجد بيانات مخزّنة — اضغط تحديث."
        : "لم تتم إضافة رابط هذا المصدر في الروابط البحثية.",
      payload: null,
    };
  });

  // المصدر المعطّل يبقى فقط إن كانت له بحوث محفوظة تُعرض في القوائم الموحّدة.
  const sources = views.filter(
    (v) =>
      v.source !== "GOOGLE_SCHOLAR" ||
      isGoogleScholarSourceEnabled() ||
      v.payload !== null
  );

  return { sources, links };
}

export async function getOrcidWorksFromCache(
  userId: string
): Promise<OrcidPayload | null> {
  const { sources } = await readIndependentSourceProfiles(userId);
  const orcid = sources.find((s) => s.source === "ORCID");
  if (!orcid?.payload || orcid.payload.source !== "ORCID") return null;
  if (orcid.externalId !== orcid.payload.externalId) return null;
  return orcid.payload;
}

function mergeGroup(group: ExtractedPublication[]): ExtractedPublication {
  return group.reduce((existing, item) => ({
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
  }));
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
 * مع إزالة التكرار (DOI ثم العنوان) واستبعاد ما يطابق البحوث اليدوية.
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
    // STALE = انتهت مدة التخزين فقط. بيانات معرّف سابق تُحجب أصلاً في toSourceView.
    if (!view.payload) continue;
    if (view.payload.source === "ORCID") {
      lists.push(fromOrcidPayload(view.payload));
    } else if (view.payload.source === "SCOPUS") {
      lists.push(fromScopusPayload(view.payload));
    } else if (view.payload.source === "GOOGLE_SCHOLAR") {
      lists.push(fromGoogleScholarPayload(view.payload));
    }
  }

  const manualDois = new Set(
    manual
      .map((r) => normalizeDoi(r.doi))
      .filter((d): d is string => Boolean(d))
  );
  const manualTitles = new Set(
    manual.map((r) => titleYearKey(r.title, r.year)).filter((k) => !k.startsWith("::"))
  );

  type Entry =
    | { manual: true; row: (typeof manual)[number] }
    | { manual: false; row: ExtractedPublication };
  const entries: Entry[] = [
    ...manual.map((row) => ({ manual: true as const, row })),
    ...lists
      .flat()
      .filter((row) => row.title?.trim())
      .map((row) => ({ manual: false as const, row })),
  ];
  const merged = groupPublications(entries, (e) => ({
    title: e.row.title,
    year: e.row.year,
    doi: e.row.doi,
  }))
    .filter((group) => !group.some((e) => e.manual))
    .map((group) => mergeGroup(group.map((e) => e.row as ExtractedPublication)))
    .sort(
      (a, b) =>
        (b.year ?? 0) - (a.year ?? 0) || a.title.localeCompare(b.title, "ar")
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
