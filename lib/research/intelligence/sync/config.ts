import { resolveSyncEngineDefaults } from "../types";

export type SyncRuntimeConfig = ReturnType<typeof resolveSyncEngineDefaults> & {
  workerMaxJobsPerTick: number;
  workerMaxMs: number;
  lockTtlMs: number;
};

export function getSyncRuntimeConfig(
  env: NodeJS.ProcessEnv = process.env
): SyncRuntimeConfig {
  const base = resolveSyncEngineDefaults(env);
  const workerMaxJobsPerTick = Number.parseInt(
    env.RESEARCH_METRICS_WORKER_MAX_JOBS || "2",
    10
  );
  const workerMaxMs = Number.parseInt(
    env.RESEARCH_METRICS_WORKER_MAX_MS || "50000",
    10
  );
  const lockTtlMs = Number.parseInt(
    env.RESEARCH_METRICS_LOCK_TTL_MS || "120000",
    10
  );

  return {
    ...base,
    workerMaxJobsPerTick:
      Number.isFinite(workerMaxJobsPerTick) && workerMaxJobsPerTick > 0
        ? workerMaxJobsPerTick
        : 2,
    workerMaxMs: Number.isFinite(workerMaxMs) && workerMaxMs > 0 ? workerMaxMs : 50_000,
    lockTtlMs: Number.isFinite(lockTtlMs) && lockTtlMs > 0 ? lockTtlMs : 120_000,
  };
}

export function backoffDelayMs(attempt: number, baseMs = 1000): number {
  const exp = Math.min(60_000, baseMs * 2 ** Math.max(0, attempt - 1));
  const jitter = Math.floor(Math.random() * 500);
  return exp + jitter;
}
