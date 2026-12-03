/**
 * Admin read-only Research Intelligence sync status (stored data only).
 * Does not replace institutional H-Index / Form 21 / scoring policy.
 */
import { prisma } from "@/lib/db";

export type AdminResearchSyncRow = {
  userId: string;
  name: string;
  email: string;
  entity: string | null;
  syncStatus: string;
  lastSuccessAt: string | null;
  discovered: number;
  confirmed: number;
  needsReview: number;
  citationCoveragePercent: number | null;
  sources: Array<{
    source: string;
    availability: string;
    lastSuccessfulSyncAt: string | null;
    completeness: string | null;
  }>;
  pendingJobs: number;
  failedJobs: number;
};

export async function getAdminResearchSyncStatusPageData(): Promise<{
  rows: AdminResearchSyncRow[];
  totals: {
    profiles: number;
    pendingJobs: number;
    failedJobs: number;
    runningJobs: number;
  };
}> {
  const [profiles, jobs] = await Promise.all([
    prisma.researcherBibliometricProfile.findMany({
      select: {
        userId: true,
        syncStatus: true,
        lastSuccessAt: true,
        extractedWorksCount: true,
        acceptedWorksCount: true,
        needsReviewCount: true,
        citationCoveragePercent: true,
        user: {
          select: {
            fullNameAr: true,
            fullNameEn: true,
            email: true,
            entity: true,
          },
        },
      },
      orderBy: { updatedAt: "desc" },
      take: 500,
    }),
    prisma.researcherMetricsSyncJob.groupBy({
      by: ["userId", "status"],
      _count: { _all: true },
      where: {
        status: { in: ["PENDING", "RUNNING", "FAILED"] },
      },
    }),
  ]);

  const jobMap = new Map<string, { pending: number; failed: number; running: number }>();
  let pendingJobs = 0;
  let failedJobs = 0;
  let runningJobs = 0;
  for (const j of jobs) {
    const entry = jobMap.get(j.userId) ?? { pending: 0, failed: 0, running: 0 };
    const n = j._count._all;
    if (j.status === "PENDING") {
      entry.pending += n;
      pendingJobs += n;
    } else if (j.status === "FAILED") {
      entry.failed += n;
      failedJobs += n;
    } else if (j.status === "RUNNING") {
      entry.running += n;
      runningJobs += n;
    }
    jobMap.set(j.userId, entry);
  }

  const userIds = profiles.map((p) => p.userId);
  const sourceStates =
    userIds.length === 0
      ? []
      : await prisma.researcherSourceSyncState.findMany({
          where: { userId: { in: userIds } },
          select: {
            userId: true,
            source: true,
            availability: true,
            lastSuccessfulSyncAt: true,
            completeness: true,
          },
        });

  const sourcesByUser = new Map<string, AdminResearchSyncRow["sources"]>();
  for (const s of sourceStates) {
    const list = sourcesByUser.get(s.userId) ?? [];
    list.push({
      source: s.source,
      availability: s.availability,
      lastSuccessfulSyncAt: s.lastSuccessfulSyncAt?.toISOString() ?? null,
      completeness: s.completeness,
    });
    sourcesByUser.set(s.userId, list);
  }

  const rows: AdminResearchSyncRow[] = profiles.map((p) => {
    const jobsForUser = jobMap.get(p.userId) ?? { pending: 0, failed: 0, running: 0 };
    return {
      userId: p.userId,
      name:
        p.user.fullNameAr?.trim() ||
        p.user.fullNameEn?.trim() ||
        p.user.email,
      email: p.user.email,
      entity: p.user.entity,
      syncStatus: p.syncStatus,
      lastSuccessAt: p.lastSuccessAt?.toISOString() ?? null,
      discovered: p.extractedWorksCount,
      confirmed: p.acceptedWorksCount,
      needsReview: p.needsReviewCount,
      citationCoveragePercent: p.citationCoveragePercent,
      sources: sourcesByUser.get(p.userId) ?? [],
      pendingJobs: jobsForUser.pending + jobsForUser.running,
      failedJobs: jobsForUser.failed,
    };
  });

  return {
    rows,
    totals: {
      profiles: rows.length,
      pendingJobs,
      failedJobs,
      runningJobs,
    },
  };
}
