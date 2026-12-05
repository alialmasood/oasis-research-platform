import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/middleware";
import { prisma } from "@/lib/db";
import { notifyJoinRequestCreated } from "@/lib/collaboration/joinRequestNotifications";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: projectId } = await params;
  let body: { message?: string } = {};
  try {
    body = await request.json().catch(() => ({}));
  } catch {
    body = {};
  }

  const project = await prisma.collaborationProject.findUnique({
    where: { id: projectId },
    include: { members: true, _count: { select: { members: true } } },
  });
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });

  const alreadyMember = project.members.some((m) => m.researcherId === user.id && m.isActive);
  if (alreadyMember) return NextResponse.json({ error: "أنت عضو بالفعل في المشروع" }, { status: 400 });

  const existingRequest = await prisma.joinRequest.findUnique({
    where: { projectId_requesterId: { projectId, requesterId: user.id } },
  });
  if (existingRequest) {
    if (existingRequest.status === "PENDING") return NextResponse.json({ error: "لديك طلب قيد المراجعة" }, { status: 400 });
    if (existingRequest.status === "APPROVED") return NextResponse.json({ error: "تم قبول طلبك مسبقاً" }, { status: 400 });
  }

  if (project._count.members >= project.capacity) return NextResponse.json({ error: "المشروع ممتلئ" }, { status: 400 });

  const message = typeof body.message === "string" ? body.message.trim() || null : null;
  const req = await prisma.joinRequest.upsert({
    where: { projectId_requesterId: { projectId, requesterId: user.id } },
    create: { projectId, requesterId: user.id, message, status: "PENDING" },
    update: { message, status: "PENDING", decidedAt: null, decidedBy: null },
    include: { requester: { select: { id: true, fullNameAr: true, fullNameEn: true } } },
  });

  // سياسة الفشل: الطلب محفوظ — فشل إشعار المالك لا يُرجع خطأ للمستخدم
  void notifyJoinRequestCreated({
    joinRequestId: req.id,
    projectId,
    projectTitle: project.title,
    ownerId: project.ownerId,
    requesterId: user.id,
    requesterName: req.requester?.fullNameAr ?? req.requester?.fullNameEn ?? null,
    cycleKey: String(req.updatedAt.getTime()),
  }).catch((error) => {
    console.error("[collaboration] join-request notify threw", {
      code: error instanceof Error ? error.name : "UNKNOWN",
    });
  });

  return NextResponse.json(req);
}
