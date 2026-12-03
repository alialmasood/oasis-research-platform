/**
 * Shadow Mode comparison between legacy live metrics and intelligence cache.
 */

export type LegacySnapshot = {
  publications: number | null;
  hIndex: number | null;
  citations: number | null;
  i10Index: number | null;
  durationMs: number;
};

export type IntelligenceSnapshot = {
  publications: number | null;
  hIndex: number | null;
  citations: number | null;
  i10Index: number | null;
  duplicateWorksEstimate: number;
  unknownCitations: number;
  sourceAvailability: Record<string, string>;
  dataCompleteness: string | null;
  durationMs: number;
};

export type ShadowComparison = {
  deltas: {
    publications: number | null;
    hIndex: number | null;
    citations: number | null;
    i10Index: number | null;
    responseTimeMs: number;
  };
  notes: string[];
  /** Legacy match is NOT a scientific accuracy criterion. */
  legacyMatchIsNotAccuracyCriterion: true;
};

export function compareLegacyAndIntelligence(
  legacy: LegacySnapshot,
  neu: IntelligenceSnapshot
): ShadowComparison {
  const delta = (a: number | null, b: number | null): number | null => {
    if (a == null || b == null) return null;
    return b - a;
  };

  const notes: string[] = [
    "Differences may reflect removal of cross-source Math.max mixing.",
    "Null vs zero semantics differ from legacy citedByCount defaults.",
    "Legacy match is not a scientific accuracy criterion.",
  ];

  if (neu.unknownCitations > 0) {
    notes.push(`Intelligence reports ${neu.unknownCitations} works with unknown citations.`);
  }
  if (neu.duplicateWorksEstimate > 0) {
    notes.push(
      `Intelligence estimated ${neu.duplicateWorksEstimate} unresolved merge candidates.`
    );
  }

  return {
    deltas: {
      publications: delta(legacy.publications, neu.publications),
      hIndex: delta(legacy.hIndex, neu.hIndex),
      citations: delta(legacy.citations, neu.citations),
      i10Index: delta(legacy.i10Index, neu.i10Index),
      responseTimeMs: neu.durationMs - legacy.durationMs,
    },
    notes,
    legacyMatchIsNotAccuracyCriterion: true,
  };
}
