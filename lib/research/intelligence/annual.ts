/**
 * Annual analytics helpers (schema/logic foundation for future UI).
 * Distinguishes publication year from citation occurrence year.
 * Citation occurrence-by-year is NOT computed without a temporal citation source.
 */

import type { CitationCount } from "./types";

export type AnnualWorkInput = {
  id: string;
  year: number | null;
  publicationType?: string | null;
  /** Current citations for the chosen reference source (not occurrence year). */
  currentCitations: CitationCount;
};

export type AnnualYearBucket = {
  year: number | "UNKNOWN";
  publicationsCount: number;
  /** Sum of *current* citations of works published in this year. */
  currentCitationsOfPublications: number | null;
  knownCitationWorks: number;
  unknownCitationWorks: number;
  citationCoveragePercent: number | null;
  averageCitationsKnownOnly: number | null;
  byType: Record<string, number>;
};

export type AnnualAnalyticsSummary = {
  buckets: AnnualYearBucket[];
  firstPublicationYear: number | null;
  latestPublicationYear: number | null;
  mostCited: Array<{ id: string; year: number | null; currentCitations: number }>;
  /** Explicitly unavailable without citation-history APIs. */
  citationsOccurredByYearAvailable: false;
};

export function buildAnnualAnalytics(
  works: AnnualWorkInput[],
  opts?: { mostCitedLimit?: number }
): AnnualAnalyticsSummary {
  const map = new Map<number | "UNKNOWN", AnnualYearBucket>();

  const ensure = (year: number | "UNKNOWN"): AnnualYearBucket => {
    let b = map.get(year);
    if (!b) {
      b = {
        year,
        publicationsCount: 0,
        currentCitationsOfPublications: 0,
        knownCitationWorks: 0,
        unknownCitationWorks: 0,
        citationCoveragePercent: null,
        averageCitationsKnownOnly: null,
        byType: {},
      };
      map.set(year, b);
    }
    return b;
  };

  for (const w of works) {
    const key: number | "UNKNOWN" = w.year == null ? "UNKNOWN" : w.year;
    const b = ensure(key);
    b.publicationsCount += 1;
    const typeKey = w.publicationType?.trim() || "UNKNOWN_TYPE";
    b.byType[typeKey] = (b.byType[typeKey] ?? 0) + 1;

    if (w.currentCitations == null) {
      b.unknownCitationWorks += 1;
    } else {
      b.knownCitationWorks += 1;
      b.currentCitationsOfPublications =
        (b.currentCitationsOfPublications ?? 0) + w.currentCitations;
    }
  }

  for (const b of map.values()) {
    if (b.knownCitationWorks === 0) {
      b.currentCitationsOfPublications = b.unknownCitationWorks > 0 ? null : 0;
      b.averageCitationsKnownOnly = b.publicationsCount === 0 ? null : null;
    } else {
      b.averageCitationsKnownOnly =
        Math.round(
          ((b.currentCitationsOfPublications ?? 0) / b.knownCitationWorks) * 100
        ) / 100;
    }
    const denom = b.publicationsCount;
    b.citationCoveragePercent =
      denom === 0
        ? null
        : Math.round((b.knownCitationWorks / denom) * 10000) / 100;
  }

  const numericYears = [...map.keys()].filter((y): y is number => y !== "UNKNOWN");
  numericYears.sort((a, b) => a - b);

  const buckets: AnnualYearBucket[] = [
    ...numericYears.map((y) => map.get(y)!),
    ...(map.has("UNKNOWN") ? [map.get("UNKNOWN")!] : []),
  ];

  const mostCited = works
    .filter((w): w is AnnualWorkInput & { currentCitations: number } =>
      typeof w.currentCitations === "number"
    )
    .sort((a, b) => b.currentCitations - a.currentCitations)
    .slice(0, opts?.mostCitedLimit ?? 10)
    .map((w) => ({
      id: w.id,
      year: w.year,
      currentCitations: w.currentCitations,
    }));

  return {
    buckets,
    firstPublicationYear: numericYears[0] ?? null,
    latestPublicationYear: numericYears[numericYears.length - 1] ?? null,
    mostCited,
    citationsOccurredByYearAvailable: false,
  };
}

/**
 * Explicit average-citations label: numerator / known denominator + coverage vs extracted.
 * Never hides unknown citations behind a silent zero.
 */
export function buildAverageCitationsLabel(args: {
  sumKnownCitations: number;
  knownCount: number;
  unknownCount: number;
  extractedCount: number;
}): string {
  if (args.knownCount <= 0) {
    return `average=unavailable; known=0; unknown=${args.unknownCount}; extracted=${args.extractedCount}; coverage=n/a`;
  }
  const avg =
    Math.round((args.sumKnownCitations / args.knownCount) * 100) / 100;
  const coverage =
    args.extractedCount <= 0
      ? null
      : Math.round((args.knownCount / args.extractedCount) * 10000) / 100;
  return `average=${avg} (sum=${args.sumKnownCitations}/known=${args.knownCount}); unknown=${args.unknownCount}; extracted=${args.extractedCount}; coverage=${coverage ?? "n/a"}%`;
}
