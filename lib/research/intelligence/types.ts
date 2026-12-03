/**
 * Research Intelligence Engine — shared types (Phase 1).
 * Independent of the live externalProfileMetrics pipeline.
 */

export const BIBLIOMETRIC_SOURCES = [
  "SCOPUS",
  "OPENALEX",
  "SEMANTIC_SCHOLAR",
  "ORCID",
  "OASIS_CALCULATED",
  "WEB_OF_SCIENCE",
  "GOOGLE_SCHOLAR",
] as const;

export type BibliometricSource = (typeof BIBLIOMETRIC_SOURCES)[number];

/** Default KPI display fallback order (D1). */
export const DEFAULT_DISPLAY_SOURCE_PRIORITY: readonly BibliometricSource[] = [
  "SCOPUS",
  "OPENALEX",
  "SEMANTIC_SCHOLAR",
  "OASIS_CALCULATED",
] as const;

/** Oasis Calculated uses OpenAlex citations as the reference citation source (D2). */
export const OASIS_CALCULATED_CITATION_REFERENCE: BibliometricSource = "OPENALEX";

export const METRIC_KEYS = [
  "PUBLICATIONS_COUNT",
  "CITATIONS_COUNT",
  "H_INDEX",
  "I10_INDEX",
] as const;

export type MetricKey = (typeof METRIC_KEYS)[number];

export type MetricOrigin = "PROVIDER_REPORTED" | "LOCALLY_CALCULATED";

export type MetricCompleteness =
  | "FULL"
  | "PARTIAL"
  | "LOWER_BOUND"
  | "UNKNOWN"
  | "UNAVAILABLE";

export type TruncationStatus = "NOT_TRUNCATED" | "TRUNCATED" | "UNKNOWN";

export type ExternalWorkReviewStatus =
  | "AUTO_ACCEPTED"
  | "NEEDS_REVIEW"
  | "CONFIRMED_BY_USER"
  | "REJECTED_BY_USER";

export type WorkDecisionKind = "CONFIRMED" | "REJECTED";

export type DatasetAvailability =
  /** Empty list that was fully retrieved (author has zero works). */
  | "EMPTY_COMPLETE"
  /** Source/dataset could not be fetched. */
  | "UNAVAILABLE"
  /** Dataset present (may still be partial/truncated). */
  | "AVAILABLE";

/**
 * Provenance for a single metric value.
 * Provider Reported and Locally Calculated coexist; neither replaces the other.
 * `value: null` = unavailable; `0` = explicit zero.
 */
export type MetricProvenance = {
  metricKey: MetricKey;
  source: BibliometricSource;
  origin: MetricOrigin;
  value: number | null;
  recordedAt: string; // ISO
  dataCompleteness: MetricCompleteness;
  calculationScope: string;
  isStale: boolean;
};

export type SourceMetricBundle = {
  source: BibliometricSource;
  providerReported: Partial<Record<MetricKey, MetricProvenance>>;
  locallyCalculated: Partial<Record<MetricKey, MetricProvenance>>;
};

/** Citation count: null = unknown, 0 = explicit zero from provider. */
export type CitationCount = number | null;

export type WorkCitationInput = {
  /** Stable id within the calculation batch (not necessarily DB id). */
  id: string;
  citations: CitationCount;
};

export type CalculatedMetricsResult = {
  publicationsCount: MetricProvenance;
  citationsCount: MetricProvenance;
  hIndex: MetricProvenance;
  i10Index: MetricProvenance;
};

export type DataCompletenessReport = {
  extractedWorksCount: number;
  acceptedWorksCount: number;
  needsReviewCount: number;
  rejectedWorksCount: number;
  knownCitationsCount: number;
  unknownCitationsCount: number;
  /** null when extractedWorksCount === 0 (not measurable). */
  citationCoveragePercent: number | null;
  truncationStatus: TruncationStatus;
};

export type ExternalWorkCandidate = {
  title: string;
  year?: number | null;
  doi?: string | null;
  authors?: string[];
  venue?: string | null;
  publicationType?: string | null;
  isOpenAccess?: boolean | null;
  /** Per-source external ids and citations — never Math.max across sources. */
  sourceRecords: Array<{
    source: BibliometricSource;
    externalWorkId?: string | null;
    citations?: CitationCount;
    url?: string | null;
  }>;
};

export type DedupedWork = {
  stableWorkKey: string;
  title: string;
  year: number | null;
  yearUnknown: boolean;
  doi: string | null;
  normalizedDoi: string | null;
  authors: string[];
  venue: string | null;
  publicationType: string | null;
  isOpenAccess: boolean | null;
  sourceRecords: Array<{
    source: BibliometricSource;
    externalWorkId: string | null;
    citations: CitationCount;
    url: string | null;
  }>;
  /** Conflicts that blocked automatic merge. */
  conflicts: string[];
};

export type AuthorIdentitySignals = {
  orcid?: string | null;
  scopusAuthorId?: string | null;
  openAlexAuthorId?: string | null;
  semanticScholarAuthorId?: string | null;
  displayNameAr?: string | null;
  displayNameEn?: string | null;
  affiliations?: string[];
  researchFields?: string[];
};

export type WorkAuthorshipSignals = {
  doi?: string | null;
  listedAuthorNames?: string[];
  coAuthorOverlapCount?: number;
  externalAuthorIdsOnWork?: string[];
};

export type IdentityMatchLevel =
  | "STRONG_ID"
  | "EXTERNAL_AUTHOR_ID"
  | "WORK_EVIDENCE"
  | "NAME_VARIANT"
  | "CONTEXT"
  | "INSUFFICIENT";

export type AuthorIdentityAssessment = {
  level: IdentityMatchLevel;
  score: number;
  orcidChecksumValid: boolean | null;
  notes: string[];
  /** Entering an ORCID string alone is never conclusive ownership. */
  ownershipConclusive: boolean;
};

export type WorkAuthorshipAssessment = {
  likelyAuthoredByResearcher: boolean;
  confidence: number;
  notes: string[];
  /** DOI alone never proves authorship. */
  doiAloneInsufficient: true;
};

export type DisplaySourceResolution = {
  /** Source chosen for researcher-facing KPI (stable; no silent failover). */
  researcherDisplaySource: BibliometricSource | null;
  researcherDisplayIsStale: boolean;
  lastSuccessfulDisplaySource: BibliometricSource | null;
  lastSuccessfulDisplayAt: string | null;
  /** Institutional/admin evaluation source — independent of researcher preference. */
  institutionalEvaluationSource: BibliometricSource | null;
  reason: string;
};

export type SyncEngineDefaults = {
  globalConcurrentResearchers: number;
  doiRequestConcurrency: number;
  ttlMs: number;
  manualCooldownMs: number;
  transientFailureRetries: number;
};

export const SYNC_ENGINE_DEFAULTS: SyncEngineDefaults = {
  globalConcurrentResearchers: 2,
  doiRequestConcurrency: 3,
  ttlMs: 24 * 60 * 60 * 1000,
  manualCooldownMs: 15 * 60 * 1000,
  transientFailureRetries: 3,
};

export function readSyncEnvInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw?.trim()) return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function resolveSyncEngineDefaults(
  env: NodeJS.ProcessEnv = process.env
): SyncEngineDefaults {
  return {
    globalConcurrentResearchers: readSyncEnvInt(
      "RESEARCH_METRICS_GLOBAL_CONCURRENCY",
      SYNC_ENGINE_DEFAULTS.globalConcurrentResearchers
    ),
    doiRequestConcurrency: readSyncEnvInt(
      "RESEARCH_METRICS_DOI_CONCURRENCY",
      SYNC_ENGINE_DEFAULTS.doiRequestConcurrency
    ),
    ttlMs: readSyncEnvInt(
      "RESEARCH_METRICS_TTL_MS",
      SYNC_ENGINE_DEFAULTS.ttlMs
    ),
    manualCooldownMs: readSyncEnvInt(
      "RESEARCH_METRICS_MANUAL_COOLDOWN_MS",
      SYNC_ENGINE_DEFAULTS.manualCooldownMs
    ),
    transientFailureRetries: readSyncEnvInt(
      "RESEARCH_METRICS_TRANSIENT_RETRIES",
      SYNC_ENGINE_DEFAULTS.transientFailureRetries
    ),
  };
}

/** Statuses that may appear in approved extracted lists / public CV (D5). */
export const PUBLIC_APPROVED_REVIEW_STATUSES: readonly ExternalWorkReviewStatus[] = [
  "AUTO_ACCEPTED",
  "CONFIRMED_BY_USER",
] as const;

export function isApprovedForPublicExtracted(
  status: ExternalWorkReviewStatus
): boolean {
  return (PUBLIC_APPROVED_REVIEW_STATUSES as readonly string[]).includes(status);
}

/**
 * extractedCount rule (D6): approved + has at least one non-local external source.
 * Manual Research rows are never deleted; linkage must not double-count totals.
 */
export function countsTowardExtractedTotal(args: {
  reviewStatus: ExternalWorkReviewStatus;
  hasExternalSource: boolean;
}): boolean {
  return (
    isApprovedForPublicExtracted(args.reviewStatus) && args.hasExternalSource
  );
}
