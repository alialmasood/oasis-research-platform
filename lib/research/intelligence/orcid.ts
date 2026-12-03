/**
 * ORCID format + ISO 7064 MOD 11-2 checksum validation.
 * Pattern match alone is insufficient for ownership (Phase 1 identity rules).
 */

const ORCID_PATTERN =
  /^(\d{4})-(\d{4})-(\d{4})-(\d{3}[\dX])$/i;

export function extractOrcidDigits(raw: string | null | undefined): string | null {
  if (!raw?.trim()) return null;
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\/(www\.)?orcid\.org\//i, "")
    .replace(/\s+/g, "");
  const compact = cleaned.replace(/-/g, "").toUpperCase();
  if (!/^\d{15}[\dX]$/.test(compact)) return null;
  return compact;
}

export function formatOrcid(compact: string): string {
  const c = compact.toUpperCase();
  return `${c.slice(0, 4)}-${c.slice(4, 8)}-${c.slice(8, 12)}-${c.slice(12, 16)}`;
}

/** ISO 7064 MOD 11-2 check character for the first 15 digits. */
export function computeOrcidChecksumDigit(base15: string): string {
  let total = 0;
  for (let i = 0; i < 15; i += 1) {
    total = (total + Number(base15[i])) * 2;
  }
  const remainder = total % 11;
  const result = (12 - remainder) % 11;
  return result === 10 ? "X" : String(result);
}

export function isValidOrcidChecksum(raw: string | null | undefined): boolean {
  const compact = extractOrcidDigits(raw);
  if (!compact) return false;
  const expected = computeOrcidChecksumDigit(compact.slice(0, 15));
  return expected === compact[15];
}

export type OrcidParseResult = {
  ok: boolean;
  formatted: string | null;
  compact: string | null;
  patternValid: boolean;
  checksumValid: boolean;
  reason: string;
};

export function parseAndValidateOrcid(raw: string | null | undefined): OrcidParseResult {
  if (!raw?.trim()) {
    return {
      ok: false,
      formatted: null,
      compact: null,
      patternValid: false,
      checksumValid: false,
      reason: "empty",
    };
  }

  const withoutUrl = raw
    .trim()
    .replace(/^https?:\/\/(www\.)?orcid\.org\//i, "")
    .trim();

  const patternValid = ORCID_PATTERN.test(withoutUrl);
  const compact = extractOrcidDigits(withoutUrl);
  if (!compact) {
    return {
      ok: false,
      formatted: null,
      compact: null,
      patternValid,
      checksumValid: false,
      reason: "invalid_pattern",
    };
  }

  const checksumValid = isValidOrcidChecksum(compact);
  if (!checksumValid) {
    return {
      ok: false,
      formatted: formatOrcid(compact),
      compact,
      patternValid: true,
      checksumValid: false,
      reason: "invalid_checksum",
    };
  }

  return {
    ok: true,
    formatted: formatOrcid(compact),
    compact,
    patternValid: true,
    checksumValid: true,
    reason: "valid",
  };
}
