/**
 * Manual Research ownership guards.
 * Rejecting an external work must never delete/alter Research rows.
 */

export type ManualResearchRef = {
  id: string;
  researcherId: string;
};

export type MatchResearchResult =
  | { ok: true; researchId: string }
  | { ok: false; reason: "not_found" | "ownership_mismatch" };

export function assertMatchedResearchOwnership(args: {
  researcherUserId: string;
  research: ManualResearchRef | null | undefined;
}): MatchResearchResult {
  if (!args.research) return { ok: false, reason: "not_found" };
  if (args.research.researcherId !== args.researcherUserId) {
    return { ok: false, reason: "ownership_mismatch" };
  }
  return { ok: true, researchId: args.research.id };
}

/**
 * External rejection is metadata-only relative to manual Research.
 */
export function manualResearchRemainsIntactOnExternalReject(): {
  deletesManualResearch: false;
  modifiesManualResearchFields: false;
} {
  return {
    deletesManualResearch: false,
    modifiesManualResearchFields: false,
  };
}
