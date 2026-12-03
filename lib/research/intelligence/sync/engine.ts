import { prisma } from "@/lib/db";
import {
  extractOrcid,
  extractScopusAuthorId,
} from "@/lib/research/externalProfileMetrics";
import {
  fetchOneSourceAdapter,
  type SourceAdapterResult,
} from "../adapters";
import type { BibliometricSource } from "../types";
import { shouldUpdateDisplayedExtractedCount } from "../flags";
import { createId } from "./id";
import {
  acquireNextSyncJob,
  completeJobSuccess,
  failOrRetryJob,
  MAX_SYNC_PARK_COUNT,
  parseCheckpoint,
  parkJobForResume,
  recoverExpiredRunningJobs,
  renewJobLock,
  saveCheckpoint,
  type SyncCheckpoint,
} from "./jobs";
import { getSyncRuntimeConfig } from "./config";
import {
  enrichWorksByDoi,
  finalizeResearcherSync,
  persistSourceResult,
} from "./persist";
import {
  createSyncObservability,
  finalizeObservabilityTimings,
  recordSourceDuration,
  sanitizeObservability,
} from "./observability";

export type WorkerTickResult = {
  recovered: number;
  processed: number;
  succeeded: number;
  failed: number;
  fenced: number;
  parked: number;
  details: Array<Record<string, unknown>>;
};

const SOURCE_ORDER = [
  "ORCID",
  "OPENALEX",
  "SEMANTIC_SCHOLAR",
  "SCOPUS",
  "WEB_OF_SCIENCE",
  "GOOGLE_SCHOLAR",
] as const;

type SourceName = (typeof SOURCE_ORDER)[number];

export async function ensureBibliometricProfile(userId: string) {
  return prisma.researcherBibliometricProfile.upsert({
    where: { userId },
    create: {
      id: createId(),
      userId,
      institutionalEvaluationSource: "SCOPUS",
      syncStatus: "IDLE",
      updatedAt: new Date(),
    },
    update: {},
  });
}

export async function runMetricsSyncWorkerTick(): Promise<WorkerTickResult> {
  const cfg = getSyncRuntimeConfig();
  const started = Date.now();
  const recovered = await recoverExpiredRunningJobs();
  let processed = 0;
  let succeeded = 0;
  let failed = 0;
  let fenced = 0;
  let parked = 0;
  const details: Array<Record<string, unknown>> = [];

  while (
    processed < cfg.workerMaxJobsPerTick &&
    Date.now() - started < cfg.workerMaxMs
  ) {
    const job = await acquireNextSyncJob();
    if (!job) break;
    processed += 1;

    try {
      const profile = await ensureBibliometricProfile(job.userId);
      const links = await prisma.researcherLinks.findUnique({
        where: { userId: job.userId },
      });

      await prisma.researcherBibliometricProfile.update({
        where: { userId: job.userId },
        data: {
          syncStatus: "RUNNING",
          lastAttemptAt: new Date(),
          lockOwnerToken: job.lockOwnerToken,
          lockExpiresAt: new Date(Date.now() + cfg.lockTtlMs),
          updatedAt: new Date(),
        },
      });

      const existing = parseCheckpoint(job.payload);
      const obs = createSyncObservability(job.id);
      const checkpoint: SyncCheckpoint = {
        completedSources: [...(existing?.completedSources ?? [])],
        finalizeDone: existing?.finalizeDone ?? false,
        identityEpoch: profile.identityEpoch,
        parkCount: existing?.parkCount ?? 0,
        sourcePages: { ...(existing?.sourcePages ?? {}) },
        doiEnrichmentDone: existing?.doiEnrichmentDone ?? false,
      };

      // Identity changed since park → drop progress under old epoch
      if (existing && existing.identityEpoch !== profile.identityEpoch) {
        checkpoint.completedSources = [];
        checkpoint.finalizeDone = false;
        checkpoint.parkCount = 0;
        checkpoint.sourcePages = {};
        checkpoint.doiEnrichmentDone = false;
      }

      if ((checkpoint.parkCount ?? 0) >= MAX_SYNC_PARK_COUNT) {
        const outcome = await failOrRetryJob({
          jobId: job.id,
          lockOwnerToken: job.lockOwnerToken,
          attemptCount: job.maxAttempts,
          maxAttempts: job.maxAttempts,
          error: `park_limit_exceeded_${MAX_SYNC_PARK_COUNT}`,
        });
        if (outcome === "FAILED") failed += 1;
        else if (outcome === "FENCED") fenced += 1;
        details.push({ jobId: job.id, status: "PARK_LIMIT", outcome });
        continue;
      }

      const remaining = SOURCE_ORDER.filter(
        (s) => !checkpoint.completedSources.includes(s)
      );

      const userNames = await prisma.user.findUnique({
        where: { id: job.userId },
        select: { fullNameEn: true, fullNameAr: true },
      });

      const adapterInput = {
        orcid: extractOrcid(links?.orcid),
        scopusAuthorId: extractScopusAuthorId(links?.scopus),
        researcherDisplayNames: [
          userNames?.fullNameEn,
          userNames?.fullNameAr,
        ].filter(Boolean) as string[],
        pageCursor: checkpoint.sourcePages?.OPENALEX?.cursor,
        pageOffset: checkpoint.sourcePages?.OPENALEX?.offset,
      };

      const budgetRemaining = () => cfg.workerMaxMs - (Date.now() - started);
      /** Reserve headroom so we park before starting network we cannot finish. */
      const MIN_BUDGET_BEFORE_NETWORK_MS = 5_000;

      let stoppedEarly = false;
      for (const sourceName of remaining) {
        // Check budget BEFORE starting network — not only after it finishes
        if (budgetRemaining() < MIN_BUDGET_BEFORE_NETWORK_MS) {
          checkpoint.parkCount = (checkpoint.parkCount ?? 0) + 1;
          obs.parkCount = checkpoint.parkCount;
          const parkedOk = await parkJobForResume({
            jobId: job.id,
            lockOwnerToken: job.lockOwnerToken,
            checkpoint: {
              ...checkpoint,
              parkReason: "worker_time_budget_before_network",
              observability: sanitizeObservability(obs) as unknown as Record<
                string,
                unknown
              >,
            },
          });
          if (parkedOk) parked += 1;
          else fenced += 1;
          details.push({
            jobId: job.id,
            status: parkedOk ? "PARKED_BEFORE_NETWORK" : "FENCED_ON_PARK",
            nextSource: sourceName,
            budgetRemainingMs: budgetRemaining(),
            parkCount: checkpoint.parkCount,
          });
          stoppedEarly = true;
          break;
        }

        const srcStarted = Date.now();
        const result: SourceAdapterResult = await fetchOneSourceAdapter(
          sourceName as BibliometricSource,
          adapterInput
        );

        const renewed = await renewJobLock({
          jobId: job.id,
          lockOwnerToken: job.lockOwnerToken,
        });
        if (!renewed) {
          fenced += 1;
          details.push({ jobId: job.id, status: "FENCED_AFTER_FETCH", source: sourceName });
          stoppedEarly = true;
          break;
        }

        const persist = await persistSourceResult({
          userId: job.userId,
          identityEpoch: profile.identityEpoch,
          jobId: job.id,
          lockOwnerToken: job.lockOwnerToken,
          result,
        });
        recordSourceDuration(obs, result.source, Date.now() - srcStarted);
        if (!persist.ok) {
          fenced += 1;
          details.push({
            jobId: job.id,
            status: "FENCED_ON_PERSIST",
            source: result.source,
          });
          stoppedEarly = true;
          break;
        }

        // Durable reschedule on rate limit — never sleep long Retry-After inside the tick
        if (result.availability === "RATE_LIMITED") {
          const retryMs = result.retryAfter
            ? Math.max(0, Date.parse(result.retryAfter) - Date.now())
            : 60_000;
          checkpoint.parkCount = (checkpoint.parkCount ?? 0) + 1;
          obs.parkCount = checkpoint.parkCount;
          obs.rateLimitEvents += 1;
          obs.notes.push(
            `rate_limited_${result.source}_reschedule_${Math.round(retryMs)}ms`
          );
          const parkedOk = await parkJobForResume({
            jobId: job.id,
            lockOwnerToken: job.lockOwnerToken,
            // Honor actual Retry-After even when > 15 minutes; do not clip
            runAfterMs: Math.max(retryMs, 0),
            checkpoint: {
              ...checkpoint,
              parkReason: "rate_limited_retry_after",
              observability: sanitizeObservability(obs) as unknown as Record<
                string,
                unknown
              >,
            },
          });
          if (parkedOk) parked += 1;
          else fenced += 1;
          details.push({
            jobId: job.id,
            status: parkedOk ? "PARKED_RATE_LIMIT" : "FENCED_ON_PARK",
            source: result.source,
            runAfterMs: retryMs,
          });
          stoppedEarly = true;
          break;
        }

        // Source-level pagination checkpoint (incomplete pages stay incomplete)
        if (result.pageCursor || result.pageOffset != null) {
          checkpoint.sourcePages = checkpoint.sourcePages ?? {};
          checkpoint.sourcePages[result.source] = {
            cursor: result.pageCursor ?? null,
            offset: result.pageOffset ?? null,
            pagesFetched: result.pageOffset ?? 0,
            completed: Boolean(result.sourcePagesComplete),
            retrievedCount: result.retrievedWorksCount ?? result.works.length,
          };
          if (!result.sourcePagesComplete) {
            checkpoint.parkCount = (checkpoint.parkCount ?? 0) + 1;
            obs.parkCount = checkpoint.parkCount;
            obs.checkpointCount += 1;
            const parkedOk = await parkJobForResume({
              jobId: job.id,
              lockOwnerToken: job.lockOwnerToken,
              checkpoint: {
                ...checkpoint,
                parkReason: "source_pagination",
              },
            });
            if (parkedOk) parked += 1;
            else fenced += 1;
            details.push({
              jobId: job.id,
              status: parkedOk ? "PARKED_SOURCE_PAGE" : "FENCED_ON_PARK",
              source: result.source,
              pageCursor: result.pageCursor,
              note: "checkpoint_saved_pages_not_marked_complete",
            });
            stoppedEarly = true;
            break;
          }
        }

        checkpoint.completedSources = Array.from(
          new Set([...checkpoint.completedSources, result.source])
        );
        obs.checkpointCount += 1;
        await saveCheckpoint({
          jobId: job.id,
          lockOwnerToken: job.lockOwnerToken,
          checkpoint,
        });
      }

      if (stoppedEarly) continue;

      const allSourcesDone = SOURCE_ORDER.every((s) =>
        checkpoint.completedSources.includes(s)
      );

      if (!allSourcesDone) {
        checkpoint.parkCount = (checkpoint.parkCount ?? 0) + 1;
        const parkedOk = await parkJobForResume({
          jobId: job.id,
          lockOwnerToken: job.lockOwnerToken,
          checkpoint: {
            ...checkpoint,
            parkReason: "sources_incomplete",
          },
        });
        if (parkedOk) parked += 1;
        else fenced += 1;
        details.push({
          jobId: job.id,
          status: parkedOk ? "PARKED_INCOMPLETE" : "FENCED_ON_PARK",
          completedSources: checkpoint.completedSources,
          parkCount: checkpoint.parkCount,
        });
        continue;
      }

      if (!checkpoint.doiEnrichmentDone) {
        if (budgetRemaining() < MIN_BUDGET_BEFORE_NETWORK_MS) {
          checkpoint.parkCount = (checkpoint.parkCount ?? 0) + 1;
          obs.parkCount = checkpoint.parkCount;
          const parkedOk = await parkJobForResume({
            jobId: job.id,
            lockOwnerToken: job.lockOwnerToken,
            checkpoint: {
              ...checkpoint,
              parkReason: "worker_time_budget_before_doi_enrichment",
            },
          });
          if (parkedOk) parked += 1;
          else fenced += 1;
          details.push({
            jobId: job.id,
            status: parkedOk ? "PARKED_BEFORE_DOI" : "FENCED_ON_PARK",
            budgetRemainingMs: budgetRemaining(),
          });
          continue;
        }
        const enrich = await enrichWorksByDoi({
          userId: job.userId,
          identityEpoch: profile.identityEpoch,
          jobId: job.id,
          lockOwnerToken: job.lockOwnerToken,
          obs,
        });
        checkpoint.doiEnrichmentDone = enrich.ok;
        obs.checkpointCount += 1;
        if (!enrich.ok) {
          checkpoint.parkCount = (checkpoint.parkCount ?? 0) + 1;
          obs.parkCount = checkpoint.parkCount;
          const retryMs = enrich.rateLimited ? 60_000 : 5_000;
          const parkedOk = await parkJobForResume({
            jobId: job.id,
            lockOwnerToken: job.lockOwnerToken,
            runAfterMs: retryMs,
            checkpoint: {
              ...checkpoint,
              parkReason: enrich.rateLimited
                ? "doi_enrichment_rate_limited"
                : "doi_enrichment_incomplete",
              observability: sanitizeObservability(obs) as unknown as Record<
                string,
                unknown
              >,
            },
          });
          if (parkedOk) parked += 1;
          else fenced += 1;
          details.push({
            jobId: job.id,
            status: parkedOk ? "PARKED_DOI_INCOMPLETE" : "FENCED_ON_PARK",
            enriched: enrich.enriched,
            rateLimited: enrich.rateLimited ?? false,
            runAfterMs: retryMs,
          });
          continue;
        }
        await saveCheckpoint({
          jobId: job.id,
          lockOwnerToken: job.lockOwnerToken,
          checkpoint: {
            ...checkpoint,
            observability: sanitizeObservability(obs) as unknown as Record<
              string,
              unknown
            >,
          },
        });
        details.push({
          jobId: job.id,
          status: "DOI_ENRICHMENT",
          enriched: enrich.enriched,
          dois: enrich.dois,
        });
      }

      if (!checkpoint.finalizeDone) {
        const finalized = await finalizeResearcherSync({
          userId: job.userId,
          identityEpoch: profile.identityEpoch,
          jobId: job.id,
          lockOwnerToken: job.lockOwnerToken,
          updateDisplayedExtractedCount: shouldUpdateDisplayedExtractedCount(),
        });
        if (!finalized) {
          fenced += 1;
          details.push({ jobId: job.id, status: "FENCED_ON_FINALIZE" });
          continue;
        }
        checkpoint.finalizeDone = true;
        await saveCheckpoint({
          jobId: job.id,
          lockOwnerToken: job.lockOwnerToken,
          checkpoint,
        });
      }

      const tickMs = Date.now() - started;
      const totalElapsedMs = job.startedAt
        ? Date.now() - new Date(job.startedAt).getTime()
        : tickMs;
      finalizeObservabilityTimings(obs, {
        workerExecutionMs: tickMs,
        totalElapsedMs,
      });
      obs.parkCount = checkpoint.parkCount ?? 0;
      const ok = await completeJobSuccess({
        jobId: job.id,
        lockOwnerToken: job.lockOwnerToken,
        result: {
          sources: checkpoint.completedSources,
          finalizeDone: true,
          doiEnrichmentDone: checkpoint.doiEnrichmentDone,
          observability: sanitizeObservability(obs),
        },
      });
      if (!ok) {
        fenced += 1;
        details.push({ jobId: job.id, status: "FENCED_ON_COMPLETE" });
      } else {
        succeeded += 1;
        details.push({ jobId: job.id, status: "SUCCEEDED" });
        await prisma.researcherBibliometricProfile
          .update({
            where: { userId: job.userId },
            data: {
              syncStatus: "SUCCEEDED",
              lockOwnerToken: null,
              lockExpiresAt: null,
              updatedAt: new Date(),
            },
          })
          .catch(() => undefined);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "sync_failed";
      const outcome = await failOrRetryJob({
        jobId: job.id,
        lockOwnerToken: job.lockOwnerToken,
        attemptCount: job.attemptCount,
        maxAttempts: job.maxAttempts,
        error: message.slice(0, 2000),
      });
      if (outcome === "FENCED") fenced += 1;
      else if (outcome === "FAILED") failed += 1;
      details.push({ jobId: job.id, status: outcome, error: message });

      await prisma.researcherBibliometricProfile
        .update({
          where: { userId: job.userId },
          data: {
            syncStatus: outcome === "FAILED" ? "FAILED" : "PENDING",
            lastError: message.slice(0, 2000),
            lockOwnerToken: null,
            lockExpiresAt: null,
            updatedAt: new Date(),
          },
        })
        .catch(() => undefined);
    }
  }

  return { recovered, processed, succeeded, failed, fenced, parked, details };
}
