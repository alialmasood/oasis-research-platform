import { prisma } from "@/lib/db";

export type EffectiveSyncStatus =
  | "IDLE"
  | "PENDING"
  | "RUNNING"
  | "SUCCEEDED"
  | "FAILED";

export type SyncLifecycleView = {
  syncStatus: EffectiveSyncStatus;
  /** True when UI should poll (active job exists). */
  syncActive: boolean;
  displayIsStale: boolean;
  waitReason: string | null;
  activeJob: {
    id: string;
    status: "PENDING" | "RUNNING";
    createdAt: string;
    startedAt: string | null;
    attemptCount: number;
    runAfter: string | null;
  } | null;
  lastJob: {
    id: string;
    status: string;
    trigger: string;
    finishedAt: string | null;
    lastError: string | null;
  } | null;
};

/**
 * Clear stuck PENDING/RUNNING profile flags when no matching active job exists.
 * Does not enqueue work — only aligns status with the job queue.
 */
export async function reconcileBibliometricSyncStatus(
  userId: string
): Promise<SyncLifecycleView> {
  const [profile, activeJob, lastJob] = await Promise.all([
    prisma.researcherBibliometricProfile.findUnique({ where: { userId } }),
    prisma.researcherMetricsSyncJob.findFirst({
      where: { userId, status: { in: ["PENDING", "RUNNING"] } },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        status: true,
        createdAt: true,
        startedAt: true,
        attemptCount: true,
        runAfter: true,
      },
    }),
    prisma.researcherMetricsSyncJob.findFirst({
      where: { userId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        status: true,
        trigger: true,
        finishedAt: true,
        lastError: true,
      },
    }),
  ]);

  let syncStatus = (profile?.syncStatus ?? "IDLE") as EffectiveSyncStatus;
  const displayIsStale = Boolean(profile?.displayIsStale);

  if (activeJob) {
    const next =
      activeJob.status === "RUNNING" ? ("RUNNING" as const) : ("PENDING" as const);
    if (syncStatus !== next) {
      await prisma.researcherBibliometricProfile
        .update({
          where: { userId },
          data: { syncStatus: next, updatedAt: new Date() },
        })
        .catch(() => undefined);
      syncStatus = next;
    }
  } else if (syncStatus === "PENDING" || syncStatus === "RUNNING") {
    // Stuck lifecycle: status claims work, queue looked empty.
    // Re-check inside a transaction so a concurrent enqueue is not cleared.
    const resolved = await prisma
      .$transaction(async (tx) => {
        const raced = await tx.researcherMetricsSyncJob.findFirst({
          where: { userId, status: { in: ["PENDING", "RUNNING"] } },
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            status: true,
            createdAt: true,
            startedAt: true,
            attemptCount: true,
            runAfter: true,
          },
        });
        if (raced) {
          const next =
            raced.status === "RUNNING" ? ("RUNNING" as const) : ("PENDING" as const);
          if (syncStatus !== next) {
            await tx.researcherBibliometricProfile.update({
              where: { userId },
              data: { syncStatus: next, updatedAt: new Date() },
            });
          }
          return { kind: "active" as const, job: raced, syncStatus: next };
        }

        const next: EffectiveSyncStatus = displayIsStale
          ? "IDLE"
          : lastJob?.status === "FAILED"
            ? "FAILED"
            : lastJob?.status === "SUCCEEDED"
              ? "SUCCEEDED"
              : "IDLE";
        await tx.researcherBibliometricProfile.updateMany({
          where: {
            userId,
            syncStatus: { in: ["PENDING", "RUNNING"] },
          },
          data: {
            syncStatus: next,
            lockOwnerToken: null,
            lockExpiresAt: null,
            updatedAt: new Date(),
          },
        });
        return { kind: "cleared" as const, syncStatus: next };
      })
      .catch(() => null);

    if (resolved?.kind === "active") {
      syncStatus = resolved.syncStatus;
      return {
        syncStatus,
        syncActive: true,
        displayIsStale,
        waitReason:
          resolved.job.status === "RUNNING"
            ? "المزامنة جارية"
            : resolved.job.runAfter && resolved.job.runAfter.getTime() > Date.now()
              ? `مؤجلة حتى ${resolved.job.runAfter.toISOString()}`
              : "في قائمة الانتظار — بانتظار عامل المزامنة",
        activeJob: {
          id: resolved.job.id,
          status: resolved.job.status as "PENDING" | "RUNNING",
          createdAt: resolved.job.createdAt.toISOString(),
          startedAt: resolved.job.startedAt?.toISOString() ?? null,
          attemptCount: resolved.job.attemptCount,
          runAfter: resolved.job.runAfter?.toISOString() ?? null,
        },
        lastJob: lastJob
          ? {
              id: lastJob.id,
              status: lastJob.status,
              trigger: lastJob.trigger,
              finishedAt: lastJob.finishedAt?.toISOString() ?? null,
              lastError: lastJob.lastError,
            }
          : null,
      };
    }
    if (resolved?.kind === "cleared") {
      syncStatus = resolved.syncStatus;
    }
  }

  let waitReason: string | null = null;
  if (activeJob?.status === "PENDING") {
    const runAfter = activeJob.runAfter;
    if (runAfter && runAfter.getTime() > Date.now()) {
      waitReason = `مؤجلة حتى ${runAfter.toISOString()}`;
    } else {
      waitReason = "في قائمة الانتظار — بانتظار عامل المزامنة";
    }
  } else if (activeJob?.status === "RUNNING") {
    waitReason = "المزامنة جارية";
  } else if (displayIsStale) {
    waitReason = "الهوية أو البيانات تحتاج مزامنة جديدة";
  } else if (syncStatus === "FAILED" && lastJob?.lastError) {
    waitReason = lastJob.lastError.slice(0, 180);
  }

  return {
    syncStatus,
    syncActive: Boolean(activeJob),
    displayIsStale,
    waitReason,
    activeJob: activeJob
      ? {
          id: activeJob.id,
          status: activeJob.status as "PENDING" | "RUNNING",
          createdAt: activeJob.createdAt.toISOString(),
          startedAt: activeJob.startedAt?.toISOString() ?? null,
          attemptCount: activeJob.attemptCount,
          runAfter: activeJob.runAfter?.toISOString() ?? null,
        }
      : null,
    lastJob: lastJob
      ? {
          id: lastJob.id,
          status: lastJob.status,
          trigger: lastJob.trigger,
          finishedAt: lastJob.finishedAt?.toISOString() ?? null,
          lastError: lastJob.lastError,
        }
      : null,
  };
}
