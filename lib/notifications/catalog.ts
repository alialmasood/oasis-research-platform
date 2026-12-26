/**
 * Known in-app notification types currently produced by the platform.
 * Safe for client and server imports (no Prisma / Node-only deps).
 */

export const KNOWN_NOTIFICATION_TYPES = [
  "DIRECT_MESSAGE",
  "COLLABORATION_JOIN_REQUESTED",
  "COLLABORATION_JOIN_APPROVED",
  "COLLABORATION_JOIN_REJECTED",
  "COLLABORATION_PROJECT_PUBLISHED",
  "ADMIN_ANNOUNCEMENT",
  "ADMIN_PRIVATE",
  "PEER_RESEARCHER_JOINED",
  "PEER_ACTIVITY_ADDED",
  "ADMIN_RESEARCHER_JOINED",
  "ADMIN_ACTIVITY_ADDED",
  "ENTITY_RESEARCHER_JOINED",
  "ENTITY_ACTIVITY_ADDED",
  "SYSTEM",
] as const;

export type KnownNotificationType = (typeof KNOWN_NOTIFICATION_TYPES)[number];

export const NOTIFICATION_TYPE_LABELS_AR: Record<KnownNotificationType, string> = {
  DIRECT_MESSAGE: "رسالة مباشرة",
  COLLABORATION_JOIN_REQUESTED: "طلب انضمام",
  COLLABORATION_JOIN_APPROVED: "قبول انضمام",
  COLLABORATION_JOIN_REJECTED: "رفض انضمام",
  COLLABORATION_PROJECT_PUBLISHED: "فرصة تعاون",
  ADMIN_ANNOUNCEMENT: "إشعار إداري",
  ADMIN_PRIVATE: "إشعار خاص",
  PEER_RESEARCHER_JOINED: "زميل جديد",
  PEER_ACTIVITY_ADDED: "نشاط زميل",
  ADMIN_RESEARCHER_JOINED: "تسجيل جديد",
  ADMIN_ACTIVITY_ADDED: "نشاط جديد",
  ENTITY_RESEARCHER_JOINED: "تسجيل في التشكيل",
  ENTITY_ACTIVITY_ADDED: "نشاط في التشكيل",
  SYSTEM: "نظام",
};

export function isKnownNotificationType(value: string): value is KnownNotificationType {
  return (KNOWN_NOTIFICATION_TYPES as readonly string[]).includes(value);
}

export function notificationTypeLabelAr(type: string): string {
  if (isKnownNotificationType(type)) return NOTIFICATION_TYPE_LABELS_AR[type];
  if (type.startsWith("COLLABORATION")) return "تعاون علمي";
  if (type.startsWith("DIRECT")) return "مراسلة";
  return "إشعار";
}

export const NOTIFICATION_SEARCH_MAX = 100;
export const NOTIFICATION_SEARCH_MIN = 1;
