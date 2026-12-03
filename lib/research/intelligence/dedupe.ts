/**
 * Safe publication deduplication (Phase 1).
 * - Same DOI → merge
 * - Different DOIs → never auto-merge
 * - Conflicting external ids (transitive) → keep separate + conflict notes
 * - Title similarity alone → candidate only (returned separately), no silent merge
 * - Per-source citations retained independently (no Math.max)
 */

import type {
  BibliometricSource,
  CitationCount,
  DedupedWork,
  ExternalWorkCandidate,
} from "./types";
import { normalizeDoi, normalizeTitle, titleYearKey } from "./normalize";
import { buildStableWorkKey } from "./stableWorkKey";

export type TitleMergeCandidate = {
  leftIndex: number;
  rightIndex: number;
  reason: string;
};

type MutableWork = {
  title: string;
  year: number | null;
  doi: string | null;
  normalizedDoi: string | null;
  authors: string[];
  venue: string | null;
  publicationType: string | null;
  isOpenAccess: boolean | null;
  sourceRecords: Map<
    BibliometricSource,
    {
      source: BibliometricSource;
      externalWorkId: string | null;
      citations: CitationCount;
      url: string | null;
    }
  >;
  externalIdIndex: Map<string, string>; // `${source}:${id}` → cluster marker
  conflicts: string[];
};

function sourceIdKey(source: BibliometricSource, id: string): string {
  return `${source}:${id}`;
}

function mergeAuthors(a: string[], b: string[]): string[] {
  const seen = new Set(a.map((x) => x.toLowerCase()));
  const out = [...a];
  for (const name of b) {
    if (!seen.has(name.toLowerCase())) {
      seen.add(name.toLowerCase());
      out.push(name);
    }
  }
  return out;
}

function toDeduped(work: MutableWork): DedupedWork {
  const sourceRecords = [...work.sourceRecords.values()];
  const stableWorkKey = buildStableWorkKey({
    doi: work.normalizedDoi,
    externalIds: sourceRecords.map((s) => ({
      source: s.source,
      id: s.externalWorkId,
    })),
    title: work.title,
    year: work.year,
  });

  return {
    stableWorkKey,
    title: work.title,
    year: work.year,
    yearUnknown: work.year == null,
    doi: work.doi,
    normalizedDoi: work.normalizedDoi,
    authors: work.authors,
    venue: work.venue,
    publicationType: work.publicationType,
    isOpenAccess: work.isOpenAccess,
    sourceRecords,
    conflicts: [...new Set(work.conflicts)],
  };
}

function wouldCreateTransitiveConflict(
  target: MutableWork,
  incoming: ExternalWorkCandidate
): string | null {
  const incomingDoi = normalizeDoi(incoming.doi);
  if (
    incomingDoi &&
    target.normalizedDoi &&
    incomingDoi !== target.normalizedDoi
  ) {
    return `doi_conflict:${target.normalizedDoi}!=${incomingDoi}`;
  }

  for (const rec of incoming.sourceRecords) {
    const extId = rec.externalWorkId?.trim();
    if (!extId) continue;
    const key = sourceIdKey(rec.source, extId);
    // If this external id is already claimed conceptually by checking other clusters,
    // handled at graph level below.
    const existing = target.sourceRecords.get(rec.source);
    if (
      existing?.externalWorkId &&
      existing.externalWorkId !== extId
    ) {
      return `source_id_conflict:${rec.source}:${existing.externalWorkId}!=${extId}`;
    }
    void key;
  }
  return null;
}

function absorb(target: MutableWork, incoming: ExternalWorkCandidate): void {
  if (incoming.title.trim().length > target.title.trim().length) {
    target.title = incoming.title.trim();
  }
  target.year = target.year ?? incoming.year ?? null;
  const doi = normalizeDoi(incoming.doi);
  if (doi && !target.normalizedDoi) {
    target.normalizedDoi = doi;
    target.doi = incoming.doi?.trim() || doi;
  }
  target.authors = mergeAuthors(target.authors, incoming.authors ?? []);
  target.venue = target.venue ?? incoming.venue ?? null;
  target.publicationType =
    target.publicationType ?? incoming.publicationType ?? null;
  if (target.isOpenAccess == null && incoming.isOpenAccess != null) {
    target.isOpenAccess = incoming.isOpenAccess;
  }

  for (const rec of incoming.sourceRecords) {
    const prev = target.sourceRecords.get(rec.source);
    if (!prev) {
      target.sourceRecords.set(rec.source, {
        source: rec.source,
        externalWorkId: rec.externalWorkId?.trim() || null,
        citations: rec.citations ?? null,
        url: rec.url ?? null,
      });
      continue;
    }
    // Same source: keep citations from this source only (prefer non-null; do not max with other sources)
    const citations =
      prev.citations == null
        ? (rec.citations ?? null)
        : rec.citations == null
          ? prev.citations
          : prev.citations; // prefer first known; never Math.max across providers
    target.sourceRecords.set(rec.source, {
      source: rec.source,
      externalWorkId: prev.externalWorkId ?? rec.externalWorkId?.trim() ?? null,
      citations,
      url: prev.url ?? rec.url ?? null,
    });
  }
}

function candidateToMutable(c: ExternalWorkCandidate): MutableWork {
  const normalizedDoi = normalizeDoi(c.doi);
  const work: MutableWork = {
    title: c.title.trim(),
    year: c.year ?? null,
    doi: c.doi?.trim() || normalizedDoi,
    normalizedDoi,
    authors: [...(c.authors ?? [])],
    venue: c.venue ?? null,
    publicationType: c.publicationType ?? null,
    isOpenAccess: c.isOpenAccess ?? null,
    sourceRecords: new Map(),
    externalIdIndex: new Map(),
    conflicts: [],
  };
  for (const rec of c.sourceRecords) {
    work.sourceRecords.set(rec.source, {
      source: rec.source,
      externalWorkId: rec.externalWorkId?.trim() || null,
      citations: rec.citations ?? null,
      url: rec.url ?? null,
    });
  }
  return work;
}

/**
 * Union-find style merge only on safe keys (DOI or identical external id within one source).
 * Detects transitive DOI conflicts via shared external ids.
 */
export function dedupeExternalWorks(candidates: ExternalWorkCandidate[]): {
  works: DedupedWork[];
  titleMergeCandidates: TitleMergeCandidate[];
} {
  const usable = candidates.filter((c) => c.title?.trim());
  const clusters: MutableWork[] = [];

  // Map from safe key → cluster index
  const byDoi = new Map<string, number>();
  const byExtId = new Map<string, number>(); // source:id → cluster

  const attachKeys = (idx: number, work: MutableWork) => {
    if (work.normalizedDoi) byDoi.set(work.normalizedDoi, idx);
    for (const rec of work.sourceRecords.values()) {
      if (rec.externalWorkId) {
        byExtId.set(sourceIdKey(rec.source, rec.externalWorkId), idx);
      }
    }
  };

  for (const cand of usable) {
    const doi = normalizeDoi(cand.doi);
    const extKeys = cand.sourceRecords
      .map((r) =>
        r.externalWorkId?.trim()
          ? sourceIdKey(r.source, r.externalWorkId.trim())
          : null
      )
      .filter((k): k is string => Boolean(k));

    const hitIndexes = new Set<number>();
    if (doi && byDoi.has(doi)) hitIndexes.add(byDoi.get(doi)!);
    for (const k of extKeys) {
      if (byExtId.has(k)) hitIndexes.add(byExtId.get(k)!);
    }

    if (hitIndexes.size === 0) {
      const created = candidateToMutable(cand);
      const idx = clusters.length;
      clusters.push(created);
      attachKeys(idx, created);
      continue;
    }

    if (hitIndexes.size > 1) {
      // Potential transitive conflict across clusters
      const indexes = [...hitIndexes];
      const dois = indexes
        .map((i) => clusters[i]!.normalizedDoi)
        .filter((d): d is string => Boolean(d));
      const uniqueDois = new Set(dois);
      if (uniqueDois.size > 1 || (doi && dois.some((d) => d !== doi))) {
        // Do not merge; keep as its own cluster with conflict note
        const created = candidateToMutable(cand);
        created.conflicts.push(
          `transitive_identity_conflict:refused_merge_distinct_dois:${[...uniqueDois].join(",")}`
        );
        const idx = clusters.length;
        clusters.push(created);
        // Do not attach conflicting ext keys that would bridge bad clusters
        if (created.normalizedDoi && !byDoi.has(created.normalizedDoi)) {
          byDoi.set(created.normalizedDoi, idx);
        }
        continue;
      }
    }

    const targetIdx = [...hitIndexes][0]!;
    const target = clusters[targetIdx]!;
    const conflict = wouldCreateTransitiveConflict(target, cand);
    if (conflict) {
      const created = candidateToMutable(cand);
      created.conflicts.push(conflict);
      const idx = clusters.length;
      clusters.push(created);
      if (created.normalizedDoi && !byDoi.has(created.normalizedDoi)) {
        byDoi.set(created.normalizedDoi, idx);
      }
      continue;
    }

    absorb(target, cand);
    // refresh keys
    attachKeys(targetIdx, target);
  }

  // Title-only merge candidates (never auto-applied)
  const titleMergeCandidates: TitleMergeCandidate[] = [];
  const byTitle = new Map<string, number[]>();
  clusters.forEach((w, idx) => {
    const key = titleYearKey(w.title, w.year);
    if (!key.startsWith("::")) {
      const list = byTitle.get(key) ?? [];
      list.push(idx);
      byTitle.set(key, list);
    }
  });
  for (const [, idxs] of byTitle) {
    if (idxs.length < 2) continue;
    for (let i = 0; i < idxs.length; i += 1) {
      for (let j = i + 1; j < idxs.length; j += 1) {
        const a = clusters[idxs[i]!]!;
        const b = clusters[idxs[j]!]!;
        if (
          a.normalizedDoi &&
          b.normalizedDoi &&
          a.normalizedDoi !== b.normalizedDoi
        ) {
          continue; // different DOI — never suggest merge
        }
        titleMergeCandidates.push({
          leftIndex: idxs[i]!,
          rightIndex: idxs[j]!,
          reason: "same_normalized_title_year_review_only",
        });
      }
    }
  }

  return {
    works: clusters.map(toDeduped),
    titleMergeCandidates,
  };
}

export function citationsForSource(
  work: DedupedWork,
  source: BibliometricSource
): CitationCount {
  return work.sourceRecords.find((s) => s.source === source)?.citations ?? null;
}

export { normalizeDoi, normalizeTitle };
