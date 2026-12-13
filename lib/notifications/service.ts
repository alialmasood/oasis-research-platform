import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { NotificationError } from "./errors";
import { sanitizeInternalLink } from "./links";
import { createNotificationSchema } from "./validation";
import type {
  CreateNotificationInput,
  CreateNotificationResult,
  ListNotificationsQuery,
  NotificationDbClient,
  NotificationListPage,
  NotificationPublicDTO,
  NotificationReadState,
  NotificationStats,
} from "./types";
import {
  DEFAULT_NOTIFICATION_LIMIT,
  MAX_NOTIFICATION_LIMIT,
} from "./validation";
import { baghdadDayEnd, baghdadDayStart } from "./datetime";

type NotificationRow = {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  isRead: boolean;
  readAt: Date | null;
  actorId: string | null;
  source: string | null;
  createdAt: Date;
  userId?: string;
  dedupeKey?: string | null;
};

function db(client?: NotificationDbClient): NotificationDbClient {
  return client ?? prisma;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"
  );
}

export function toPublicNotification(row: NotificationRow): NotificationPublicDTO {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    link: sanitizeInternalLink(row.link),
    isRead: row.isRead,
    readAt: row.readAt ? row.readAt.toISOString() : null,
    actorId: row.actorId,
    source: row.source,
    createdAt: row.createdAt.toISOString(),
  };
}

function encodeCursor(createdAt: Date, id: string): string {
  return Buffer.from(`${createdAt.toISOString()}|${id}`, "utf8").toString("base64url");
}

export function decodeCursor(cursor: string): { createdAt: Date; id: string } {
  try {
    const raw = Buffer.from(cursor, "base64url").toString("utf8");
    const sep = raw.indexOf("|");
    if (sep <= 0) {
      throw new Error("bad cursor");
    }
    const createdAt = new Date(raw.slice(0, sep));
    const id = raw.slice(sep + 1);
    if (!id || Number.isNaN(createdAt.getTime())) {
      throw new Error("bad cursor");
    }
    return { createdAt, id };
  } catch {
    throw new NotificationError("VALIDATION", "مؤشر التصفح غير صالح");
  }
}

async function assertActiveRecipient(
  userId: string,
  client?: NotificationDbClient
): Promise<void> {
  const user = await db(client).user.findUnique({
    where: { id: userId },
    select: { id: true, isActive: true },
  });
  if (!user || !user.isActive) {
    throw new NotificationError("VALIDATION", "المستلم غير متاح");
  }
}

export async function createNotification(
  input: CreateNotificationInput,
  options?: { client?: NotificationDbClient }
): Promise<CreateNotificationResult> {
  const parsed = createNotificationSchema.safeParse(input);
  if (!parsed.success) {
    throw new NotificationError("VALIDATION", "بيانات الإشعار غير صالحة", {
      details: parsed.error.flatten(),
    });
  }

  const data = parsed.data;
  const link = sanitizeInternalLink(data.link ?? null);
  const dedupeKey = data.dedupeKey?.trim() || null;
  const client = options?.client;

  await assertActiveRecipient(data.userId, client);

  if (data.actorId) {
    const actor = await db(client).user.findUnique({
      where: { id: data.actorId },
      select: { id: true },
    });
    if (!actor) {
      throw new NotificationError("VALIDATION", "مُنشئ الإشعار غير موجود");
    }
  }

  const createData: Prisma.NotificationCreateInput = {
    type: data.type,
    title: data.title,
    body: data.body ?? null,
    link,
    isRead: false,
    readAt: null,
    source: data.source?.trim() || null,
    dedupeKey,
    metadata:
      data.metadata === undefined
        ? undefined
        : data.metadata === null
          ? Prisma.JsonNull
          : (data.metadata as Prisma.InputJsonValue),
    user: { connect: { id: data.userId } },
    ...(data.actorId ? { actor: { connect: { id: data.actorId } } } : {}),
  };

  try {
    const created = await db(client).notification.create({ data: createData });
    const publicNotification = toPublicNotification(created);
    // External push only after a newly created in-app row.
    // When inside a transaction (options.client), caller must schedule push after commit.
    if (!options?.client) {
      // Await FCM so Next.js does not tear down the request before delivery finishes.
      // Failures are swallowed inside schedulePushAfterCreate.
      await schedulePushAfterCreate({
        notificationId: publicNotification.id,
        userId: data.userId,
        title: publicNotification.title,
        body: publicNotification.body,
        link: publicNotification.link,
        type: publicNotification.type,
      });
    }
    return { notification: publicNotification, created: true };
  } catch (error) {
    if (!dedupeKey || !isUniqueViolation(error)) {
      throw error;
    }

    const existing = await db(client).notification.findUnique({
      where: { dedupeKey },
    });
    if (!existing) {
      throw new NotificationError(
        "CONFLICT",
        "تعارض في منع التكرار دون سجل موجود",
        { cause: error }
      );
    }
    if (existing.userId !== data.userId) {
      throw new NotificationError(
        "CONFLICT",
        "مفتاح منع التكرار مستخدم لمستلم مختلف"
      );
    }
    if (existing.type !== data.type) {
      throw new NotificationError(
        "CONFLICT",
        "مفتاح منع التكرار مستخدم لحدث مختلف"
      );
    }
    // Deduped in-app row: do not send another external push.
    return { notification: toPublicNotification(existing), created: false };
  }
}

async function schedulePushAfterCreate(payload: {
  notificationId: string;
  userId: string;
  title: string;
  body: string | null;
  link: string | null;
  type: string;
}) {
  // Dynamic import keeps firebase-admin off client bundles.
  try {
    const { schedulePushDelivery } = await import("@/lib/push/send");
    await schedulePushDelivery(payload);
  } catch {
    console.error("[notifications] push scheduler unavailable (ignored)");
  }
}

/** Used by transaction callers after commit (e.g. direct messaging). */
export async function scheduleNotificationPush(payload: {
  notificationId: string;
  userId: string;
  title: string;
  body: string | null;
  link: string | null;
  type: string;
}) {
  await schedulePushAfterCreate(payload);
}

export async function createNotifications(
  inputs: CreateNotificationInput[],
  options?: { client?: NotificationDbClient }
): Promise<{ created: number; skipped: number; items: CreateNotificationResult[] }> {
  const items: CreateNotificationResult[] = [];
  let created = 0;
  let skipped = 0;
  for (const input of inputs) {
    const result = await createNotification(input, options);
    items.push(result);
    if (result.created) created += 1;
    else skipped += 1;
  }
  return { created, skipped, items };
}

function resolveReadState(query: ListNotificationsQuery): NotificationReadState {
  if (query.unreadOnly === true) return "unread";
  return query.readState ?? "all";
}

function buildListWhere(
  query: ListNotificationsQuery
): Prisma.NotificationWhereInput {
  const readState = resolveReadState(query);
  const and: Prisma.NotificationWhereInput[] = [];

  const search = query.q?.trim();
  if (search) {
    and.push({
      OR: [
        { title: { contains: search, mode: "insensitive" } },
        { body: { contains: search, mode: "insensitive" } },
      ],
    });
  }

  if (query.cursor) {
    const cursor = decodeCursor(query.cursor);
    and.push({
      OR: [
        { createdAt: { lt: cursor.createdAt } },
        { createdAt: cursor.createdAt, id: { lt: cursor.id } },
      ],
    });
  }

  // Date picker values are calendar days in Asia/Baghdad, not UTC midnights.
  const createdAt: Prisma.DateTimeFilter = {};
  if (query.from) createdAt.gte = baghdadDayStart(query.from);
  if (query.to) createdAt.lte = baghdadDayEnd(query.to);

  const readFilter: Prisma.NotificationWhereInput =
    readState === "unread" ? { isRead: false } : readState === "read" ? { isRead: true } : {};

  let owner: Prisma.NotificationWhereInput;
  if (query.includeSentPrivate) {
    const own: Prisma.NotificationWhereInput = {
      userId: query.userId,
      type: "ADMIN_PRIVATE",
      ...readFilter,
    };
    const sent: Prisma.NotificationWhereInput = {
      type: "ADMIN_PRIVATE",
      actorId: query.userId,
      userId: { not: query.userId },
    };
    owner = readState === "unread" ? own : { OR: [own, sent] };
  } else {
    owner = {
      userId: query.userId,
      ...readFilter,
      ...(query.type ? { type: query.type } : {}),
    };
  }

  return {
    ...owner,
    ...(Object.keys(createdAt).length > 0 ? { createdAt } : {}),
    ...(and.length > 0 ? { AND: and } : {}),
  };
}

function recipientLabel(user: {
  fullNameAr: string | null;
  fullNameEn: string | null;
} | null): string | null {
  if (!user) return null;
  return user.fullNameAr?.trim() || user.fullNameEn?.trim() || null;
}

export async function listNotifications(
  query: ListNotificationsQuery
): Promise<NotificationListPage> {
  const limit = Math.min(
    Math.max(query.limit ?? DEFAULT_NOTIFICATION_LIMIT, 1),
    MAX_NOTIFICATION_LIMIT
  );

  const rows = await prisma.notification.findMany({
    where: buildListWhere(query),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    select: {
      id: true,
      userId: true,
      type: true,
      title: true,
      body: true,
      link: true,
      isRead: true,
      readAt: true,
      actorId: true,
      source: true,
      createdAt: true,
      ...(query.includeSentPrivate
        ? { user: { select: { fullNameAr: true, fullNameEn: true } } }
        : {}),
    },
  });

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page[page.length - 1];
  return {
    items: page.map((row) => {
      const sentCopy = Boolean(query.includeSentPrivate && row.userId !== query.userId);
      const item = toPublicNotification(row);
      if (!sentCopy) return item;
      return {
        ...item,
        sentCopy: true,
        isRead: true,
        readAt: item.readAt,
        link: sanitizeInternalLink(`/admin/faculty/${row.userId}`),
        recipientName: recipientLabel("user" in row ? row.user : null),
      };
    }),
    nextCursor: hasMore && last ? encodeCursor(last.createdAt, last.id) : null,
  };
}

export async function getUnreadCount(userId: string): Promise<number> {
  return prisma.notification.count({
    where: { userId, isRead: false },
  });
}

/** Single groupBy aggregate for the authenticated user's inbox totals. */
export async function getNotificationStats(
  userId: string
): Promise<NotificationStats> {
  const groups = await prisma.notification.groupBy({
    by: ["isRead"],
    where: { userId },
    _count: { _all: true },
  });

  let unread = 0;
  let read = 0;
  for (const group of groups) {
    const count = group._count._all;
    if (group.isRead) read += count;
    else unread += count;
  }

  return {
    total: unread + read,
    unread,
    read,
  };
}

export async function markAsRead(
  userId: string,
  notificationId: string
): Promise<NotificationPublicDTO> {
  const existing = await prisma.notification.findFirst({
    where: { id: notificationId, userId },
  });
  if (!existing) {
    throw new NotificationError("NOT_FOUND", "الإشعار غير موجود");
  }

  if (existing.isRead) {
    return toPublicNotification(existing);
  }

  const updated = await prisma.notification.update({
    where: { id: existing.id },
    data: {
      isRead: true,
      readAt: new Date(),
    },
  });
  return toPublicNotification(updated);
}

export async function markAllAsRead(userId: string): Promise<{ updated: number }> {
  const now = new Date();
  const result = await prisma.notification.updateMany({
    where: { userId, isRead: false },
    data: { isRead: true, readAt: now },
  });
  return { updated: result.count };
}

/**
 * Mark DIRECT_MESSAGE notifications as read for specific message IDs only.
 * Leaves legacy rows without metadata.messageId untouched.
 */
export async function markDirectMessageNotificationsRead(args: {
  userId: string;
  conversationId: string;
  messageIds: string[];
  client?: NotificationDbClient;
}): Promise<number> {
  if (args.messageIds.length === 0) return 0;

  const rows = await db(args.client).notification.findMany({
    where: {
      userId: args.userId,
      isRead: false,
      type: "DIRECT_MESSAGE",
      source: "MESSAGING",
    },
    select: { id: true, metadata: true },
    take: 500,
  });

  const messageSet = new Set(args.messageIds);
  const ids: string[] = [];
  for (const row of rows) {
    const meta = row.metadata;
    if (!meta || typeof meta !== "object" || Array.isArray(meta)) continue;
    const record = meta as Record<string, unknown>;
    const messageId = typeof record.messageId === "string" ? record.messageId : null;
    const conversationId =
      typeof record.conversationId === "string" ? record.conversationId : null;
    if (!messageId || !messageSet.has(messageId)) continue;
    if (conversationId && conversationId !== args.conversationId) continue;
    ids.push(row.id);
  }

  if (ids.length === 0) return 0;

  const result = await db(args.client).notification.updateMany({
    where: { id: { in: ids }, userId: args.userId, isRead: false },
    data: { isRead: true, readAt: new Date() },
  });
  return result.count;
}
