import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/middleware";
import {
  canEnqueueIntelligenceSync,
  canUseIntelligenceDashboard,
  getIntelligenceMode,
} from "@/lib/research/intelligence/flags";
import { enqueueUserSyncJob } from "@/lib/research/intelligence/sync/jobs";
import { ensureBibliometricProfile } from "@/lib/research/intelligence/sync/engine";
import { prisma } from "@/lib/db";
import {
  extractOrcid,
  extractScopusAuthorId,
} from "@/lib/research/externalProfileMetrics";
import { applyIdentityBindingChange } from "@/lib/research/intelligence/sync/identityChange";

export const dynamic = "force-dynamic";

/** Sync status for dashboard polling — reads DB only, never blocks on providers. */
export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!user.roles.includes("RESEARCHER")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!canUseIntelligenceDashboard(user.id)) {
    return NextResponse.json(
      { error: "Intelligence dashboard not enabled for this account" },
      { status: 403 }
    );
  }

  const [profile, sourceStates, activeJob] = await Promise.all([
    prisma.researcherBibliometricProfile.findUnique({ where: { userId: user.id } }),
    prisma.researcherSourceSyncState.findMany({ where: { userId: user.id } }),
    prisma.researcherMetricsSyncJob.findFirst({
      where: {
        userId: user.id,
        status: { in: ["PENDING", "RUNNING"] },
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        status: true,
        createdAt: true,
        startedAt: true,
        payload: true,
        attemptCount: true,
      },
    }),
  ]);

  return NextResponse.json({
    syncStatus: profile?.syncStatus ?? "IDLE",
    lastSuccessAt: profile?.lastSuccessAt?.toISOString() ?? null,
    activeJob: activeJob
      ? {
          id: activeJob.id,
          status: activeJob.status,
          createdAt: activeJob.createdAt.toISOString(),
          startedAt: activeJob.startedAt?.toISOString() ?? null,
          attemptCount: activeJob.attemptCount,
          payload: activeJob.payload,
        }
      : null,
    sources: sourceStates.map((s) => ({
      source: s.source,
      availability: s.availability,
      lastSuccessfulSyncAt: s.lastSuccessfulSyncAt?.toISOString() ?? null,
      lastErrorCode: s.lastErrorCode,
      sanitizedError: s.sanitizedError,
      completeness: s.completeness,
      retryAfter: s.retryAfter?.toISOString() ?? null,
    })),
  });
}

/**
 * Enqueue a sync job for the authenticated researcher.
 * Does NOT run a full sync inline (HTTP request is not the worker).
 */
export async function POST() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!user.roles.includes("RESEARCHER")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const mode = getIntelligenceMode();
  if (!canEnqueueIntelligenceSync(user.id)) {
    return NextResponse.json(
      {
        error: "Sync enqueue disabled for current mode/user",
        mode,
      },
      { status: 409 }
    );
  }

  await ensureBibliometricProfile(user.id);

  const links = await prisma.researcherLinks.findUnique({
    where: { userId: user.id },
  });
  await applyIdentityBindingChange({
    userId: user.id,
    nextOrcid: extractOrcid(links?.orcid),
    nextScopusAuthorId: extractScopusAuthorId(links?.scopus),
  });

  const enqueued = await enqueueUserSyncJob({
    userId: user.id,
    trigger: "MANUAL",
  });

  if (!enqueued.ok) {
    return NextResponse.json(
      { ok: false, reason: enqueued.reason, jobId: enqueued.jobId },
      { status: enqueued.reason === "manual_cooldown" ? 429 : 409 }
    );
  }

  return NextResponse.json({
    ok: true,
    jobId: enqueued.jobId,
    note: "Job queued. Process via POST /api/internal/metrics-sync with internal secret.",
  });
}
