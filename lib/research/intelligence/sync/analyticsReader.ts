import { prisma } from "@/lib/db";
import { resolveStableDisplaySource } from "../displaySource";
import { buildAnnualAnalytics } from "../annual";
import { isApprovedForPublicExtracted } from "../types";
import type { BibliometricSource } from "../types";
import { calculateOasisMetrics } from "../metrics";
import { classifyPublicationType } from "../publicationTypes";
import { resolveOasisDatasetAvailability } from "./datasetAvailability";
import { reconcileBibliometricSyncStatus } from "./reconcileStatus";

export async function readResearchAnalytics(userId: string) {
  const started = Date.now();
  const lifecycle = await reconcileBibliometricSyncStatus(userId);
  const profile = await prisma.researcherBibliometricProfile.findUnique({
    where: { userId },
  });
  const identityEpoch = profile?.identityEpoch ?? 1;
  const metricValues = await prisma.researcherMetricValue.findMany({
    where: {
      userId,
      identityEpoch,
      isStale: false,
    },
  });
  const sourceStates = await prisma.researcherSourceSyncState.findMany({
    where: { userId, identityEpoch },
  });

  const availability: Parameters<typeof resolveStableDisplaySource>[0]["availability"] =
    {};
  for (const s of sourceStates) {
    availability[s.source as BibliometricSource] = {
      hasSuccessfulValues: Boolean(s.lastSuccessfulSyncAt),
      isStale:
        s.availability === "ERROR" ||
        s.availability === "RATE_LIMITED" ||
        s.availability === "UNAVAILABLE",
      lastSuccessAt: s.lastSuccessfulSyncAt?.toISOString() ?? null,
    };
  }

  const display = resolveStableDisplaySource({
    preferredDisplaySource: (profile?.preferredDisplaySource as BibliometricSource) ?? null,
    institutionalEvaluationSource:
      (profile?.institutionalEvaluationSource as BibliometricSource) ?? "SCOPUS",
    lastSuccessfulDisplaySource:
      (profile?.lastSuccessfulDisplaySource as BibliometricSource) ?? null,
    lastSuccessfulDisplayAt: profile?.lastSuccessfulDisplayAt?.toISOString() ?? null,
    availability,
  });

  const bySource: Record<string, Record<string, unknown>> = {};
  for (const m of metricValues) {
    const key = m.source;
    if (!bySource[key]) bySource[key] = { source: key };
    const bucket = m.origin === "PROVIDER_REPORTED" ? "providerReported" : "locallyCalculated";
    if (!bySource[key]![bucket]) bySource[key]![bucket] = {};
    (bySource[key]![bucket] as Record<string, unknown>)[m.metricKey] = {
      value: m.value,
      completeness: m.dataCompleteness,
      recordedAt: m.recordedAt.toISOString(),
      calculationScope: m.calculationScope,
      origin: m.origin,
    };
  }

  const works = await prisma.researcherExternalWork.findMany({
    where: {
      userId,
      identityEpoch,
      quarantined: false,
    },
    include: { sources: true },
    orderBy: [{ year: "desc" }, { title: "asc" }],
    take: 5000,
  });

  const annual = buildAnnualAnalytics(
    works.map((w) => ({
      id: w.id,
      year: w.year,
      publicationType: w.publicationTypeUnified ?? w.publicationType,
      currentCitations:
        w.sources.find((s) => s.source === "OPENALEX")?.citations ?? null,
    }))
  );

  const oaMap = new Map<string, number | null>();
  for (const w of works) {
    const oa = w.sources.find((s) => s.source === "OPENALEX");
    oaMap.set(w.id, oa ? oa.citations : null);
  }
  const accepted = works.filter((w) =>
    isApprovedForPublicExtracted(w.reviewStatus)
  );
  const verificationIncomplete =
    accepted.length === 0 &&
    works.some((w) => w.reviewStatus === "NEEDS_REVIEW");

  const datasetAvailability = resolveOasisDatasetAvailability({
    workCount: works.length,
    sourceStates,
    identityEpoch,
  });

  const oasisPreview = calculateOasisMetrics({
    uniqueWorks: works.map((w) => ({
      id: w.id,
      citations: oaMap.get(w.id) ?? null,
    })),
    openAlexCitationsByWorkId: oaMap,
    truncationStatus: "NOT_TRUNCATED",
    datasetAvailability,
  });

  const emptyUnavailable =
    datasetAvailability === "UNAVAILABLE" || verificationIncomplete;

  const oasisApproved =
    accepted.length === 0
      ? {
          publicationsCount: {
            value:
              emptyUnavailable
                ? null
                : datasetAvailability === "EMPTY_COMPLETE"
                  ? 0
                  : null,
            dataCompleteness: emptyUnavailable
              ? ("UNAVAILABLE" as const)
              : datasetAvailability === "EMPTY_COMPLETE"
                ? ("FULL" as const)
                : ("UNAVAILABLE" as const),
            note: verificationIncomplete
              ? "not_final_no_accepted_works"
              : datasetAvailability === "EMPTY_COMPLETE"
                ? "empty_complete"
                : "sources_unavailable",
          },
          citationsCount: {
            value: null as number | null,
            dataCompleteness: "UNAVAILABLE" as const,
            note: "not_final",
          },
          hIndex: {
            value: null as number | null,
            dataCompleteness: "UNAVAILABLE" as const,
            note: "not_final_zero_suppressed",
          },
          i10Index: {
            value: null as number | null,
            dataCompleteness: "UNAVAILABLE" as const,
            note: "not_final_zero_suppressed",
          },
        }
      : (() => {
          const calc = calculateOasisMetrics({
            uniqueWorks: accepted.map((w) => ({
              id: w.id,
              citations: oaMap.get(w.id) ?? null,
            })),
            openAlexCitationsByWorkId: oaMap,
            truncationStatus: "NOT_TRUNCATED",
            datasetAvailability: "AVAILABLE",
          });
          return {
            publicationsCount: {
              value: calc.publicationsCount.value,
              dataCompleteness: calc.publicationsCount.dataCompleteness,
              note: "approved_only",
            },
            citationsCount: {
              value: calc.citationsCount.value,
              dataCompleteness: calc.citationsCount.dataCompleteness,
              note: "approved_only",
            },
            hIndex: {
              value: calc.hIndex.value,
              dataCompleteness: calc.hIndex.dataCompleteness,
              note: "approved_only",
            },
            i10Index: {
              value: calc.i10Index.value,
              dataCompleteness: calc.i10Index.dataCompleteness,
              note: "approved_only",
            },
          };
        })();

  const typeBreakdown: Record<string, number> = {};
  let originalResearchCount = 0;
  for (const w of works) {
    const unified =
      w.publicationTypeUnified ||
      classifyPublicationType({
        sourceNative: w.publicationType,
        title: w.title,
      }).unified;
    typeBreakdown[unified] = (typeBreakdown[unified] ?? 0) + 1;
    if (unified === "ORIGINAL_RESEARCH_ARTICLE") originalResearchCount += 1;
  }

  const oasisSourceEntry = {
    source: "OASIS_CALCULATED",
    providerReported: undefined as undefined,
    locallyCalculated: {
      PUBLICATIONS_COUNT: {
        value: oasisPreview.publicationsCount.value,
        completeness: oasisPreview.publicationsCount.dataCompleteness,
        recordedAt: new Date().toISOString(),
        calculationScope: "oasis_preview_discovered_works",
        origin: "LOCALLY_CALCULATED",
      },
      CITATIONS_COUNT: {
        value: oasisPreview.citationsCount.value,
        completeness: oasisPreview.citationsCount.dataCompleteness,
        recordedAt: new Date().toISOString(),
        calculationScope: "oasis_preview_openalex_citations_known_only",
        origin: "LOCALLY_CALCULATED",
      },
      H_INDEX: {
        value: oasisPreview.hIndex.value,
        completeness: oasisPreview.hIndex.dataCompleteness,
        recordedAt: new Date().toISOString(),
        calculationScope: "oasis_preview",
        origin: "LOCALLY_CALCULATED",
      },
      I10_INDEX: {
        value: oasisPreview.i10Index.value,
        completeness: oasisPreview.i10Index.dataCompleteness,
        recordedAt: new Date().toISOString(),
        calculationScope: "oasis_preview",
        origin: "LOCALLY_CALCULATED",
      },
    },
  };

  const mergedSources = [
    ...Object.values(bySource).filter((s) => (s as { source?: string }).source !== "OASIS_CALCULATED"),
    oasisSourceEntry,
  ];

  return {
    profile: {
      identityEpoch,
      syncStatus: lifecycle.syncStatus,
      displayIsStale: lifecycle.displayIsStale,
      syncActive: lifecycle.syncActive,
      waitReason: lifecycle.waitReason,
      activeJob: lifecycle.activeJob,
      lastJob: lifecycle.lastJob,
      lastSuccessAt: profile?.lastSuccessAt?.toISOString() ?? null,
      completeness: {
        extractedWorksCount: profile?.extractedWorksCount ?? works.length,
        acceptedWorksCount: accepted.length,
        needsReviewCount: works.filter((w) => w.reviewStatus === "NEEDS_REVIEW")
          .length,
        rejectedWorksCount: works.filter(
          (w) => w.reviewStatus === "REJECTED_BY_USER"
        ).length,
        knownCitationsCount: profile?.knownCitationsCount ?? 0,
        unknownCitationsCount: profile?.unknownCitationsCount ?? 0,
        citationCoveragePercent: profile?.citationCoveragePercent ?? null,
        truncationStatus: profile?.truncationStatus ?? "UNKNOWN",
      },
    },
    publicationCounts: {
      discovered: works.length,
      accepted: accepted.length,
      needsReview: works.filter((w) => w.reviewStatus === "NEEDS_REVIEW").length,
      rejected: works.filter((w) => w.reviewStatus === "REJECTED_BY_USER").length,
      originalResearch: originalResearchCount,
      byUnifiedType: typeBreakdown,
    },
    oasisPreview: {
      publications: oasisPreview.publicationsCount.value,
      citations: oasisPreview.citationsCount.value,
      hIndex: oasisPreview.hIndex.value,
      i10Index: oasisPreview.i10Index.value,
      completeness: oasisPreview.hIndex.dataCompleteness,
      audience: "preview",
    },
    oasisApproved,
    display,
    institutional: {
      source: display.institutionalEvaluationSource,
      silentFallback: false,
      policy: "Scopus preferred; stale last-success or Unavailable — no silent fallback",
    },
    sources: mergedSources,
    sourceStates: sourceStates.map((s) => ({
      source: s.source,
      availability: s.availability,
      externalAuthorId: s.externalAuthorId,
      lastAttemptAt: s.lastAttemptAt?.toISOString() ?? null,
      lastSuccessfulSyncAt: s.lastSuccessfulSyncAt?.toISOString() ?? null,
      lastErrorCode: s.lastErrorCode,
      sanitizedError: s.sanitizedError,
      retryAfter: s.retryAfter?.toISOString() ?? null,
      completeness: s.completeness,
      truncationStatus: s.truncationStatus,
      identityEpoch: s.identityEpoch,
    })),
    annual,
    meta: {
      durationMs: Date.now() - started,
      worksLoaded: works.length,
      approvedWorks: accepted.length,
      verificationIncomplete,
      datasetAvailability,
    },
  };
}

export async function readResearchAnalyticsWorks(args: {
  userId: string;
  page?: number;
  pageSize?: number;
  year?: number | "UNKNOWN";
  q?: string;
  source?: string;
  type?: string;
  reviewStatus?: string;
  sortBy?: "year" | "citations";
  sortDir?: "asc" | "desc";
}) {
  const page = Math.max(1, args.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, args.pageSize ?? 20));
  const profile = await prisma.researcherBibliometricProfile.findUnique({
    where: { userId: args.userId },
  });
  const where: Record<string, unknown> = {
    userId: args.userId,
    identityEpoch: profile?.identityEpoch ?? 1,
    quarantined: false,
  };
  if (args.year === "UNKNOWN") where.year = null;
  else if (typeof args.year === "number") where.year = args.year;
  if (args.q?.trim()) {
    where.title = { contains: args.q.trim(), mode: "insensitive" };
  }
  if (args.reviewStatus?.trim()) {
    where.reviewStatus = args.reviewStatus.trim();
  }
  if (args.type?.trim()) {
    where.publicationTypeUnified = args.type.trim();
  }
  if (args.source?.trim()) {
    where.sources = { some: { source: args.source.trim() } };
  }

  // Citation sort requires loading then sorting in memory (per-source citations)
  const sortByCitations = args.sortBy === "citations";
  const sortDir = args.sortDir === "asc" ? "asc" : "desc";

  if (sortByCitations) {
    const all = await prisma.researcherExternalWork.findMany({
      where,
      include: { sources: true, decision: true },
    });
    const citeOf = (w: (typeof all)[number]) => {
      const preferred =
        args.source?.trim()
          ? w.sources.find((s) => s.source === args.source!.trim())
          : w.sources.find((s) => s.source === "OPENALEX");
      return preferred?.citations ?? null;
    };
    all.sort((a, b) => {
      const ca = citeOf(a);
      const cb = citeOf(b);
      if (ca == null && cb == null) return (b.year ?? -1) - (a.year ?? -1);
      if (ca == null) return 1;
      if (cb == null) return -1;
      return sortDir === "asc" ? ca - cb : cb - ca;
    });
    const total = all.length;
    const rows = all.slice((page - 1) * pageSize, page * pageSize);
    return {
      page,
      pageSize,
      total,
      items: rows.map(mapWorkItem),
    };
  }

  const [total, rows] = await Promise.all([
    prisma.researcherExternalWork.count({ where }),
    prisma.researcherExternalWork.findMany({
      where,
      include: { sources: true, decision: true },
      orderBy: [{ year: sortDir }, { title: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return {
    page,
    pageSize,
    total,
    items: rows.map(mapWorkItem),
  };
}

function mapWorkItem(w: {
  id: string;
  title: string;
  authors: unknown;
  year: number | null;
  venue: string | null;
  publicationType: string | null;
  publicationTypeUnified: string | null;
  correctionOfDoi: string | null;
  publicationIntegrityStatus: string | null;
  publicationIntegrityConfidence: number | null;
  publicationIntegrityNotes: string | null;
  providerIsRetracted: boolean | null;
  doi: string | null;
  isOpenAccess: boolean | null;
  reviewStatus: string;
  matchConfidence: number | null;
  sources: Array<{
    source: string;
    citations: number | null;
    url: string | null;
    externalWorkId: string | null;
    lastSeenAt: Date;
  }>;
  decision: {
    decision: string;
    decidedAt: Date;
    revokedAt: Date | null;
  } | null;
}) {
  return {
    id: w.id,
    title: w.title,
    authors: w.authors,
    year: w.year,
    venue: w.venue,
    publicationType: w.publicationType,
    publicationTypeUnified: w.publicationTypeUnified,
    correctionOfDoi: w.correctionOfDoi,
    publicationIntegrityStatus: w.publicationIntegrityStatus,
    publicationIntegrityConfidence: w.publicationIntegrityConfidence,
    publicationIntegrityNotes: w.publicationIntegrityNotes,
    providerIsRetracted: w.providerIsRetracted,
    doi: w.doi,
    isOpenAccess: w.isOpenAccess,
    reviewStatus: w.reviewStatus,
    matchConfidence: w.matchConfidence,
    sources: w.sources.map((s) => ({
      source: s.source,
      citations: s.citations,
      url: s.url,
      externalWorkId: s.externalWorkId,
      lastSeenAt: s.lastSeenAt.toISOString(),
      // rawMeta intentionally omitted
    })),
    decision:
      w.decision && !w.decision.revokedAt
        ? { decision: w.decision.decision, decidedAt: w.decision.decidedAt }
        : null,
  };
}
