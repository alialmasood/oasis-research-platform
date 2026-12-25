import { getSessionUser } from "@/lib/middleware";
import { loadEntityManagerSession, type EntityManagerSession } from "@/lib/auth/entityManager";
import type { AdminAudienceType } from "@/lib/notifications/adminBroadcast";

export type NotificationSender =
  | { kind: "admin"; userId: string }
  | { kind: "entity"; userId: string; manager: EntityManagerSession };

export async function loadNotificationSender(): Promise<NotificationSender | null> {
  const user = await getSessionUser();
  if (!user) return null;
  if (user.roles.includes("ADMIN")) {
    return { kind: "admin", userId: user.id };
  }
  if (user.roles.includes("ENTITY_MANAGER")) {
    const manager = await loadEntityManagerSession(user.id);
    if (!manager) return null;
    return { kind: "entity", userId: user.id, manager };
  }
  return null;
}

export function scopeAudienceForSender(
  sender: NotificationSender,
  input: {
    audienceType: AdminAudienceType;
    entity?: string | null;
    department?: string | null;
    userIds?: string[] | null;
  }
): {
  audienceType: AdminAudienceType;
  entity: string | null;
  department: string | null;
  userIds: string[] | null;
} {
  if (sender.kind === "admin") {
    return {
      audienceType: input.audienceType,
      entity: input.entity ?? null,
      department: input.department ?? null,
      userIds: input.userIds ?? null,
    };
  }

  const entity = sender.manager.entity;
  if (input.audienceType === "ALL" || input.audienceType === "COLLEGE") {
    return { audienceType: "COLLEGE", entity, department: null, userIds: null };
  }
  if (input.audienceType === "DEPARTMENT") {
    return {
      audienceType: "DEPARTMENT",
      entity,
      department: input.department ?? null,
      userIds: null,
    };
  }
  return {
    audienceType: "USERS",
    entity,
    department: input.department ?? null,
    userIds: input.userIds ?? null,
  };
}
