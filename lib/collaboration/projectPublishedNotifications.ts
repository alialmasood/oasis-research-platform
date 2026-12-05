import type { CollaborationProjectStatus, CollaborationVisibility } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  buildDedupeKey,
  createNotification,
  isNotificationError,
} from "@/lib/notifications";

const PUBLISHABLE_STATUSES: CollaborationProjectStatus[] = ["OPEN", "IN_PROGRESS"];

function errorCode(error: unknown): string {
  if (isNotificationError(error)) return error.code;
  if (error instanceof Error) return error.name;
  return "UNKNOWN";
}

function ownerDisplayName(owner: {
  fullNameAr: string | null;
  fullNameEn: string | null;
} | null): string {
  const ar = owner?.fullNameAr?.trim();
  if (ar) return ar;
  const en = owner?.fullNameEn?.trim();
  if (en) return en;
  return "باحث";
}

/**
 * يعمّم إشعار نشر فرصة تعاون على الباحثين المؤهلين حسب الظهور.
 * لا يُستدعى للمسودات أو المشاريع الخاصة.
 * فشل الإشعار لا يؤثر على نجاح إنشاء/تحديث المشروع.
 */
export async function notifyCollaborationProjectPublished(args: {
  projectId: string;
  ownerId: string;
  title: string;
  status: CollaborationProjectStatus;
  visibility: CollaborationVisibility;
  departmentId: string | null;
  ownerName?: string | null;
}): Promise<{ attempted: number; created: number; skipped: number }> {
  const { projectId, ownerId, title, status, visibility, departmentId } = args;

  if (!PUBLISHABLE_STATUSES.includes(status)) {
    return { attempted: 0, created: 0, skipped: 0 };
  }
  if (visibility === "PRIVATE") {
    return { attempted: 0, created: 0, skipped: 0 };
  }
  if (visibility === "COLLEGE_ONLY" && !departmentId) {
    return { attempted: 0, created: 0, skipped: 0 };
  }

  const recipients = await prisma.user.findMany({
    where: {
      isActive: true,
      id: { not: ownerId },
      AND: [
        {
          OR: [
            { role: "RESEARCHER" },
            { userRoles: { some: { role: { name: "RESEARCHER" } } } },
          ],
        },
        ...(visibility === "COLLEGE_ONLY" && departmentId
          ? [{ departmentId }]
          : []),
      ],
    },
    select: { id: true },
  });

  if (recipients.length === 0) {
    return { attempted: 0, created: 0, skipped: 0 };
  }

  let ownerName = args.ownerName?.trim() || "";
  if (!ownerName) {
    const owner = await prisma.user.findUnique({
      where: { id: ownerId },
      select: { fullNameAr: true, fullNameEn: true },
    });
    ownerName = ownerDisplayName(owner);
  }

  const projectTitle = title.trim() || "مشروع تعاون علمي";
  const inputs = recipients.map((recipient) => ({
    userId: recipient.id,
    actorId: ownerId,
    type: "COLLABORATION_PROJECT_PUBLISHED",
    title: "فرصة تعاون علمي جديدة",
    body: `${ownerName} نشر مشروع تعاون: ${projectTitle}`,
    link: "/researcher/collaboration",
    source: "COLLABORATION" as const,
    dedupeKey: buildDedupeKey(
      "COLLABORATION_PROJECT_PUBLISHED",
      projectId,
      recipient.id
    ),
    metadata: {
      projectId,
      visibility,
      departmentId,
    },
  }));

  let created = 0;
  let skipped = 0;
  for (const input of inputs) {
    try {
      const result = await createNotification(input);
      if (result.created) created += 1;
      else skipped += 1;
    } catch (error) {
      console.error("[collaboration] project published notify item failed", {
        code: errorCode(error),
      });
    }
  }

  return { attempted: inputs.length, created, skipped };
}
