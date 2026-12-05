/**
 * Read-only helpers for Phase 5 platform integration.
 * Uses stored Research Intelligence tables only — never calls external providers.
 */
import { prisma } from "@/lib/db";
import { canUseIntelligenceDashboard } from "../flags";
import { isApprovedForPublicExtracted } from "../types";
import {
  filterExtractedOnly,
  type ExtractedPublication,
  type PublicationSourceKind,
} from "@/lib/research/extractedPublicationsShared";
import { normalizeDoi } from "../normalize";
import {
  getOrcidExtractedPublicationsForPlatform,
  isSourceProfilesEnabled,
} from "@/lib/research/sourceProfiles";

const SOURCE_KIND: Record<string, PublicationSourceKind> = {
  OPENALEX: "openalex",
  ORCID: "orcid",
  SEMANTIC_SCHOLAR: "semanticscholar",
  SCOPUS: "scopus",
  WEB_OF_SCIENCE: "webofscience",
};

export type IntelligenceDashboardSummary = {
  enabled: boolean;
  confirmedPublications: number;
  needsReview: number;
  rejected: number;
  discovered: number;
  citations: number | null;
  hIndex: number | null;
  i10Index: number | null;
  citationSourceLabel: string;
  metricScopeLabel: string;
  lastSuccessAt: string | null;
  syncStatus: string;
};

export type ApprovedExtractedOptions = {
  /** When true, only CONFIRMED_BY_USER (excludes AUTO_ACCEPTED). Default false uses public-approved set. */
  researcherConfirmedOnly?: boolean;
};

function mapSourceKind(source: string): PublicationSourceKind | null {
  return SOURCE_KIND[source] ?? null;
}

/**
 * Confirmed/approved external works for CV & public profile from stored rows.
 * Excludes rejected and needs-review. Dedupes against manual Research by DOI / matchedResearchId.
 */
export async function getStoredApprovedExtractedPublications(
  userId: string,
  opts?: ApprovedExtractedOptions
): Promise<ExtractedPublication[]> {
  const profile = await prisma.researcherBibliometricProfile.findUnique({
    where: { userId },
    select: { identityEpoch: true },
  });
  const identityEpoch = profile?.identityEpoch ?? 1;

  const works = await prisma.researcherExternalWork.findMany({
    where: {
      userId,
      identityEpoch,
      quarantined: false,
      reviewStatus: opts?.researcherConfirmedOnly
        ? "CONFIRMED_BY_USER"
        : { in: ["CONFIRMED_BY_USER", "AUTO_ACCEPTED"] },
    },
    include: {
      sources: {
        select: {
          source: true,
          citations: true,
          url: true,
        },
      },
    },
    orderBy: [{ year: "desc" }, { title: "asc" }],
  });

  const manual = await prisma.research.findMany({
    where: { researcherId: userId },
    select: { id: true, doi: true },
  });
  const manualDois = new Set(
    manual
      .map((r) => normalizeDoi(r.doi))
      .filter((d): d is string => Boolean(d))
  );
  const manualIds = new Set(manual.map((r) => r.id));

  const items: ExtractedPublication[] = [];
  for (const w of works) {
    const status = w.reviewStatus;
    const ok = opts?.researcherConfirmedOnly
      ? status === "CONFIRMED_BY_USER"
      : isApprovedForPublicExtracted(status);
    if (!ok) continue;

    // Skip works already linked to a manual Research row (confirmed match)
    if (w.matchedResearchId && manualIds.has(w.matchedResearchId)) {
      continue;
    }
    const doiNorm = w.normalizedDoi || normalizeDoi(w.doi);
    if (doiNorm && manualDois.has(doiNorm)) {
      continue;
    }

    const kinds = w.sources
      .map((s) => mapSourceKind(s.source))
      .filter((k): k is PublicationSourceKind => Boolean(k));
    if (!kinds.length) continue;

    const oa = w.sources.find((s) => s.source === "OPENALEX");
    const cite =
      typeof oa?.citations === "number"
        ? oa.citations
        : w.sources.find((s) => typeof s.citations === "number")?.citations ?? 0;
    const url =
      oa?.url ||
      w.sources.find((s) => s.url)?.url ||
      (w.doi ? `https://doi.org/${w.doi}` : null);

    items.push({
      title: w.title,
      year: w.year,
      citedByCount: cite,
      doi: w.doi,
      venue: w.venue,
      openAlexUrl: oa?.url ?? null,
      url,
      sources: kinds,
      categories: [],
    });
  }

  return filterExtractedOnly(items);
}

/**
 * CV/public entry: intelligence allowlist → stored approved works;
 * otherwise legacy live extractor (unchanged for non-pilot accounts).
 */
export async function getExtractedPublicationsForPlatform(
  userId: string
): Promise<ExtractedPublication[]> {
  // Source profiles: ORCID + Scopus + Google Scholar with cross-source dedupe.
  if (isSourceProfilesEnabled()) {
    return getOrcidExtractedPublicationsForPlatform(userId);
  }
  if (canUseIntelligenceDashboard(userId)) {
    return getStoredApprovedExtractedPublications(userId, {
      researcherConfirmedOnly: true,
    });
  }
  const { getExtractedPublicationsForUser } = await import(
    "@/lib/research/extractedPublications"
  );
  return getExtractedPublicationsForUser(userId);
}

/** Lightweight dashboard summary from stored profile + oasis approved metrics. */
export async function getIntelligenceDashboardSummary(
  userId: string
): Promise<IntelligenceDashboardSummary> {
  if (isSourceProfilesEnabled()) {
    const { readIndependentSourceProfiles } = await import(
      "@/lib/research/sourceProfiles"
    );
    const { sources } = await readIndependentSourceProfiles(userId);
    const orcid = sources.find((s) => s.source === "ORCID");
    const scopus = sources.find((s) => s.source === "SCOPUS");
    const orcidCount =
      orcid?.payload?.source === "ORCID" ? orcid.payload.totalWorks : 0;
    const citations =
      scopus?.payload?.source === "SCOPUS" &&
      scopus.payload.citationsCount.available
        ? scopus.payload.citationsCount.value
        : null;
    const hIndex =
      scopus?.payload?.source === "SCOPUS" && scopus.payload.hIndex.available
        ? scopus.payload.hIndex.value
        : null;
    return {
      enabled: true,
      confirmedPublications: orcidCount,
      needsReview: 0,
      rejected: 0,
      discovered: orcidCount,
      citations,
      hIndex,
      i10Index: null,
      citationSourceLabel: "Scopus",
      metricScopeLabel: "ORCID للمنشورات · Scopus للمؤشرات الرسمية",
      lastSuccessAt: orcid?.fetchedAt ?? scopus?.fetchedAt ?? null,
      syncStatus: orcid?.syncing || scopus?.syncing ? "RUNNING" : "IDLE",
    };
  }

  const enabled = canUseIntelligenceDashboard(userId);
  if (!enabled) {
    return {
      enabled: false,
      confirmedPublications: 0,
      needsReview: 0,
      rejected: 0,
      discovered: 0,
      citations: null,
      hIndex: null,
      i10Index: null,
      citationSourceLabel: "OpenAlex",
      metricScopeLabel: "غير مفعّل",
      lastSuccessAt: null,
      syncStatus: "IDLE",
    };
  }

  const { readResearchAnalytics } = await import("../sync/analyticsReader");
  const analytics = await readResearchAnalytics(userId);
  const confirmed = analytics.publicationCounts.accepted;
  return {
    enabled: true,
    confirmedPublications: confirmed,
    needsReview: analytics.publicationCounts.needsReview,
    rejected: analytics.publicationCounts.rejected,
    discovered: analytics.publicationCounts.discovered,
    citations: analytics.oasisApproved.citationsCount.value,
    hIndex: analytics.oasisApproved.hIndex.value,
    i10Index: analytics.oasisApproved.i10Index.value,
    citationSourceLabel: "OpenAlex (Oasis)",
    metricScopeLabel:
      confirmed > 0
        ? "الأعمال المؤكدة من الباحث فقط · معاينة مخزّنة"
        : "لا أعمال مؤكدة بعد — المؤشرات المعتمدة غير متاحة",
    lastSuccessAt: analytics.profile.lastSuccessAt,
    syncStatus: analytics.profile.syncStatus,
  };
}
