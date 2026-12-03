/**
 * Conservative author identity resolution evidence scoring.
 * DOI alone / first authorship alone is never conclusive ownership.
 */

export type IdentityEvidence = {
  orcidExactMatch: boolean;
  nameScore: number;
  multiWorkAgreement: number;
  externalIdAgreement: number;
  affiliationHint: boolean;
  notes: string[];
};

export type IdentityDecision = {
  accept: boolean;
  confidence: number;
  needsReview: boolean;
  evidence: IdentityEvidence;
  reason: string;
};

function tokens(name: string): Set<string> {
  return new Set(
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter((t) => t.length > 1)
  );
}

export function nameSimilarity(a: string, b: string): number {
  const A = tokens(a);
  const B = tokens(b);
  if (!A.size || !B.size) return 0;
  let hit = 0;
  for (const t of A) if (B.has(t)) hit += 1;
  return hit / Math.max(A.size, B.size);
}

/** Common Arabic/English transliteration variants for matching. */
export function expandNameVariants(name: string): string[] {
  const base = name.trim();
  if (!base) return [];
  const variants = new Set<string>([base]);
  if (/Hussein/i.test(base)) variants.add(base.replace(/Hussein/gi, "Hussien"));
  if (/Hussien/i.test(base)) variants.add(base.replace(/Hussien/gi, "Hussein"));
  if (/\bMohamed\b/i.test(base))
    variants.add(base.replace(/\bMohamed\b/gi, "Muhammad"));
  if (/\bMuhammad\b/i.test(base))
    variants.add(base.replace(/\bMuhammad\b/gi, "Mohamed"));
  if (/\bAhmed\b/i.test(base)) variants.add(base.replace(/\bAhmed\b/gi, "Ahmad"));
  if (/\bAhmad\b/i.test(base)) variants.add(base.replace(/\bAhmad\b/gi, "Ahmed"));
  return [...variants];
}

export function bestNameScore(candidateName: string, targetNames: string[]): number {
  let best = 0;
  for (const t of targetNames) {
    for (const v of expandNameVariants(t)) {
      best = Math.max(best, nameSimilarity(candidateName, v));
    }
  }
  return best;
}

/**
 * Accept linked OpenAlex/S2 author only with strong evidence.
 * Thresholds intentionally high to avoid false auto-linking.
 */
export function decideAuthorIdentityLink(args: {
  researcherOrcid?: string | null;
  researcherNames: string[];
  candidate: {
    orcid?: string | null;
    displayName?: string | null;
    worksSharedWithResearcherDois?: number;
    externalIdsAgree?: boolean;
    affiliationHint?: boolean;
  };
}): IdentityDecision {
  const notes: string[] = [];
  const orcidExact =
    Boolean(args.researcherOrcid) &&
    Boolean(args.candidate.orcid) &&
    (args.candidate.orcid || "")
      .toLowerCase()
      .includes((args.researcherOrcid || "").toLowerCase());
  if (orcidExact) notes.push("orcid_exact_on_author_record");

  const nameScore = bestNameScore(
    args.candidate.displayName || "",
    args.researcherNames
  );
  if (nameScore >= 0.5) notes.push(`name_score=${nameScore.toFixed(2)}`);

  const multi = args.candidate.worksSharedWithResearcherDois ?? 0;
  if (multi >= 2) notes.push(`multi_work_doi_agreement=${multi}`);

  const ext = Boolean(args.candidate.externalIdsAgree);
  if (ext) notes.push("external_id_agreement");

  const aff = Boolean(args.candidate.affiliationHint);
  if (aff) notes.push("affiliation_hint");

  let confidence = 0;
  if (orcidExact) confidence += 70;
  confidence += Math.round(nameScore * 25);
  confidence += Math.min(20, multi * 8);
  if (ext) confidence += 10;
  if (aff) confidence += 5;
  confidence = Math.min(100, confidence);

  // Never accept on DOI/name alone without ORCID or multi-work agreement
  const accept =
    orcidExact ||
    (multi >= 2 && nameScore >= 0.5) ||
    (multi >= 1 && nameScore >= 0.66 && ext);

  const needsReview = !accept;
  return {
    accept,
    confidence,
    needsReview,
    evidence: {
      orcidExactMatch: orcidExact,
      nameScore,
      multiWorkAgreement: multi,
      externalIdAgreement: ext ? 1 : 0,
      affiliationHint: aff,
      notes,
    },
    reason: accept
      ? "sufficient_identity_evidence"
      : "insufficient_identity_evidence_needs_review",
  };
}
