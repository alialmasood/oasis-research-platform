import { prisma } from "@/lib/db";
import {
  buildDedupeKey,
  createNotification,
  isNotificationError,
} from "@/lib/notifications";

function errorCode(error: unknown): string {
  if (isNotificationError(error)) return error.code;
  if (error instanceof Error) return error.name;
  return "UNKNOWN";
}

function displayName(user: {
  fullNameAr: string | null;
  fullNameEn: string | null;
} | null | undefined): string {
  const ar = user?.fullNameAr?.trim();
  if (ar) return ar;
  const en = user?.fullNameEn?.trim();
  if (en) return en;
  return "باحث";
}

/**
 * إشعار مالك المشروع وقادة المشاركة عند استلام طلب انضمام جديد.
 * فشل الإشعار لا يُلغي نجاح إنشاء الطلب.
 */
export async function notifyJoinRequestCreated(args: {
  joinRequestId: string;
  projectId: string;
  projectTitle: string;
  ownerId: string;
  requesterId: string;
  requesterName?: string | null;
  cycleKey: string;
}): Promise<{ created: number }> {
  const {
    joinRequestId,
    projectId,
    projectTitle,
    ownerId,
    requesterId,
    cycleKey,
  } = args;

  const leaders = await prisma.projectMember.findMany({
    where: {
      projectId,
      isActive: true,
      role: { in: ["OWNER", "CO_LEAD"] },
      researcherId: { not: requesterId },
    },
    select: { researcherId: true },
  });

  const recipientIds = new Set<string>(leaders.map((m) => m.researcherId));
  if (ownerId !== requesterId) recipientIds.add(ownerId);

  if (recipientIds.size === 0) return { created: 0 };

  const requesterName =
    args.requesterName?.trim() ||
    displayName(
      await prisma.user.findUnique({
        where: { id: requesterId },
        select: { fullNameAr: true, fullNameEn: true },
      })
    );

  let created = 0;
  for (const recipientId of recipientIds) {
    try {
      const result = await createNotification({
        userId: recipientId,
        actorId: requesterId,
        type: "COLLABORATION_JOIN_REQUESTED",
        title: "طلب انضمام لمشروعك",
        body: `${requesterName} طلب الانضمام إلى مشروع: ${projectTitle}`,
        link: "/researcher/collaboration",
        source: "COLLABORATION",
        dedupeKey: buildDedupeKey(
          "COLLABORATION_JOIN_REQUESTED",
          `${joinRequestId}:${cycleKey}`,
          recipientId
        ),
        metadata: {
          joinRequestId,
          projectId,
        },
      });
      if (result.created) created += 1;
    } catch (error) {
      console.error("[collaboration] join-request notify failed", {
        code: errorCode(error),
      });
    }
  }

  return { created };
}
