/**
 * Internal work identity is immutable `workId`.
 * Aliases (DOI / external ids / title-year fp) map onto that work.
 * Decisions attach to workId and survive fp→DOI transitions.
 */

import { createHash } from "node:crypto";
import { normalizeDoi, normalizeTitle } from "./normalize";

export type AliasKind =
  | "DOI"
  | "OPENALEX_WORK"
  | "SEMANTIC_SCHOLAR_PAPER"
  | "ORCID_PUT_CODE"
  | "SCOPUS_EID"
  | "TITLE_YEAR_FP";

export type WorkAlias = {
  kind: AliasKind;
  value: string;
};

export function titleYearFingerprint(title: string, year: number | null): string {
  const basis = `${normalizeTitle(title)}|${year ?? ""}`;
  return createHash("sha256").update(basis).digest("hex").slice(0, 24);
}

export function buildAliasesForCandidate(input: {
  doi?: string | null;
  title: string;
  year?: number | null;
  openAlexWorkId?: string | null;
  semanticScholarPaperId?: string | null;
  orcidPutCode?: string | null;
  scopusEid?: string | null;
}): WorkAlias[] {
  const aliases: WorkAlias[] = [];
  const doi = normalizeDoi(input.doi);
  if (doi) aliases.push({ kind: "DOI", value: doi });

  const oa = input.openAlexWorkId?.replace("https://openalex.org/", "").trim();
  if (oa) aliases.push({ kind: "OPENALEX_WORK", value: oa });

  const s2 = input.semanticScholarPaperId?.trim();
  if (s2) aliases.push({ kind: "SEMANTIC_SCHOLAR_PAPER", value: s2 });

  const put = input.orcidPutCode?.trim();
  if (put) aliases.push({ kind: "ORCID_PUT_CODE", value: put });

  const eid = input.scopusEid?.trim();
  if (eid) aliases.push({ kind: "SCOPUS_EID", value: eid });

  // Fingerprint is recorded for lookup/diagnostics but never sufficient alone to merge.
  aliases.push({
    kind: "TITLE_YEAR_FP",
    value: titleYearFingerprint(input.title, input.year ?? null),
  });

  return aliases;
}

export function pickCanonicalAliasKey(aliases: WorkAlias[]): string {
  const order: AliasKind[] = [
    "DOI",
    "OPENALEX_WORK",
    "SEMANTIC_SCHOLAR_PAPER",
    "ORCID_PUT_CODE",
    "SCOPUS_EID",
    "TITLE_YEAR_FP",
  ];
  for (const kind of order) {
    const hit = aliases.find((a) => a.kind === kind);
    if (hit) return `${kind.toLowerCase()}:${hit.value}`;
  }
  return `unknown:${createHash("sha1").update(String(Date.now())).digest("hex").slice(0, 12)}`;
}

export type DecisionKind = "CONFIRMED" | "REJECTED";

export type MergeDecisionConflict = {
  leftWorkId: string;
  rightWorkId: string;
  leftDecision: DecisionKind | null;
  rightDecision: DecisionKind | null;
  reason: string;
};

/**
 * Safe merge eligibility:
 * - Never merge on TITLE_YEAR_FP alone
 * - Never merge distinct DOIs
 * - Conflicting CONFIRMED vs REJECTED → block auto-merge
 */
export function evaluateMergeSafety(args: {
  leftAliases: WorkAlias[];
  rightAliases: WorkAlias[];
  leftDecision: DecisionKind | null;
  rightDecision: DecisionKind | null;
  leftWorkId: string;
  rightWorkId: string;
}): { canMerge: boolean; conflict?: MergeDecisionConflict; sharedStrongAlias?: WorkAlias } {
  const leftDois = new Set(args.leftAliases.filter((a) => a.kind === "DOI").map((a) => a.value));
  const rightDois = new Set(args.rightAliases.filter((a) => a.kind === "DOI").map((a) => a.value));
  for (const d of leftDois) {
    if (rightDois.size > 0 && !rightDois.has(d) && [...rightDois].some((x) => x !== d)) {
      return {
        canMerge: false,
        conflict: {
          leftWorkId: args.leftWorkId,
          rightWorkId: args.rightWorkId,
          leftDecision: args.leftDecision,
          rightDecision: args.rightDecision,
          reason: "distinct_doi",
        },
      };
    }
  }
  if (leftDois.size && rightDois.size) {
    const onlyLeft = [...leftDois].filter((d) => !rightDois.has(d));
    const onlyRight = [...rightDois].filter((d) => !leftDois.has(d));
    if (onlyLeft.length || onlyRight.length) {
      return {
        canMerge: false,
        conflict: {
          leftWorkId: args.leftWorkId,
          rightWorkId: args.rightWorkId,
          leftDecision: args.leftDecision,
          rightDecision: args.rightDecision,
          reason: "doi_conflict",
        },
      };
    }
  }

  const strongKinds: AliasKind[] = [
    "DOI",
    "OPENALEX_WORK",
    "SEMANTIC_SCHOLAR_PAPER",
    "ORCID_PUT_CODE",
    "SCOPUS_EID",
  ];
  let sharedStrong: WorkAlias | undefined;
  for (const kind of strongKinds) {
    const lv = new Set(args.leftAliases.filter((a) => a.kind === kind).map((a) => a.value));
    for (const a of args.rightAliases) {
      if (a.kind === kind && lv.has(a.value)) {
        sharedStrong = a;
        break;
      }
    }
    if (sharedStrong) break;
  }

  if (!sharedStrong) {
    return {
      canMerge: false,
      conflict: {
        leftWorkId: args.leftWorkId,
        rightWorkId: args.rightWorkId,
        leftDecision: args.leftDecision,
        rightDecision: args.rightDecision,
        reason: "no_strong_alias_fingerprint_insufficient",
      },
    };
  }

  if (
    args.leftDecision &&
    args.rightDecision &&
    args.leftDecision !== args.rightDecision
  ) {
    return {
      canMerge: false,
      conflict: {
        leftWorkId: args.leftWorkId,
        rightWorkId: args.rightWorkId,
        leftDecision: args.leftDecision,
        rightDecision: args.rightDecision,
        reason: "conflicting_researcher_decisions",
      },
    };
  }

  // Rejected work must never reappear via merge into accepted cluster silently
  if (args.leftDecision === "REJECTED" || args.rightDecision === "REJECTED") {
    if (args.leftDecision !== args.rightDecision && (args.leftDecision || args.rightDecision)) {
      return {
        canMerge: false,
        conflict: {
          leftWorkId: args.leftWorkId,
          rightWorkId: args.rightWorkId,
          leftDecision: args.leftDecision,
          rightDecision: args.rightDecision,
          reason: "rejected_work_merge_blocked",
        },
      };
    }
  }

  return { canMerge: true, sharedStrongAlias: sharedStrong };
}
