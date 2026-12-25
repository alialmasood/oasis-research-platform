import { prisma } from "@/lib/db";
import { groupPublications } from "@/lib/research/publicationDedupe";
import {
  classifyPublicationType,
  type UnifiedPublicationType,
} from "@/lib/research/intelligence/publicationTypes";
import { cleanScholarPayload } from "@/lib/research/sourceProfiles/googleScholarValidity";
import type {
  GoogleScholarPayload,
  OrcidPayload,
  ScopusPayload,
} from "@/lib/research/sourceProfiles/types";

export const EXTRACTED_TYPE_LABELS_AR: Record<UnifiedPublicationType, string> = {
  ORIGINAL_RESEARCH_ARTICLE: "بحث أصلي",
  REVIEW_ARTICLE: "مقال مراجعة",
  CONFERENCE_PAPER: "ورقة مؤتمر",
  BOOK: "كتاب",
  BOOK_CHAPTER: "فصل كتاب",
  EDITORIAL: "افتتاحية",
  LETTER: "رسالة",
  CORRECTION: "تصحيح",
  RETRACTION_NOTICE: "إشعار سحب",
  PREPRINT: "مسودة أولية",
  OTHER: "أخرى",
  UNKNOWN: "غير محدد",
};

export type ExtractedTypeStat = {
  type: UnifiedPublicationType;
  label: string;
  count: number;
};

export type ExtractedSourceStat = {
  source: "ORCID" | "SCOPUS" | "GOOGLE_SCHOLAR";
  label: string;
  /** منشورات موحّدة ظهرت في هذا المصدر خلال الفترة */
  count: number;
  /** ظهرت في هذا المصدر فقط */
  exclusiveCount: number;
};

export type UniversityExtractedResearchStats = {
  selectedYear: number | null;
  availableYears: number[];
  total: number;
  researchersWithExtracted: number;
  multiSourceCount: number;
  unknownYearCount: number;
  bySource: ExtractedSourceStat[];
  byType: ExtractedTypeStat[];
};

type UnifiedRow = {
  year: number | null;
  type: UnifiedPublicationType;
  sources: Set<string>;
  userId: string;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function parseOrcid(payload: unknown): OrcidPayload | null {
  const obj = asRecord(payload);
  if (!obj || obj.source !== "ORCID" || !Array.isArray(obj.works)) return null;
  return payload as OrcidPayload;
}

function parseScopus(payload: unknown): ScopusPayload | null {
  const obj = asRecord(payload);
  if (!obj || obj.source !== "SCOPUS" || !Array.isArray(obj.documents)) return null;
  return payload as ScopusPayload;
}

function parseScholar(payload: unknown): GoogleScholarPayload | null {
  const obj = asRecord(payload);
  if (!obj || obj.source !== "GOOGLE_SCHOLAR" || !Array.isArray(obj.publications)) {
    return null;
  }
  return cleanScholarPayload(payload as GoogleScholarPayload);
}

function classifyType(sourceNative: string | null | undefined, title: string) {
  return classifyPublicationType({ sourceNative, title }).unified;
}

function mergeUserPublications(
  userId: string,
  orcid: OrcidPayload | null,
  scopus: ScopusPayload | null,
  scholar: GoogleScholarPayload | null
): UnifiedRow[] {
  type Item = {
    title: string;
    year: number | null;
    doi: string | null;
    typeNative: string | null;
    source: string;
  };
  const items: Item[] = [
    ...(orcid?.works ?? []).map((w) => ({
      title: w.title,
      year: w.year,
      doi: w.doi,
      typeNative: w.type,
      source: "ORCID",
    })),
    ...(scopus?.documents ?? []).map((d) => ({
      title: d.title,
      year: d.year,
      doi: d.doi,
      typeNative: d.aggregationType,
      source: "SCOPUS",
    })),
    ...(scholar?.publications ?? []).map((p) => ({
      title: p.title,
      year: p.year,
      doi: null,
      typeNative: null,
      source: "GOOGLE_SCHOLAR",
    })),
  ].filter((item) => item.title?.trim());

  return groupPublications(items, (item) => item).map((group) => {
    const types = group.map((item) =>
      classifyType(item.typeNative, item.title.trim())
    );
    return {
      year: group.find((item) => item.year != null)?.year ?? null,
      type:
        types.find((t) => t !== "UNKNOWN" && t !== "OTHER") ??
        types[types.length - 1]!,
      sources: new Set(group.map((item) => item.source)),
      userId,
    };
  });
}

/**
 * إحصاءات جامعية للبحوث المستخرجة الموحّدة (ORCID + Scopus + Scholar)
 * بعد إزالة التكرار التقريبي — نفس منطق جدول البحوث الموحّد لدى الباحث.
 */
export async function getUniversityExtractedResearchStats(
  selectedYear: number | null = null
): Promise<UniversityExtractedResearchStats> {
  const caches = await prisma.researcherSourceProfileCache.findMany({
    where: {
      // SYNCING: صفوف قديمة علقت بهذه الحالة مع أن بياناتها محفوظة وصالحة.
      status: { in: ["READY", "SYNCING"] },
      source: { in: ["ORCID", "SCOPUS", "GOOGLE_SCHOLAR"] },
    },
    select: {
      userId: true,
      source: true,
      payload: true,
    },
  });

  const byUser = new Map<
    string,
    {
      orcid: OrcidPayload | null;
      scopus: ScopusPayload | null;
      scholar: GoogleScholarPayload | null;
    }
  >();

  for (const row of caches) {
    const bucket = byUser.get(row.userId) ?? {
      orcid: null as OrcidPayload | null,
      scopus: null as ScopusPayload | null,
      scholar: null as GoogleScholarPayload | null,
    };
    if (row.source === "ORCID") bucket.orcid = parseOrcid(row.payload);
    if (row.source === "SCOPUS") bucket.scopus = parseScopus(row.payload);
    if (row.source === "GOOGLE_SCHOLAR") {
      bucket.scholar = parseScholar(row.payload);
    }
    byUser.set(row.userId, bucket);
  }

  const allRows: UnifiedRow[] = [];
  for (const [userId, payloads] of byUser) {
    allRows.push(
      ...mergeUserPublications(
        userId,
        payloads.orcid,
        payloads.scopus,
        payloads.scholar
      )
    );
  }

  const yearSet = new Set<number>();
  for (const row of allRows) {
    if (typeof row.year === "number" && row.year >= 1900 && row.year <= 2100) {
      yearSet.add(row.year);
    }
  }
  const availableYears = [...yearSet].sort((a, b) => b - a);

  const filtered =
    selectedYear == null
      ? allRows
      : allRows.filter((row) => row.year === selectedYear);

  const typeMap = new Map<UnifiedPublicationType, number>();
  const researchers = new Set<string>();
  let multiSourceCount = 0;
  let unknownYearCount = 0;
  let orcidCount = 0;
  let scopusCount = 0;
  let scholarCount = 0;
  let orcidExclusive = 0;
  let scopusExclusive = 0;
  let scholarExclusive = 0;

  for (const row of filtered) {
    researchers.add(row.userId);
    typeMap.set(row.type, (typeMap.get(row.type) ?? 0) + 1);
    if (row.sources.size > 1) multiSourceCount += 1;
    if (row.year == null) unknownYearCount += 1;

    const hasOrcid = row.sources.has("ORCID");
    const hasScopus = row.sources.has("SCOPUS");
    const hasScholar = row.sources.has("GOOGLE_SCHOLAR");
    if (hasOrcid) orcidCount += 1;
    if (hasScopus) scopusCount += 1;
    if (hasScholar) scholarCount += 1;
    if (hasOrcid && row.sources.size === 1) orcidExclusive += 1;
    if (hasScopus && row.sources.size === 1) scopusExclusive += 1;
    if (hasScholar && row.sources.size === 1) scholarExclusive += 1;
  }

  const byType: ExtractedTypeStat[] = [...typeMap.entries()]
    .map(([type, count]) => ({
      type,
      label: EXTRACTED_TYPE_LABELS_AR[type],
      count,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "ar"));

  const bySource: ExtractedSourceStat[] = [
    {
      source: "ORCID",
      label: "ORCID",
      count: orcidCount,
      exclusiveCount: orcidExclusive,
    },
    {
      source: "SCOPUS",
      label: "Scopus",
      count: scopusCount,
      exclusiveCount: scopusExclusive,
    },
    {
      source: "GOOGLE_SCHOLAR",
      label: "Google Scholar",
      count: scholarCount,
      exclusiveCount: scholarExclusive,
    },
  ];

  return {
    selectedYear,
    availableYears,
    total: filtered.length,
    researchersWithExtracted: researchers.size,
    multiSourceCount,
    unknownYearCount,
    bySource,
    byType,
  };
}
