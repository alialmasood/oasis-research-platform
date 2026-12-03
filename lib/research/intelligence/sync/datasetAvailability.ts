import type { DatasetAvailability } from "../types";

const PRIMARY_SOURCES = new Set([
  "ORCID",
  "OPENALEX",
  "SCOPUS",
  "SEMANTIC_SCHOLAR",
]);

export type SourceAvailabilityRow = {
  source: string;
  availability: string;
  identityEpoch?: number | null;
};

/**
 * Empty works are NOT automatically a confirmed zero catalog.
 * - workCount > 0 → AVAILABLE
 * - at least one primary source succeeded (AVAILABLE/PARTIAL) with zero works → EMPTY_COMPLETE
 * - otherwise → UNAVAILABLE (missing keys / author not found / errors)
 */
export function resolveOasisDatasetAvailability(args: {
  workCount: number;
  sourceStates: SourceAvailabilityRow[];
  identityEpoch: number;
}): DatasetAvailability {
  if (args.workCount > 0) return "AVAILABLE";

  const states = args.sourceStates.filter((s) => {
    if (!PRIMARY_SOURCES.has(s.source)) return false;
    if (s.identityEpoch == null) return true;
    return s.identityEpoch === args.identityEpoch;
  });

  if (!states.length) return "UNAVAILABLE";

  const anyVerified = states.some(
    (s) => s.availability === "AVAILABLE" || s.availability === "PARTIAL"
  );
  if (anyVerified) return "EMPTY_COMPLETE";
  return "UNAVAILABLE";
}
