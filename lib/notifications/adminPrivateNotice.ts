import { randomUUID } from "crypto";
import { prisma } from "@/lib/db";
import { buildDedupeKey } from "./dedupe";
import { NotificationError } from "./errors";
import { createNotification } from "./service";

const TITLE_MAX = 200;
const BODY_MAX = 2000;

export async function sendAdminPrivateNotice(args: {
  adminId: string;
  targetId: string;
  title: string;
  body: string;
}) {
  const title = args.title.trim();
  const body = args.body.trim();
  if (title.length < 1 || title.length > TITLE_MAX) {
    throw new NotificationError("VALIDATION", "عنوان الإشعار غير صالح");
  }
  if (body.length < 1 || body.length > BODY_MAX) {
    throw new NotificationError("VALIDATION", "نص الرسالة مطلوب وبحد أقصى 2000 حرف");
  }
  if (args.targetId === args.adminId) {
    throw new NotificationError("VALIDATION", "لا يمكن إرسال إشعار خاص إلى حسابك");
  }

  const target = await prisma.user.findUnique({
    where: { id: args.targetId },
    select: {
      id: true,
      isActive: true,
      role: true,
      userRoles: { select: { role: { select: { name: true } } } },
    },
  });

  if (!target || !target.isActive || target.role !== "RESEARCHER") {
    throw new NotificationError("VALIDATION", "الباحث غير متاح لاستلام الإشعار");
  }

  const isAdmin = target.userRoles.some((entry) => entry.role.name === "ADMIN");
  if (isAdmin) {
    throw new NotificationError("VALIDATION", "لا يمكن إرسال هذا الإشعار إلى حساب إداري");
  }

  return createNotification({
    userId: target.id,
    actorId: args.adminId,
    type: "ADMIN_PRIVATE",
    title,
    body,
    link: "/researcher/notifications?section=private",
    source: "SYSTEM",
    dedupeKey: buildDedupeKey("ADMIN_PRIVATE", randomUUID(), target.id),
    metadata: { kind: "private" },
  });
}
