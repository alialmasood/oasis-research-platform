/**
 * Identity matching foundation (Phase 1).
 * Author-identity matching is separate from work-authorship matching.
 * Not activated on live user import yet.
 */

import { parseAndValidateOrcid } from "./orcid";
import type {
  AuthorIdentityAssessment,
  AuthorIdentitySignals,
  IdentityMatchLevel,
  WorkAuthorshipAssessment,
  WorkAuthorshipSignals,
} from "./types";
import { normalizeTitle } from "./normalize";

function tokenizeName(name: string): string[] {
  return normalizeTitle(name)
    .split(" ")
    .map((t) => t.trim())
    .filter((t) => t.length > 1);
}

function nameVariantOverlap(
  platform: { ar?: string | null; en?: string | null },
  listed: string[]
): { overlap: number; total: number } {
  const platformTokens = new Set([
    ...tokenizeName(platform.ar ?? ""),
    ...tokenizeName(platform.en ?? ""),
  ]);
  if (platformTokens.size === 0 || listed.length === 0) {
    return { overlap: 0, total: 0 };
  }
  let overlap = 0;
  const listedTokens = new Set(listed.flatMap(tokenizeName));
  for (const t of listedTokens) {
    if (platformTokens.has(t)) overlap += 1;
  }
  return { overlap, total: Math.max(platformTokens.size, listedTokens.size) };
}

/**
 * Assess researcher ↔ external author identity.
 * ORCID string entry alone is never conclusive ownership.
 */
export function assessAuthorIdentity(
  signals: AuthorIdentitySignals
): AuthorIdentityAssessment {
  const notes: string[] = [];
  let level: IdentityMatchLevel = "INSUFFICIENT";
  let score = 0;
  let orcidChecksumValid: boolean | null = null;
  let ownershipConclusive = false;

  if (signals.orcid) {
    const parsed = parseAndValidateOrcid(signals.orcid);
    orcidChecksumValid = parsed.checksumValid;
    if (!parsed.ok) {
      notes.push(`orcid_invalid:${parsed.reason}`);
    } else {
      notes.push("orcid_checksum_valid");
      // Valid ORCID format is a strong identifier signal but not conclusive ownership
      // without provider confirmation / authenticated binding (Phase 2+).
      level = "STRONG_ID";
      score = Math.max(score, 70);
      notes.push("orcid_not_conclusive_ownership_without_binding");
    }
  }

  if (signals.scopusAuthorId?.trim()) {
    notes.push("scopus_author_id_present");
    if (level === "STRONG_ID") {
      score = Math.max(score, 85);
      notes.push("orcid_plus_scopus_strengthens_identity");
    } else {
      level = "EXTERNAL_AUTHOR_ID";
      score = Math.max(score, 60);
    }
  }

  if (signals.openAlexAuthorId?.trim() || signals.semanticScholarAuthorId?.trim()) {
    notes.push("external_author_profile_id_present");
    if (score < 60) {
      level = "EXTERNAL_AUTHOR_ID";
      score = Math.max(score, 55);
    }
  }

  if ((signals.affiliations?.length ?? 0) > 0 || (signals.researchFields?.length ?? 0) > 0) {
    notes.push("context_signals_present_non_blocking");
    // Affiliations must not reject identity on change; they only add weak context.
    if (level === "INSUFFICIENT") {
      level = "CONTEXT";
      score = Math.max(score, 20);
    }
  }

  // Ownership becomes conclusive only with multi-signal strong binding
  if (
    orcidChecksumValid &&
    signals.scopusAuthorId?.trim() &&
    (signals.openAlexAuthorId?.trim() || signals.semanticScholarAuthorId?.trim())
  ) {
    ownershipConclusive = true;
    score = Math.max(score, 92);
    notes.push("multi_provider_binding_conclusive");
  }

  return {
    level,
    score,
    orcidChecksumValid,
    notes,
    ownershipConclusive,
  };
}

/**
 * Assess whether a work is authored by the researcher.
 * DOI alone never proves authorship.
 */
export function assessWorkAuthorship(args: {
  author: AuthorIdentitySignals;
  work: WorkAuthorshipSignals;
}): WorkAuthorshipAssessment {
  const notes: string[] = ["doi_alone_insufficient"];
  let confidence = 0;
  let likely = false;

  if (args.work.doi?.trim()) {
    notes.push("doi_present_requires_author_evidence");
    confidence = Math.max(confidence, 10);
  }

  const overlap = nameVariantOverlap(
    { ar: args.author.displayNameAr, en: args.author.displayNameEn },
    args.work.listedAuthorNames ?? []
  );
  if (overlap.total > 0 && overlap.overlap > 0) {
    const ratio = overlap.overlap / overlap.total;
    confidence = Math.max(confidence, Math.round(ratio * 50));
    notes.push(`name_variant_overlap:${overlap.overlap}/${overlap.total}`);
    if (ratio >= 0.34) {
      likely = true;
      notes.push("name_variant_supports_authorship");
    }
  }

  if ((args.work.coAuthorOverlapCount ?? 0) >= 2) {
    confidence = Math.max(confidence, 65);
    likely = true;
    notes.push("coauthor_overlap_supports_authorship");
  }

  if ((args.work.externalAuthorIdsOnWork?.length ?? 0) > 0) {
    confidence = Math.max(confidence, 80);
    likely = true;
    notes.push("external_author_id_on_work");
  }

  return {
    likelyAuthoredByResearcher: likely,
    confidence,
    notes,
    doiAloneInsufficient: true,
  };
}

export type IdentityEpochTransition = {
  previousEpoch: number;
  nextEpoch: number;
  quarantinePreviousData: true;
  reason: string;
};

/**
 * When ORCID or Scopus Author ID changes, bump identity epoch and quarantine
 * previous-epoch data from being published as the new identity.
 */
function normalizeOrcidKey(raw: string | null | undefined): string | null {
  if (!raw?.trim()) return null;
  const parsed = parseAndValidateOrcid(raw);
  if (parsed.ok) return parsed.formatted;
  return raw.trim().toUpperCase();
}

function normalizeScopusKey(raw: string | null | undefined): string | null {
  if (!raw?.trim()) return null;
  const digits = raw.trim().match(/(\d{6,})/);
  return digits?.[1] ?? raw.trim();
}

export function planIdentityEpochTransition(args: {
  currentEpoch: number;
  previousOrcid: string | null;
  nextOrcid: string | null;
  previousScopusAuthorId: string | null;
  nextScopusAuthorId: string | null;
}): IdentityEpochTransition | null {
  const prevOrcid = normalizeOrcidKey(args.previousOrcid);
  const nextOrcid = normalizeOrcidKey(args.nextOrcid);
  const prevScopus = normalizeScopusKey(args.previousScopusAuthorId);
  const nextScopus = normalizeScopusKey(args.nextScopusAuthorId);

  const orcidChanged =
    prevOrcid !== nextOrcid && Boolean(prevOrcid || nextOrcid);
  const scopusChanged =
    prevScopus !== nextScopus && Boolean(prevScopus || nextScopus);

  if (!orcidChanged && !scopusChanged) return null;

  return {
    previousEpoch: args.currentEpoch,
    nextEpoch: args.currentEpoch + 1,
    quarantinePreviousData: true,
    reason: [
      orcidChanged ? "orcid_changed" : null,
      scopusChanged ? "scopus_author_id_changed" : null,
    ]
      .filter(Boolean)
      .join("+"),
  };
}
