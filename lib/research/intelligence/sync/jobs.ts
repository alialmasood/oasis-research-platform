import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";
import { getSyncRuntimeConfig, backoffDelayMs } from "./config";
import type { Prisma } from "@prisma/client";

/** Fixed advisory lock key for global sync acquisition (serialize COUNT+claim). */
export const RESEARCH_METRICS_SYNC_ADVISORY_LOCK = 872_014_001;

export type AcquiredJob = {
  id: string;
  userId: string;
  attemptCount: number;
  maxAttempts: number;
  lockOwnerToken: string;
  trigger: string;
  payload: unknown;
  startedAt: Date | null;
};

export type SourcePageCheckpoint = {
  cursor?: string | null;
  offset?: number | null;
  pagesFetched?: number;
  completed?: boolean;
  retrievedCount?: number;
};

export type SyncCheckpoint = {
  completedSources: string[];
  finalizeDone?: boolean;
  identityEpoch: number;
  resume?: boolean;
  parkedAt?: string;
  parkReason?: string;
  /** Number of time-budget parks; caps infinite restart-from-start loops. */
  parkCount?: number;
  /** In-source pagination resume state keyed by source name. */
  sourcePages?: Record<string, SourcePageCheckpoint>;
  doiEnrichmentDone?: boolean;
  observability?: Record<string, unknown>;
};

/** Hard cap on park/resume cycles for one job lifetime. */
export const MAX_SYNC_PARK_COUNT = 24;

/**
 * Atomically acquire next eligible job under global concurrency.
 * Uses PostgreSQL transaction advisory lock so concurrent COUNT cannot overrun the limit.
 * Isolation: Read Committed + pg_advisory_xact_lock serializes acquirers.
 */
export async function acquireNextSyncJob(
  workerToken: string = randomUUID()
): Promise<AcquiredJob | null> {
  const cfg = getSyncRuntimeConfig();
  const lockMs = cfg.lockTtlMs;
  const globalLimit = cfg.globalConcurrentResearchers;

  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${RESEARCH_METRICS_SYNC_ADVISORY_LOCK})`;

      const rows = await tx.$queryRaw<
        Array<{
          id: string;
          user_id: string;
          attempt_count: number;
          max_attempts: number;
          trigger: string;
          lock_owner_token: string;
          payload: unknown;
          started_at: Date | null;
        }>
      >`
        WITH running AS (
          SELECT COUNT(*)::int AS c
          FROM researcher_metrics_sync_jobs
          WHERE status = 'RUNNING'
            AND lock_expires_at IS NOT NULL
            AND lock_expires_at > NOW()
        ),
        candidate AS (
          SELECT j.id
          FROM researcher_metrics_sync_jobs j
          WHERE j.status = 'PENDING'
            AND j.run_after <= NOW()
            AND NOT EXISTS (
              SELECT 1
              FROM researcher_metrics_sync_jobs r
              WHERE r.user_id = j.user_id
                AND r.status = 'RUNNING'
                AND r.lock_expires_at IS NOT NULL
                AND r.lock_expires_at > NOW()
            )
            AND (SELECT c FROM running) < ${globalLimit}
          ORDER BY j.run_after ASC, j.created_at ASC
          FOR UPDATE OF j SKIP LOCKED
          LIMIT 1
        )
        UPDATE researcher_metrics_sync_jobs j
        SET
          status = 'RUNNING',
          locked_at = NOW(),
          lock_owner_token = ${workerToken},
          lock_expires_at = NOW() + (${lockMs} || ' milliseconds')::interval,
          started_at = COALESCE(j.started_at, NOW()),
          attempt_count = CASE
            WHEN COALESCE((j.payload->>'resume')::boolean, false) THEN j.attempt_count
            ELSE j.attempt_count + 1
          END,
          payload = CASE
            WHEN j.payload IS NULL THEN NULL
            ELSE (j.payload::jsonb - 'resume')
          END,
          updated_at = NOW()
        FROM candidate
        WHERE j.id = candidate.id
        RETURNING j.id, j.user_id, j.attempt_count, j.max_attempts, j.trigger, j.lock_owner_token, j.payload, j.started_at;
      `;

      const row = rows[0];
      if (!row) return null;
      return {
        id: row.id,
        userId: row.user_id,
        attemptCount: row.attempt_count,
        maxAttempts: row.max_attempts,
        lockOwnerToken: row.lock_owner_token,
        trigger: row.trigger,
        payload: row.payload,
        startedAt: row.started_at ? new Date(row.started_at) : null,
      };
    },
    {
      maxWait: 10_000,
      timeout: 15_000,
      isolationLevel: "ReadCommitted",
    }
  );
}

/** Recover expired RUNNING jobs back to PENDING (restart-safe), preserving checkpoint. */
export async function recoverExpiredRunningJobs(): Promise<number> {
  const result = await prisma.$executeRaw`
    UPDATE researcher_metrics_sync_jobs
    SET
      status = 'PENDING',
      lock_owner_token = NULL,
      lock_expires_at = NULL,
      locked_at = NULL,
      payload = CASE
        WHEN payload IS NULL THEN jsonb_build_object('resume', true, 'parkReason', 'lock_expired_recovered')
        ELSE payload || jsonb_build_object('resume', true, 'parkReason', 'lock_expired_recovered')
      END,
      last_error = COALESCE(last_error, 'lock_expired_recovered'),
      run_after = NOW(),
      updated_at = NOW()
    WHERE status = 'RUNNING'
      AND (lock_expires_at IS NULL OR lock_expires_at <= NOW())
  `;
  return typeof result === "number" ? result : Number(result);
}

/**
 * Renew lock only if this worker still owns a NON-EXPIRED lock.
 * Expired workers cannot renew after another worker may have recovered the job.
 */
export async function renewJobLock(args: {
  jobId: string;
  lockOwnerToken: string;
}): Promise<boolean> {
  const cfg = getSyncRuntimeConfig();
  const updated = await prisma.$executeRaw`
    UPDATE researcher_metrics_sync_jobs
    SET
      lock_expires_at = NOW() + (${cfg.lockTtlMs} || ' milliseconds')::interval,
      updated_at = NOW()
    WHERE id = ${args.jobId}
      AND status = 'RUNNING'
      AND lock_owner_token = ${args.lockOwnerToken}
      AND lock_expires_at IS NOT NULL
      AND lock_expires_at > NOW()
  `;
  return Number(updated) > 0;
}

export async function completeJobSuccess(args: {
  jobId: string;
  lockOwnerToken: string;
  result?: unknown;
}): Promise<boolean> {
  const updated = await prisma.$executeRaw`
    UPDATE researcher_metrics_sync_jobs
    SET
      status = 'SUCCEEDED',
      finished_at = NOW(),
      lock_owner_token = NULL,
      lock_expires_at = NULL,
      locked_at = NULL,
      result = ${args.result ? JSON.stringify(args.result) : null}::jsonb,
      updated_at = NOW()
    WHERE id = ${args.jobId}
      AND lock_owner_token = ${args.lockOwnerToken}
      AND status = 'RUNNING'
      AND lock_expires_at IS NOT NULL
      AND lock_expires_at > NOW()
  `;
  return Number(updated) > 0;
}

export async function failOrRetryJob(args: {
  jobId: string;
  lockOwnerToken: string;
  attemptCount: number;
  maxAttempts: number;
  error: string;
}): Promise<"FAILED" | "PENDING" | "FENCED"> {
  if (args.attemptCount >= args.maxAttempts) {
    const updated = await prisma.$executeRaw`
      UPDATE researcher_metrics_sync_jobs
      SET
        status = 'FAILED',
        finished_at = NOW(),
        last_error = ${args.error},
        lock_owner_token = NULL,
        lock_expires_at = NULL,
        locked_at = NULL,
        updated_at = NOW()
      WHERE id = ${args.jobId}
        AND lock_owner_token = ${args.lockOwnerToken}
        AND status = 'RUNNING'
        AND lock_expires_at IS NOT NULL
        AND lock_expires_at > NOW()
    `;
    return Number(updated) > 0 ? "FAILED" : "FENCED";
  }

  const delay = backoffDelayMs(args.attemptCount);
  const updated = await prisma.$executeRaw`
    UPDATE researcher_metrics_sync_jobs
    SET
      status = 'PENDING',
      last_error = ${args.error},
      run_after = NOW() + (${delay} || ' milliseconds')::interval,
      lock_owner_token = NULL,
      lock_expires_at = NULL,
      locked_at = NULL,
      updated_at = NOW()
    WHERE id = ${args.jobId}
      AND lock_owner_token = ${args.lockOwnerToken}
      AND status = 'RUNNING'
      AND lock_expires_at IS NOT NULL
      AND lock_expires_at > NOW()
  `;
  return Number(updated) > 0 ? "PENDING" : "FENCED";
}

/** Park job for resume (worker time budget) without consuming a retry attempt. */
export async function parkJobForResume(args: {
  jobId: string;
  lockOwnerToken: string;
  checkpoint: SyncCheckpoint;
  /** Durable delay before the job becomes eligible again (Retry-After / rate limit). */
  runAfterMs?: number;
}): Promise<boolean> {
  const delay = Math.max(0, Math.floor(args.runAfterMs ?? 0));
  const payload = {
    ...args.checkpoint,
    resume: true,
    parkedAt: new Date().toISOString(),
    parkReason: args.checkpoint.parkReason ?? "worker_time_budget",
  };
  const updated = await prisma.$executeRaw`
    UPDATE researcher_metrics_sync_jobs
    SET
      status = 'PENDING',
      payload = ${JSON.stringify(payload)}::jsonb,
      lock_owner_token = NULL,
      lock_expires_at = NULL,
      locked_at = NULL,
      run_after = NOW() + (${delay} || ' milliseconds')::interval,
      last_error = 'parked_for_resume',
      updated_at = NOW()
    WHERE id = ${args.jobId}
      AND lock_owner_token = ${args.lockOwnerToken}
      AND status = 'RUNNING'
      AND lock_expires_at IS NOT NULL
      AND lock_expires_at > NOW()
  `;
  return Number(updated) > 0;
}

export async function saveCheckpoint(args: {
  jobId: string;
  lockOwnerToken: string;
  checkpoint: SyncCheckpoint;
}): Promise<boolean> {
  const updated = await prisma.$executeRaw`
    UPDATE researcher_metrics_sync_jobs
    SET
      payload = ${JSON.stringify(args.checkpoint)}::jsonb,
      updated_at = NOW()
    WHERE id = ${args.jobId}
      AND lock_owner_token = ${args.lockOwnerToken}
      AND status = 'RUNNING'
      AND lock_expires_at IS NOT NULL
      AND lock_expires_at > NOW()
  `;
  return Number(updated) > 0;
}

export async function enqueueUserSyncJob(args: {
  userId: string;
  trigger: "MANUAL" | "TTL_EXPIRED" | "IDENTITY_CHANGED" | "INTERNAL_SCHEDULE" | "SYSTEM";
  force?: boolean;
}): Promise<{ ok: boolean; jobId?: string; reason?: string }> {
  const cfg = getSyncRuntimeConfig();

  if (!args.force && args.trigger === "MANUAL") {
    const recent = await prisma.researcherMetricsSyncJob.findFirst({
      where: {
        userId: args.userId,
        trigger: "MANUAL",
        createdAt: { gte: new Date(Date.now() - cfg.manualCooldownMs) },
      },
      orderBy: { createdAt: "desc" },
    });
    if (recent) {
      return { ok: false, reason: "manual_cooldown" };
    }
  }

  try {
    const job = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${RESEARCH_METRICS_SYNC_ADVISORY_LOCK})`;
      const active = await tx.researcherMetricsSyncJob.findFirst({
        where: {
          userId: args.userId,
          status: { in: ["PENDING", "RUNNING"] },
        },
      });
      if (active) {
        return { duplicate: true as const, id: active.id };
      }
      const created = await tx.researcherMetricsSyncJob.create({
        data: {
          userId: args.userId,
          status: "PENDING",
          trigger: args.trigger,
          maxAttempts: cfg.transientFailureRetries,
          runAfter: new Date(),
          updatedAt: new Date(),
        },
      });
      return { duplicate: false as const, id: created.id };
    });

    if (job.duplicate) {
      return { ok: false, reason: "duplicate_active_job", jobId: job.id };
    }
    return { ok: true, jobId: job.id };
  } catch (err) {
    // Unique partial index race
    const message = err instanceof Error ? err.message : String(err);
    if (message.includes("researcher_metrics_sync_jobs_one_active_per_user")) {
      return { ok: false, reason: "duplicate_active_job" };
    }
    throw err;
  }
}

export async function cancelObsoleteJobsForEpoch(args: {
  userId: string;
  obsoleteBeforeEpoch: number;
}): Promise<number> {
  const result = await prisma.$executeRaw`
    UPDATE researcher_metrics_sync_jobs
    SET
      status = 'CANCELLED',
      finished_at = NOW(),
      last_error = ${`cancelled_identity_epoch_${args.obsoleteBeforeEpoch}`},
      lock_owner_token = NULL,
      lock_expires_at = NULL,
      updated_at = NOW()
    WHERE user_id = ${args.userId}
      AND status IN ('PENDING', 'RUNNING')
  `;
  return Number(result);
}

/**
 * Fence check suitable for use inside an open transaction (TOCTOU-safe when
 * combined with FOR UPDATE on the job row).
 */
export async function assertJobFenceInTx(
  tx: Prisma.TransactionClient,
  args: {
    jobId: string;
    lockOwnerToken: string;
    expectedIdentityEpoch: number;
    userId: string;
  }
): Promise<boolean> {
  const rows = await tx.$queryRaw<Array<{ ok: boolean }>>`
    SELECT (
      j.status = 'RUNNING'
      AND j.lock_owner_token = ${args.lockOwnerToken}
      AND j.lock_expires_at IS NOT NULL
      AND j.lock_expires_at > NOW()
      AND COALESCE(p.identity_epoch, 1) = ${args.expectedIdentityEpoch}
    ) AS ok
    FROM researcher_metrics_sync_jobs j
    LEFT JOIN researcher_bibliometric_profiles p ON p.user_id = j.user_id
    WHERE j.id = ${args.jobId}
      AND j.user_id = ${args.userId}
    FOR UPDATE OF j
  `;
  return Boolean(rows[0]?.ok);
}

export async function assertJobFence(args: {
  jobId: string;
  lockOwnerToken: string;
  expectedIdentityEpoch: number;
  userId: string;
}): Promise<boolean> {
  return prisma.$transaction(async (tx) =>
    assertJobFenceInTx(tx, args)
  );
}

export function parseCheckpoint(payload: unknown): SyncCheckpoint | null {
  if (!payload || typeof payload !== "object") return null;
  const p = payload as Record<string, unknown>;
  if (!Array.isArray(p.completedSources)) return null;
  const sourcePages =
    p.sourcePages && typeof p.sourcePages === "object"
      ? (p.sourcePages as Record<string, SourcePageCheckpoint>)
      : undefined;
  return {
    completedSources: p.completedSources.map(String),
    finalizeDone: Boolean(p.finalizeDone),
    identityEpoch: Number(p.identityEpoch) || 1,
    resume: Boolean(p.resume),
    parkedAt: typeof p.parkedAt === "string" ? p.parkedAt : undefined,
    parkReason: typeof p.parkReason === "string" ? p.parkReason : undefined,
    parkCount: Number.isFinite(Number(p.parkCount)) ? Number(p.parkCount) : 0,
    sourcePages,
    doiEnrichmentDone: Boolean(p.doiEnrichmentDone),
    observability:
      p.observability && typeof p.observability === "object"
        ? (p.observability as Record<string, unknown>)
        : undefined,
  };
}
