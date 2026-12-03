import type { ExternalWorkReviewStatus, WorkDecisionKind } from "./types";

export type StoredWorkDecision = {
  stableWorkKey: string;
  decision: WorkDecisionKind;
  decidedAt: string;
  revokedAt: string | null;
  note?: string | null;
};

/**
 * Apply researcher decisions onto review status.
 * Decisions survive re-sync via stableWorkKey.
 * Revoked decisions are ignored (undo support).
 */
export function resolveReviewStatus(args: {
  autoStatus: ExternalWorkReviewStatus;
  decision: StoredWorkDecision | null | undefined;
}): ExternalWorkReviewStatus {
  const d = args.decision;
  if (!d || d.revokedAt) return args.autoStatus;
  if (d.decision === "CONFIRMED") return "CONFIRMED_BY_USER";
  if (d.decision === "REJECTED") return "REJECTED_BY_USER";
  return args.autoStatus;
}

export function revokeDecision(decision: StoredWorkDecision, at = new Date()): StoredWorkDecision {
  return {
    ...decision,
    revokedAt: at.toISOString(),
  };
}

export function upsertDecision(args: {
  previous: StoredWorkDecision | null;
  stableWorkKey: string;
  decision: WorkDecisionKind;
  note?: string | null;
  at?: Date;
}): StoredWorkDecision {
  return {
    stableWorkKey: args.stableWorkKey,
    decision: args.decision,
    decidedAt: (args.at ?? new Date()).toISOString(),
    revokedAt: null,
    note: args.note ?? args.previous?.note ?? null,
  };
}

/** Preserve decisions map across sync by stableWorkKey. */
export function mergeDecisionsPreserving(
  existing: StoredWorkDecision[],
  incomingKeys: string[]
): StoredWorkDecision[] {
  const keySet = new Set(incomingKeys);
  // Keep all decisions (including for works temporarily missing) so re-sync restores them.
  void keySet;
  return existing;
}
