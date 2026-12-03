import type {
  DataCompletenessReport,
  ExternalWorkReviewStatus,
  TruncationStatus,
} from "./types";
import { isApprovedForPublicExtracted } from "./types";

export type CompletenessWorkInput = {
  reviewStatus: ExternalWorkReviewStatus;
  /** True when the work has at least one external (non-manual) source record. */
  hasExternalSource: boolean;
  /** null = unknown citations for the chosen reference source. */
  referenceCitations: number | null;
};

/**
 * Measurable completeness only — no opaque aggregate score.
 * Citation coverage = known / extracted * 100 when extracted > 0.
 */
export function buildDataCompletenessReport(args: {
  works: CompletenessWorkInput[];
  truncationStatus: TruncationStatus;
}): DataCompletenessReport {
  const extracted = args.works.filter((w) => w.hasExternalSource);
  const extractedWorksCount = extracted.length;

  let acceptedWorksCount = 0;
  let needsReviewCount = 0;
  let rejectedWorksCount = 0;
  let knownCitationsCount = 0;
  let unknownCitationsCount = 0;

  for (const w of extracted) {
    if (w.reviewStatus === "NEEDS_REVIEW") needsReviewCount += 1;
    else if (w.reviewStatus === "REJECTED_BY_USER") rejectedWorksCount += 1;
    else if (isApprovedForPublicExtracted(w.reviewStatus)) acceptedWorksCount += 1;

    if (w.referenceCitations === null) unknownCitationsCount += 1;
    else knownCitationsCount += 1;
  }

  const citationCoveragePercent =
    extractedWorksCount === 0
      ? null
      : Math.round((knownCitationsCount / extractedWorksCount) * 10000) / 100;

  return {
    extractedWorksCount,
    acceptedWorksCount,
    needsReviewCount,
    rejectedWorksCount,
    knownCitationsCount,
    unknownCitationsCount,
    citationCoveragePercent,
    truncationStatus: args.truncationStatus,
  };
}
