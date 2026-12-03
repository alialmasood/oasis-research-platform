/**
 * Unified publication type taxonomy while preserving source-native labels.
 * Integrity/retraction status is handled separately in publicationIntegrity.ts.
 */

export const UNIFIED_PUBLICATION_TYPES = [
  "ORIGINAL_RESEARCH_ARTICLE",
  "REVIEW_ARTICLE",
  "CONFERENCE_PAPER",
  "BOOK",
  "BOOK_CHAPTER",
  "EDITORIAL",
  "LETTER",
  "CORRECTION",
  "RETRACTION_NOTICE",
  "PREPRINT",
  "OTHER",
  "UNKNOWN",
] as const;

export type UnifiedPublicationType = (typeof UNIFIED_PUBLICATION_TYPES)[number];

export type PublicationTypeClassification = {
  unified: UnifiedPublicationType;
  sourceNative: string | null;
  isOriginalResearch: boolean;
  isCorrectionLike: boolean;
};

export function classifyPublicationType(args: {
  sourceNative?: string | null;
  title?: string | null;
}): PublicationTypeClassification {
  const raw = (args.sourceNative || "").trim();
  const title = (args.title || "").trim();
  const hay = `${raw} ${title}`.toLowerCase();
  const rawLower = raw.toLowerCase();

  // Source-native erratum/corrigendum is CORRECTION even if title starts with "RETRACTED:"
  if (
    /erratum|corrigendum/i.test(raw) ||
    /\b(corrigendum|erratum)\b/i.test(title)
  ) {
    return {
      unified: "CORRECTION",
      sourceNative: raw || null,
      isOriginalResearch: false,
      isCorrectionLike: true,
    };
  }

  // Retraction NOTICE document (not an original paper, not a corrigendum)
  const isRetractionNoticeNative =
    rawLower === "retraction" ||
    rawLower === "retraction-notice" ||
    rawLower === "retraction notice";
  const isRetractionNoticeTitle =
    /\bretraction notice\b/i.test(title) ||
    (/^\s*retraction\b/i.test(title) && !/\bcorrigendum|erratum\b/i.test(title));

  if (isRetractionNoticeNative || isRetractionNoticeTitle) {
    return {
      unified: "RETRACTION_NOTICE",
      sourceNative: raw || null,
      isOriginalResearch: false,
      isCorrectionLike: true,
    };
  }

  if (/preprint|posted-content|arxiv/i.test(hay)) {
    return {
      unified: "PREPRINT",
      sourceNative: raw || null,
      isOriginalResearch: false,
      isCorrectionLike: false,
    };
  }
  if (/review/i.test(hay) && !/peer.?review/i.test(hay)) {
    return {
      unified: "REVIEW_ARTICLE",
      sourceNative: raw || null,
      isOriginalResearch: false,
      isCorrectionLike: false,
    };
  }
  if (/conference|proceedings|paper-conference/i.test(hay)) {
    return {
      unified: "CONFERENCE_PAPER",
      sourceNative: raw || null,
      isOriginalResearch: false,
      isCorrectionLike: false,
    };
  }
  if (/\bbook-chapter|chapter\b/i.test(hay)) {
    return {
      unified: "BOOK_CHAPTER",
      sourceNative: raw || null,
      isOriginalResearch: false,
      isCorrectionLike: false,
    };
  }
  if (/\bbook\b/i.test(hay) && !/chapter/i.test(hay)) {
    return {
      unified: "BOOK",
      sourceNative: raw || null,
      isOriginalResearch: false,
      isCorrectionLike: false,
    };
  }
  if (/editorial/i.test(hay)) {
    return {
      unified: "EDITORIAL",
      sourceNative: raw || null,
      isOriginalResearch: false,
      isCorrectionLike: false,
    };
  }
  if (/\bletter\b/i.test(hay)) {
    return {
      unified: "LETTER",
      sourceNative: raw || null,
      isOriginalResearch: false,
      isCorrectionLike: false,
    };
  }

  // journal-article alone is NOT proof of original research
  if (/journal-article|article/i.test(raw) || /research.?article/i.test(hay)) {
    const explicitOriginal = /original|research-article|research article/i.test(
      hay
    );
    return {
      unified: explicitOriginal ? "ORIGINAL_RESEARCH_ARTICLE" : "OTHER",
      sourceNative: raw || null,
      isOriginalResearch: explicitOriginal,
      isCorrectionLike: false,
    };
  }

  if (!raw && !title) {
    return {
      unified: "UNKNOWN",
      sourceNative: null,
      isOriginalResearch: false,
      isCorrectionLike: false,
    };
  }

  return {
    unified: "OTHER",
    sourceNative: raw || null,
    isOriginalResearch: false,
    isCorrectionLike: false,
  };
}

export function extractCorrectionOfDoi(args: {
  title?: string | null;
  rawMeta?: unknown;
}): string | null {
  const title = args.title || "";
  const doiInTitle = title.match(/\b(10\.\d{4,9}\/[-._;()/:A-Z0-9]+)\b/i);
  if (
    doiInTitle &&
    /corrigendum|erratum|correction|retraction/i.test(title)
  ) {
    return doiInTitle[1]!.toLowerCase();
  }
  return null;
}
