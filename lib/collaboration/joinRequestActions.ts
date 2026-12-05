import { Prisma, type JoinRequestStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getProjectMemberRole } from "@/lib/collaboration/projectsRepo";
import {
  buildDedupeKey,
  createNotification,
  isNotificationError,
} from "@/lib/notifications";

export type JoinRequestDecisionStatus = "APPROVED" | "REJECTED" | "CANCELED";

export type DecideJoinRequestResult =
  | {
      ok: true;
      status: 200;
      data: {
        id: string;
        projectId: string;
        requesterId: string;
        status: JoinRequestStatus;
        decidedAt: Date | null;
        decidedBy: string | null;
        message: string | null;
        createdAt: Date;
        updatedAt: Date;
        requester: { id: string; fullNameAr: string | null; fullNameEn: string | null };
        project: { id: string; title: string };
      };
      notificationCreated?: boolean;
    }
  | {
      ok: false;
      status: 400 | 403 | 404;
      error: string;
    };

function errorCode(error: unknown): string {
  if (isNotificationError(error)) return error.code;
  if (error instanceof Prisma.PrismaClientKnownRequestError) return error.code;
  if (error instanceof Error) return error.name;
  return "UNKNOWN";
}

/**
 * مسار قرار طلب الانضمام المستخدم من PATCH /api/collaboration/requests/[id].
 * القبول يُحفظ أولاً؛ فشل العضوية/الإشعار لا يُلغي القرار ولا يُرجع خطأ قبول للمستخدم.
 */
export async function decideJoinRequest(args: {
  actorId: string;
  requestId: string;
  status: JoinRequestDecisionStatus;
}): Promise<DecideJoinRequestResult> {
  const { actorId, requestId, status } = args;

  const joinRequest = await prisma.joinRequest.findUnique({
    where: { id: requestId },
    include: {
      project: { select: { id: true, title: true, capacity: true } },
    },
  });
  if (!joinRequest) {
    return { ok: false, status: 404, error: "Request not found" };
  }

  if (joinRequest.status !== "PENDING") {
    return { ok: false, status: 400, error: "Request already decided" };
  }

  const isRequester = joinRequest.requesterId === actorId;
  const role = await getProjectMemberRole(joinRequest.projectId, actorId);
  const canDecide = role === "OWNER" || role === "CO_LEAD";

  if (status === "CANCELED") {
    if (!isRequester) {
      return { ok: false, status: 403, error: "Only the requester can cancel" };
    }
  } else if (!canDecide) {
    return { ok: false, status: 403, error: "Only owner or co-lead can accept/reject" };
  }

  const updated = await prisma.joinRequest.update({
    where: { id: requestId },
    data: {
      status,
      decidedAt: new Date(),
      decidedBy: actorId,
    },
    include: {
      requester: { select: { id: true, fullNameAr: true, fullNameEn: true } },
      project: { select: { id: true, title: true } },
    },
  });

  let notificationCreated = false;
  const decisionCycle = String(updated.decidedAt?.getTime() ?? Date.now());

  if (status === "APPROVED") {
    try {
      const activeCount = await prisma.projectMember.count({
        where: { projectId: joinRequest.projectId, isActive: true },
      });
      const existingMember = await prisma.projectMember.findUnique({
        where: {
          projectId_researcherId: {
            projectId: joinRequest.projectId,
            researcherId: joinRequest.requesterId,
          },
        },
        select: { id: true, isActive: true },
      });

      if (existingMember) {
        if (!existingMember.isActive) {
          const roomForReactivate =
            joinRequest.project.capacity > activeCount;
          if (roomForReactivate) {
            await prisma.projectMember.update({
              where: { id: existingMember.id },
              data: { isActive: true, role: "MEMBER" },
            });
          }
        }
      } else if (joinRequest.project.capacity > activeCount) {
        await prisma.projectMember.create({
          data: {
            projectId: joinRequest.projectId,
            researcherId: joinRequest.requesterId,
            role: "MEMBER",
          },
        });
      }
    } catch (error) {
      console.error("[collaboration] membership ensure failed after approval", {
        code: errorCode(error),
      });
    }

    // سياسة الفشل: قرار القبول محفوظ مسبقاً — فشل الإشعار لا يُرجع خطأ للمستخدم
    try {
      const result = await createNotification({
        userId: joinRequest.requesterId,
        actorId,
        type: "COLLABORATION_JOIN_APPROVED",
        title: "تم قبول طلب الانضمام",
        body: `تم قبول طلبك للانضمام إلى مشروع: ${updated.project.title}`,
        link: "/researcher/collaboration",
        source: "COLLABORATION",
        dedupeKey: buildDedupeKey(
          "COLLABORATION_JOIN_APPROVED",
          `${joinRequest.id}:${decisionCycle}`,
          joinRequest.requesterId
        ),
        metadata: {
          joinRequestId: joinRequest.id,
          projectId: joinRequest.projectId,
        },
      });
      notificationCreated = result.created;
    } catch (error) {
      console.error("[collaboration] notification create failed after approval", {
        code: errorCode(error),
      });
    }
  }

  if (status === "REJECTED") {
    try {
      const result = await createNotification({
        userId: joinRequest.requesterId,
        actorId,
        type: "COLLABORATION_JOIN_REJECTED",
        title: "تم رفض طلب الانضمام",
        body: `تم رفض طلبك للانضمام إلى مشروع: ${updated.project.title}`,
        link: "/researcher/collaboration",
        source: "COLLABORATION",
        dedupeKey: buildDedupeKey(
          "COLLABORATION_JOIN_REJECTED",
          `${joinRequest.id}:${decisionCycle}`,
          joinRequest.requesterId
        ),
        metadata: {
          joinRequestId: joinRequest.id,
          projectId: joinRequest.projectId,
        },
      });
      notificationCreated = result.created;
    } catch (error) {
      console.error("[collaboration] notification create failed after rejection", {
        code: errorCode(error),
      });
    }
  }

  return {
    ok: true,
    status: 200,
    data: updated,
    notificationCreated,
  };
}
