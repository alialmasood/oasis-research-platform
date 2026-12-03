/**
 * Per-source bibliometric calculations.
 * Never mixes citation counts across providers (no Math.max across sources).
 */

import type {
  BibliometricSource,
  CalculatedMetricsResult,
  CitationCount,
  DatasetAvailability,
  MetricCompleteness,
  MetricKey,
  MetricOrigin,
  MetricProvenance,
  TruncationStatus,
  WorkCitationInput,
} from "./types";

function nowIso(at?: Date): string {
  return (at ?? new Date()).toISOString();
}

function scopeParts(parts: Record<string, string | number | boolean | null | undefined>): string {
  return Object.entries(parts)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k}=${v === null ? "null" : String(v)}`)
    .join(";");
}

export function buildMetricProvenance(args: {
  metricKey: MetricKey;
  source: BibliometricSource;
  origin: MetricOrigin;
  value: number | null;
  dataCompleteness: MetricCompleteness;
  calculationScope: string;
  recordedAt?: Date;
  isStale?: boolean;
}): MetricProvenance {
  return {
    metricKey: args.metricKey,
    source: args.source,
    origin: args.origin,
    value: args.value,
    recordedAt: nowIso(args.recordedAt),
    dataCompleteness: args.dataCompleteness,
    calculationScope: args.calculationScope,
    isStale: args.isStale ?? false,
  };
}

export function classicHIndex(sortedDescNonNegative: number[]): number {
  let h = 0;
  for (let i = 0; i < sortedDescNonNegative.length; i += 1) {
    if (sortedDescNonNegative[i]! >= i + 1) h = i + 1;
    else break;
  }
  return h;
}

export function computeI10Index(counts: number[]): number {
  return counts.filter((c) => c >= 10).length;
}

export type LocalCalculationInput = {
  source: BibliometricSource;
  works: WorkCitationInput[];
  datasetAvailability: DatasetAvailability;
  truncationStatus: TruncationStatus;
  recordedAt?: Date;
};

/**
 * Locally calculated metrics for a SINGLE source's citation vector.
 * Rules:
 * - UNAVAILABLE dataset → all values null, completeness UNAVAILABLE
 * - EMPTY_COMPLETE → publications=0, citations=0, h=0, i10=0, FULL (verified empty catalog)
 * - UNAVAILABLE → all null (missing identity / failed sources) — never fake zeros
 * - All citations unknown → H/i10/citations null (NOT zero H), completeness UNKNOWN/PARTIAL
 * - Truncated or partial known citations → PARTIAL or LOWER_BOUND (never presented as FULL)
 */
export function calculateLocalSourceMetrics(
  input: LocalCalculationInput
): CalculatedMetricsResult {
  const at = input.recordedAt ?? new Date();
  const source = input.source;
  const baseScope = {
    works: input.works.length,
    truncated: input.truncationStatus === "TRUNCATED",
    availability: input.datasetAvailability,
  };

  const unavailable = (
    metricKey: MetricKey
  ): MetricProvenance =>
    buildMetricProvenance({
      metricKey,
      source,
      origin: "LOCALLY_CALCULATED",
      value: null,
      dataCompleteness: "UNAVAILABLE",
      calculationScope: scopeParts(baseScope),
      recordedAt: at,
    });

  if (input.datasetAvailability === "UNAVAILABLE") {
    return {
      publicationsCount: unavailable("PUBLICATIONS_COUNT"),
      citationsCount: unavailable("CITATIONS_COUNT"),
      hIndex: unavailable("H_INDEX"),
      i10Index: unavailable("I10_INDEX"),
    };
  }

  // Only an explicitly verified empty catalog may claim FULL zeros.
  if (input.datasetAvailability === "EMPTY_COMPLETE") {
    const emptyScope = scopeParts({ ...baseScope, works: 0, knownCitations: 0 });
    const zero = (metricKey: MetricKey): MetricProvenance =>
      buildMetricProvenance({
        metricKey,
        source,
        origin: "LOCALLY_CALCULATED",
        value: 0,
        dataCompleteness: "FULL",
        calculationScope: emptyScope,
        recordedAt: at,
      });
    return {
      publicationsCount: zero("PUBLICATIONS_COUNT"),
      citationsCount: zero("CITATIONS_COUNT"),
      hIndex: zero("H_INDEX"),
      i10Index: zero("I10_INDEX"),
    };
  }

  const known = input.works
    .map((w) => w.citations)
    .filter((c): c is number => typeof c === "number" && c >= 0);
  const unknownCount = input.works.length - known.length;
  const sorted = [...known].sort((a, b) => b - a);

  const truncated = input.truncationStatus === "TRUNCATED";
  const incompleteCitations = unknownCount > 0;

  let completeness: MetricCompleteness = "FULL";
  if (truncated && incompleteCitations) completeness = "LOWER_BOUND";
  else if (truncated) completeness = "LOWER_BOUND";
  else if (incompleteCitations) completeness = "PARTIAL";

  const pubsCompleteness: MetricCompleteness = truncated ? "LOWER_BOUND" : "FULL";

  const allUnknown = known.length === 0;
  const citationSum = allUnknown ? null : known.reduce((s, c) => s + c, 0);
  const hValue = allUnknown ? null : classicHIndex(sorted);
  const i10Value = allUnknown ? null : computeI10Index(known);

  const indexCompleteness: MetricCompleteness = allUnknown
    ? "UNKNOWN"
    : completeness;

  const commonScope = scopeParts({
    ...baseScope,
    knownCitations: known.length,
    unknownCitations: unknownCount,
  });

  return {
    publicationsCount: buildMetricProvenance({
      metricKey: "PUBLICATIONS_COUNT",
      source,
      origin: "LOCALLY_CALCULATED",
      value: input.works.length,
      dataCompleteness: pubsCompleteness,
      calculationScope: commonScope,
      recordedAt: at,
    }),
    citationsCount: buildMetricProvenance({
      metricKey: "CITATIONS_COUNT",
      source,
      origin: "LOCALLY_CALCULATED",
      value: citationSum,
      dataCompleteness: allUnknown ? "UNKNOWN" : completeness,
      calculationScope: commonScope,
      recordedAt: at,
    }),
    hIndex: buildMetricProvenance({
      metricKey: "H_INDEX",
      source,
      origin: "LOCALLY_CALCULATED",
      value: hValue,
      dataCompleteness: indexCompleteness,
      calculationScope: commonScope,
      recordedAt: at,
    }),
    i10Index: buildMetricProvenance({
      metricKey: "I10_INDEX",
      source,
      origin: "LOCALLY_CALCULATED",
      value: i10Value,
      dataCompleteness: indexCompleteness,
      calculationScope: commonScope,
      recordedAt: at,
    }),
  };
}

export type ProviderReportedInput = {
  source: BibliometricSource;
  publicationsCount?: number | null;
  citationsCount?: number | null;
  hIndex?: number | null;
  i10Index?: number | null;
  /** When provider metrics are present and believed complete. */
  dataCompleteness?: MetricCompleteness;
  recordedAt?: Date;
  calculationScope?: string;
};

/** Stores provider-reported values without overwriting locally calculated ones. */
export function buildProviderReportedMetrics(
  input: ProviderReportedInput
): Partial<Record<MetricKey, MetricProvenance>> {
  const at = input.recordedAt ?? new Date();
  const completeness = input.dataCompleteness ?? "UNKNOWN";
  const scope = input.calculationScope ?? "provider=author_profile";
  const out: Partial<Record<MetricKey, MetricProvenance>> = {};

  const put = (metricKey: MetricKey, value: number | null | undefined) => {
    if (value === undefined) return;
    out[metricKey] = buildMetricProvenance({
      metricKey,
      source: input.source,
      origin: "PROVIDER_REPORTED",
      value,
      dataCompleteness: value === null ? "UNAVAILABLE" : completeness,
      calculationScope: scope,
      recordedAt: at,
    });
  };

  put("PUBLICATIONS_COUNT", input.publicationsCount);
  put("CITATIONS_COUNT", input.citationsCount);
  put("H_INDEX", input.hIndex);
  put("I10_INDEX", input.i10Index);
  return out;
}

/**
 * Oasis Calculated Metrics (D2): unique works, citations from OpenAlex reference only.
 * Does not Math.max across providers.
 */
export function calculateOasisMetrics(args: {
  uniqueWorks: WorkCitationInput[];
  /** Must be OpenAlex-sourced citations (or null when OA citation unknown). */
  openAlexCitationsByWorkId: Map<string, CitationCount>;
  truncationStatus: TruncationStatus;
  datasetAvailability: DatasetAvailability;
  recordedAt?: Date;
}): CalculatedMetricsResult {
  const works: WorkCitationInput[] = args.uniqueWorks.map((w) => ({
    id: w.id,
    citations: args.openAlexCitationsByWorkId.has(w.id)
      ? (args.openAlexCitationsByWorkId.get(w.id) ?? null)
      : w.citations,
  }));

  return calculateLocalSourceMetrics({
    source: "OASIS_CALCULATED",
    works,
    datasetAvailability: args.datasetAvailability,
    truncationStatus: args.truncationStatus,
    recordedAt: args.recordedAt,
  });
}
