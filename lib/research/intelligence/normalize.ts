/** Shared normalization helpers for DOI/title/stable keys. */

export function normalizeDoi(raw?: string | null): string | null {
  if (!raw?.trim()) return null;
  const normalized = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
    .replace(/^doi:\s*/i, "")
    .trim();
  return normalized || null;
}

export function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/^\s*\[?\s*retracted\s*\]?\s*[:\-–—]?\s*/i, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function titleYearKey(title: string, year: number | null | undefined): string {
  return `${normalizeTitle(title)}::${year ?? ""}`;
}
