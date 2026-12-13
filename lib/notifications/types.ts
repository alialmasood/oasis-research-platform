import type { Prisma, PrismaClient } from "@prisma/client";

/** Sources used by Phase 1B producers — extend carefully in later phases. */
export const NOTIFICATION_SOURCES = [
  "MESSAGING",
  "COLLABORATION",
  "SYSTEM",
] as const;

export type NotificationSource = (typeof NOTIFICATION_SOURCES)[number];

/** Prisma client or interactive transaction client. */
export type NotificationDbClient = PrismaClient | Prisma.TransactionClient;

export type CreateNotificationInput = {
  userId: string;
  type: string;
  title: string;
  body?: string | null;
  link?: string | null;
  actorId?: string | null;
  source?: NotificationSource | string | null;
  dedupeKey?: string | null;
  metadata?: Prisma.InputJsonValue | null;
};

export type NotificationReadState = "all" | "unread" | "read";

export type ListNotificationsQuery = {
  userId: string;
  limit?: number;
  cursor?: string | null;
  /** Backward-compatible bell filter; when true forces unread. */
  unreadOnly?: boolean;
  readState?: NotificationReadState;
  type?: string | null;
  q?: string | null;
  /** Inclusive YYYY-MM-DD (UTC day bounds). */
  from?: string | null;
  /** Inclusive YYYY-MM-DD (UTC day bounds). */
  to?: string | null;
  /**
   * Admin archive: also list ADMIN_PRIVATE rows this user sent.
   * Set only by the server from the session role, never from the query string.
   */
  includeSentPrivate?: boolean;
};

export type NotificationStats = {
  total: number;
  unread: number;
  read: number;
};

export type NotificationPublicDTO = {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  isRead: boolean;
  readAt: string | null;
  actorId: string | null;
  source: string | null;
  createdAt: string;
  /** Present when an admin is viewing a private notice they sent. */
  sentCopy?: boolean;
  recipientName?: string | null;
};

export type NotificationListPage = {
  items: NotificationPublicDTO[];
  nextCursor: string | null;
};

export type CreateNotificationResult = {
  notification: NotificationPublicDTO;
  created: boolean;
};
