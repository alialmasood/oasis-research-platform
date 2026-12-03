import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/middleware";
import { prisma } from "@/lib/db";
import { createId } from "@/lib/research/intelligence/sync/id";
import { canUseIntelligenceDashboard } from "@/lib/research/intelligence/flags";

export const dynamic = "force-dynamic";

type DecisionBody = {
  decision?: "CONFIRMED" | "REJECTED" | "REVOKE";
  note?: string | null;
};

/**
 * Persist researcher confirm/reject/revoke for a discovered work.
 * Soft-reject / revoke only — never deletes the work row.
 */
export async function POST(
  req: Request,
  ctx: { params: Promise<{ workId: string }> }
) {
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

  const { workId } = await ctx.params;
  if (!workId?.trim()) {
    return NextResponse.json({ error: "workId required" }, { status: 400 });
  }

  let body: DecisionBody = {};
  try {
    body = (await req.json()) as DecisionBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const decision = body.decision;
  if (decision !== "CONFIRMED" && decision !== "REJECTED" && decision !== "REVOKE") {
    return NextResponse.json(
      { error: "decision must be CONFIRMED, REJECTED, or REVOKE" },
      { status: 400 }
    );
  }

  const work = await prisma.researcherExternalWork.findFirst({
    where: { id: workId, userId: user.id, quarantined: false },
    select: { id: true, userId: true },
  });
  if (!work) {
    return NextResponse.json({ error: "Work not found" }, { status: 404 });
  }

  const now = new Date();

  if (decision === "REVOKE") {
    const existing = await prisma.researcherWorkDecision.findUnique({
      where: { workId: work.id },
    });
    if (!existing || existing.revokedAt) {
      await prisma.researcherExternalWork.update({
        where: { id: work.id },
        data: { reviewStatus: "NEEDS_REVIEW", updatedAt: now },
      });
      return NextResponse.json({
        ok: true,
        workId: work.id,
        decision: null,
        reviewStatus: "NEEDS_REVIEW",
        decidedAt: null,
      });
    }
    await prisma.$transaction(async (tx) => {
      await tx.researcherWorkDecision.update({
        where: { workId: work.id },
        data: { revokedAt: now, updatedAt: now },
      });
      await tx.researcherExternalWork.update({
        where: { id: work.id },
        data: { reviewStatus: "NEEDS_REVIEW", updatedAt: now },
      });
    });
    return NextResponse.json({
      ok: true,
      workId: work.id,
      decision: null,
      reviewStatus: "NEEDS_REVIEW",
      decidedAt: null,
      note: "Decision revoked; work kept in database.",
    });
  }

  const reviewStatus =
    decision === "CONFIRMED" ? "CONFIRMED_BY_USER" : "REJECTED_BY_USER";

  const saved = await prisma.$transaction(async (tx) => {
    const row = await tx.researcherWorkDecision.upsert({
      where: { workId: work.id },
      create: {
        id: createId(),
        userId: user.id,
        workId: work.id,
        decision,
        decidedAt: now,
        note: body.note?.slice(0, 2000) ?? null,
        revokedAt: null,
        updatedAt: now,
      },
      update: {
        decision,
        decidedAt: now,
        note: body.note?.slice(0, 2000) ?? null,
        revokedAt: null,
        updatedAt: now,
      },
    });

    await tx.researcherExternalWork.update({
      where: { id: work.id },
      data: { reviewStatus, updatedAt: now },
    });

    return row;
  });

  return NextResponse.json({
    ok: true,
    workId: work.id,
    decision: saved.decision,
    reviewStatus,
    decidedAt: saved.decidedAt.toISOString(),
    note: "Rejected works remain stored; not deleted.",
  });
}
