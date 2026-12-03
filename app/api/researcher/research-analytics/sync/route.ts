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
import { reconcileBibliometricSyncStatus } from "@/lib/research/intelligence/sync/reconcileStatus";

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

  const lifecycle = await reconcileBibliometricSyncStatus(user.id);
  const identityEpoch =
    (
      await prisma.researcherBibliometricProfile.findUnique({
        where: { userId: user.id },
        select: { identityEpoch: true, lastSuccessAt: true },
      })
    )?.identityEpoch ?? 1;

  const [sourceStates, profile] = await Promise.all([
    prisma.researcherSourceSyncState.findMany({
      where: { userId: user.id, identityEpoch },
    }),
    prisma.researcherBibliometricProfile.findUnique({
      where: { userId: user.id },
      select: { lastSuccessAt: true },
    }),
  ]);

  return NextResponse.json({
    syncStatus: lifecycle.syncStatus,
    syncActive: lifecycle.syncActive,
    displayIsStale: lifecycle.displayIsStale,
    waitReason: lifecycle.waitReason,
    lastSuccessAt: profile?.lastSuccessAt?.toISOString() ?? null,
    activeJob: lifecycle.activeJob,
    lastJob: lifecycle.lastJob,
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
        reason: "enqueue_not_allowed",
      },
      { status: 409 }
    );
  }

  await ensureBibliometricProfile(user.id);

  const links = await prisma.researcherLinks.findUnique({
    where: { userId: user.id },
  });
  const identity = await applyIdentityBindingChange({
    userId: user.id,
    nextOrcid: extractOrcid(links?.orcid),
    nextScopusAuthorId: extractScopusAuthorId(links?.scopus),
  });

  // Identity change already queued an IDENTITY_CHANGED job (cooldown-exempt).
  if (identity.changed && identity.jobId) {
    return NextResponse.json({
      ok: true,
      jobId: identity.jobId,
      trigger: "IDENTITY_CHANGED",
      identityEpoch: identity.nextEpoch,
      note: "Identity changed — sync job queued for the new identity.",
    });
  }

  const enqueued = await enqueueUserSyncJob({
    userId: user.id,
    trigger: "MANUAL",
  });

  if (!enqueued.ok) {
    const status = enqueued.reason === "manual_cooldown" ? 429 : 409;
    return NextResponse.json(
      {
        ok: false,
        reason: enqueued.reason,
        jobId: enqueued.jobId,
        message:
          enqueued.reason === "manual_cooldown"
            ? "تم طلب تحديث يدوياً مؤخراً لنفس الهوية. انتظر انتهاء فترة التهدئة أو غيّر ORCID/Scopus لبدء مزامنة هوية جديدة."
            : enqueued.reason === "duplicate_active_job"
              ? "توجد مزامنة نشطة بالفعل لهذا الحساب."
              : "تعذر جدولة المزامنة.",
      },
      { status }
    );
  }

  await prisma.researcherBibliometricProfile
    .update({
      where: { userId: user.id },
      data: { syncStatus: "PENDING", updatedAt: new Date() },
    })
    .catch(() => undefined);

  return NextResponse.json({
    ok: true,
    jobId: enqueued.jobId,
    trigger: "MANUAL",
    note: "Job queued. Process via POST /api/internal/metrics-sync with internal secret.",
  });
}
