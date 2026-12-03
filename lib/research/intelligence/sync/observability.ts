/**
 * Per-job sync observability (no secrets / raw auth headers).
 *
 * Measurement scopes (do not treat partial scopes as full totals):
 * - httpRequests: adapterFetchJson / DOI enrichment HTTP only (when instrumented)
 * - doiEnrichment*: DOI lookup path only
 * - sourceDurationsMs: persist+adapter wall time per source inside the worker tick
 * - workerExecutionMs: CPU/wall time of this tick while holding the job
 * - totalElapsedMs: wall clock from job first start to success (may span parks)
 * - databaseQueries: counted call sites that opt in (not every Prisma query)
 * - cacheReadDurationsMs: analytics/cache warm reads when recorded by runners
 */

export type ProviderObs = {
  requests: number;
  retries: number;
  rateLimits: number;
  doiEnrichmentRequests: number;
  durationMs: number;
  errors: number;
};

export type SyncJobObservability = {
  jobId: string | null;
  scopeNotes: string[];
  externalRequestsByProvider: Record<string, ProviderObs>;
  doiEnrichmentRequests: number;
  doiEnrichmentCacheHits: number;
  doiEnrichmentDurationMs: number;
  retries: number;
  rateLimitEvents: number;
  retryAfterWaitMs: number;
  databaseQueries: number;
  databaseQueryScope: "instrumented_call_sites_only";
  sourceDurationsMs: Record<string, number>;
  workerExecutionMs: number;
  totalElapsedMs: number | null;
  cacheReadDurationsMs: number[];
  cacheP50Ms: number | null;
  cacheP95Ms: number | null;
  checkpointCount: number;
  parkCount: number;
  notes: string[];
  /** @deprecated use workerExecutionMs */
  workerDurationMs: number;
};

function pct(sorted: number[], p: number): number | null {
  if (!sorted.length) return null;
  const idx = Math.min(
    sorted.length - 1,
    Math.floor((p / 100) * sorted.length)
  );
  return sorted[idx] ?? null;
}

export function createSyncObservability(jobId?: string | null): SyncJobObservability {
  return {
    jobId: jobId ?? null,
    scopeNotes: [
      "http_counts_cover_instrumented_adapter_and_doi_paths_only",
      "db_query_count_is_opt_in_not_orm_total",
      "workerExecutionMs_is_current_tick_not_full_job_wall_clock",
      "totalElapsedMs_includes_park_gaps_when_available",
    ],
    externalRequestsByProvider: {},
    doiEnrichmentRequests: 0,
    doiEnrichmentCacheHits: 0,
    doiEnrichmentDurationMs: 0,
    retries: 0,
    rateLimitEvents: 0,
    retryAfterWaitMs: 0,
    databaseQueries: 0,
    databaseQueryScope: "instrumented_call_sites_only",
    sourceDurationsMs: {},
    workerExecutionMs: 0,
    totalElapsedMs: null,
    cacheReadDurationsMs: [],
    cacheP50Ms: null,
    cacheP95Ms: null,
    checkpointCount: 0,
    parkCount: 0,
    notes: [],
    workerDurationMs: 0,
  };
}

function ensureProvider(obs: SyncJobObservability, provider: string): ProviderObs {
  if (!obs.externalRequestsByProvider[provider]) {
    obs.externalRequestsByProvider[provider] = {
      requests: 0,
      retries: 0,
      rateLimits: 0,
      doiEnrichmentRequests: 0,
      durationMs: 0,
      errors: 0,
    };
  }
  return obs.externalRequestsByProvider[provider]!;
}

export function recordExternalRequest(
  obs: SyncJobObservability,
  provider: string,
  opts?: {
    retry?: boolean;
    rateLimited?: boolean;
    error?: boolean;
    durationMs?: number;
    waitMs?: number;
  }
) {
  const p = ensureProvider(obs, provider);
  p.requests += 1;
  if (opts?.retry) {
    p.retries += 1;
    obs.retries += 1;
  }
  if (opts?.rateLimited) {
    p.rateLimits += 1;
    obs.rateLimitEvents += 1;
  }
  if (opts?.error) p.errors += 1;
  if (opts?.durationMs) p.durationMs += opts.durationMs;
  if (opts?.waitMs) obs.retryAfterWaitMs += opts.waitMs;
}

export function recordDoiEnrichment(
  obs: SyncJobObservability,
  provider: string,
  opts?: { cacheHit?: boolean; durationMs?: number }
) {
  if (opts?.cacheHit) {
    obs.doiEnrichmentCacheHits += 1;
    return;
  }
  obs.doiEnrichmentRequests += 1;
  ensureProvider(obs, provider).doiEnrichmentRequests += 1;
  ensureProvider(obs, provider).requests += 1;
  if (opts?.durationMs) {
    obs.doiEnrichmentDurationMs += opts.durationMs;
    ensureProvider(obs, provider).durationMs += opts.durationMs;
  }
}

export function recordDbQuery(obs: SyncJobObservability, n = 1) {
  obs.databaseQueries += n;
}

export function recordSourceDuration(
  obs: SyncJobObservability,
  source: string,
  durationMs: number
) {
  obs.sourceDurationsMs[source] = (obs.sourceDurationsMs[source] ?? 0) + durationMs;
}

export function recordCacheRead(obs: SyncJobObservability, durationMs: number) {
  obs.cacheReadDurationsMs.push(durationMs);
  const sorted = [...obs.cacheReadDurationsMs].sort((a, b) => a - b);
  obs.cacheP50Ms = pct(sorted, 50);
  obs.cacheP95Ms = pct(sorted, 95);
}

export function finalizeObservabilityTimings(
  obs: SyncJobObservability,
  args: { workerExecutionMs: number; totalElapsedMs?: number | null }
) {
  obs.workerExecutionMs = args.workerExecutionMs;
  obs.workerDurationMs = args.workerExecutionMs;
  if (args.totalElapsedMs != null) obs.totalElapsedMs = args.totalElapsedMs;
}

export function sanitizeObservability(
  obs: SyncJobObservability
): SyncJobObservability {
  return {
    ...obs,
    notes: obs.notes.map((n) => n.slice(0, 500)),
    scopeNotes: [...obs.scopeNotes],
  };
}
