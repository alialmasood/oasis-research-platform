import { createHash } from "node:crypto";
import { normalizeDoi, normalizeTitle } from "./normalize";

/**
 * Stable work identity for decisions across sync recreations.
 * Priority: DOI → primary external work id → title+year fingerprint.
 */
export function buildStableWorkKey(input: {
  doi?: string | null;
  externalIds?: Array<{ source: string; id: string | null | undefined }>;
  title: string;
  year?: number | null;
}): string {
  const doi = normalizeDoi(input.doi);
  if (doi) return `doi:${doi}`;

  const ext = (input.externalIds ?? [])
    .map((e) => ({ source: e.source, id: e.id?.trim() || null }))
    .filter((e): e is { source: string; id: string } => Boolean(e.id))
    .sort((a, b) => a.source.localeCompare(b.source) || a.id.localeCompare(b.id));

  if (ext.length > 0) {
    return `ext:${ext[0]!.source}:${ext[0]!.id}`;
  }

  const basis = `${normalizeTitle(input.title)}|${input.year ?? ""}`;
  const hash = createHash("sha256").update(basis).digest("hex").slice(0, 24);
  return `fp:${hash}`;
}
