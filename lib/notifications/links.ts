/**
 * Allow only same-origin relative app paths.
 * Rejects protocol-relative, absolute external, javascript:, data:, etc.
 */
export function sanitizeInternalLink(link: string | null | undefined): string | null {
  if (link == null) return null;
  const trimmed = link.trim();
  if (!trimmed) return null;
  if (!trimmed.startsWith("/")) return null;
  if (trimmed.startsWith("//")) return null;
  if (trimmed.includes("://")) return null;
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return null;
  const lower = trimmed.toLowerCase();
  if (lower.startsWith("/\\") || lower.includes("javascript:") || lower.includes("data:")) {
    return null;
  }
  if (trimmed.length > 500) return null;
  return trimmed;
}
