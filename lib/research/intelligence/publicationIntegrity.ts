/**
 * Publication Integrity Status — independent of Publication Type.
 * Never auto-deletes or excludes works. Title-only signals stay weak.
 */

export const PUBLICATION_INTEGRITY_STATUSES = [
  "NOT_ASSESSED",
  "ACTIVE",
  "CORRECTION_RECORD",
  "RETRACTION_NOTICE_RECORD",
  "TITLE_HINT_RETRACTED",
  "SOURCE_FLAGGED_RETRACTED",
  "PUBLISHER_CONFIRMED_RETRACTED",
  "CONFLICTING_EVIDENCE",
  "NEEDS_REVIEW",
] as const;

export type PublicationIntegrityStatus =
  (typeof PUBLICATION_INTEGRITY_STATUSES)[number];

export type IntegrityEvidence = {
  status: PublicationIntegrityStatus;
  /** Human-readable, non-secret notes for diagnostics */
  notes: string[];
  /** Confidence 0–100; title-only stays low */
  confidence: number;
  relatedDoi: string | null;
  sources: Array<{
    provider: string;
    signal: string;
    weight: "weak" | "strong";
  }>;
};

export type IntegrityInput = {
  title?: string | null;
  sourceNativeType?: string | null;
  /** OpenAlex / Crossref-style explicit retraction flag when present */
  providerIsRetracted?: boolean | null;
  /** Explicit publisher statement when available */
  publisherRetractionConfirmed?: boolean | null;
  relatedCorrectionOfDoi?: string | null;
  unifiedType?: string | null;
  /**
   * When multiple sources disagree on is_retracted (true vs false),
   * prefer CONFLICTING_EVIDENCE over last-write-wins.
   */
  providerFlagsBySource?: Array<{
    source: string;
    isRetracted: boolean;
    checkedAt?: string | null;
  }>;
};

/** Detect true/false disagreement across provider flags (nulls ignored). */
export function hasConflictingRetractionFlags(
  flags: Array<{ isRetracted: boolean | null | undefined }> | null | undefined
): boolean {
  if (!flags?.length) return false;
  let sawTrue = false;
  let sawFalse = false;
  for (const f of flags) {
    if (f.isRetracted === true) sawTrue = true;
    if (f.isRetracted === false) sawFalse = true;
    if (sawTrue && sawFalse) return true;
  }
  return false;
}

/**
 * Assess integrity without mutating type taxonomy and without excluding works.
 */
export function assessPublicationIntegrity(
  input: IntegrityInput
): IntegrityEvidence {
  const notes: string[] = [];
  const sources: IntegrityEvidence["sources"] = [];
  const title = (input.title || "").trim();
  const relatedDoi = input.relatedCorrectionOfDoi ?? null;

  const titleHint = /^retracted\b/i.test(title) || /\b(retracted article)\b/i.test(title);
  if (titleHint) {
    sources.push({
      provider: "title",
      signal: "title_prefix_or_phrase_retracted",
      weight: "weak",
    });
    notes.push("title_contains_retracted_hint_not_sufficient_alone");
  }

  if (input.providerIsRetracted === true) {
    sources.push({
      provider: "openalex_or_provider",
      signal: "is_retracted=true",
      weight: "strong",
    });
    notes.push("provider_flag_is_retracted");
  } else if (input.providerIsRetracted === false) {
    sources.push({
      provider: "openalex_or_provider",
      signal: "is_retracted=false",
      weight: "strong",
    });
  }

  if (input.publisherRetractionConfirmed === true) {
    sources.push({
      provider: "publisher",
      signal: "publisher_confirmed_retraction",
      weight: "strong",
    });
    notes.push("publisher_confirmed");
  }

  const isCorrectionType =
    input.unifiedType === "CORRECTION" ||
    /erratum|corrigendum|correction/i.test(input.sourceNativeType || "") ||
    /\b(corrigendum|erratum)\b/i.test(title);

  const isRetractionNoticeType =
    input.unifiedType === "RETRACTION_NOTICE" ||
    /retraction-notice|^retraction$/i.test(input.sourceNativeType || "");

  const flagConflict =
    hasConflictingRetractionFlags(input.providerFlagsBySource) ||
    hasConflictingRetractionFlags([
      ...(input.providerFlagsBySource ?? []),
      { isRetracted: input.providerIsRetracted },
    ]);

  if (input.providerFlagsBySource?.length) {
    for (const f of input.providerFlagsBySource) {
      sources.push({
        provider: f.source,
        signal: `is_retracted=${f.isRetracted}${f.checkedAt ? `@${f.checkedAt}` : ""}`,
        weight: "strong",
      });
      notes.push(
        `provider_flag_${f.source}=${f.isRetracted}${f.checkedAt ? `;checkedAt=${f.checkedAt}` : ""}`
      );
    }
  }

  // Conflicting retraction flags across sources — never pick last-write-wins
  if (flagConflict && hasConflictingRetractionFlags(input.providerFlagsBySource)) {
    return {
      status: "CONFLICTING_EVIDENCE",
      notes: [...notes, "conflicting_is_retracted_across_sources", "no_auto_exclude"],
      confidence: 50,
      relatedDoi,
      sources,
    };
  }

  // Strong publisher confirmation wins
  if (input.publisherRetractionConfirmed === true) {
    return {
      status: "PUBLISHER_CONFIRMED_RETRACTED",
      notes,
      confidence: 95,
      relatedDoi,
      sources,
    };
  }

  // Provider flag on the work itself
  if (input.providerIsRetracted === true) {
    return {
      status: "SOURCE_FLAGGED_RETRACTED",
      notes,
      confidence: 85,
      relatedDoi,
      sources,
    };
  }

  // Correction / notice records are typed separately; integrity describes role
  if (isRetractionNoticeType) {
    return {
      status: "RETRACTION_NOTICE_RECORD",
      notes: [...notes, "record_is_retraction_notice_not_original"],
      confidence: 80,
      relatedDoi,
      sources,
    };
  }

  if (isCorrectionType) {
    // Title may say RETRACTED: Corrigendum while provider is_retracted=false
    if (titleHint && input.providerIsRetracted === false) {
      return {
        status: "CONFLICTING_EVIDENCE",
        notes: [
          ...notes,
          "title_hint_retracted_but_provider_is_retracted_false",
          "kept_as_correction_record_no_auto_exclude",
        ],
        confidence: 55,
        relatedDoi,
        sources,
      };
    }
    return {
      status: "CORRECTION_RECORD",
      notes: [...notes, "correction_or_erratum_record"],
      confidence: 75,
      relatedDoi,
      sources,
    };
  }

  if (titleHint) {
    return {
      status: "TITLE_HINT_RETRACTED",
      notes: [...notes, "insufficient_without_provider_or_publisher"],
      confidence: 25,
      relatedDoi,
      sources,
    };
  }

  if (input.providerIsRetracted === false && !titleHint) {
    return {
      status: "ACTIVE",
      notes,
      confidence: 70,
      relatedDoi,
      sources,
    };
  }

  return {
    status: "NOT_ASSESSED",
    notes: notes.length ? notes : ["no_integrity_signals"],
    confidence: 0,
    relatedDoi,
    sources,
  };
}
