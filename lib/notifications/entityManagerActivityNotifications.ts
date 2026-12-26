import { prisma } from "@/lib/db";
import { ENTITY_MANAGER_ROLE } from "@/lib/admin/entityAccountsShared";
import { PEER_ACTIVITY_KINDS, type PeerActivityKind } from "./peerEntityNotifications";
import { buildDedupeKey } from "./dedupe";
import { createNotification } from "./service";
import { isNotificationError } from "./errors";

const FANOUT_BATCH = 20;

type FanoutResult = { attempted: number; created: number; skipped: number };

function errorCode(error: unknown): string {
  if (isNotificationError(error)) return error.code;
  if (error instanceof Error) return error.name;
  return "UNKNOWN";
}

function displayName(row: {
  fullNameAr: string | null;
  fullNameEn: string | null;
}): string {
  return row.fullNameAr?.trim() || row.fullNameEn?.trim() || "باحث";
}

function clip(text: string, max: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max - 1)}…`;
}

function affiliationLabel(entity: string, department: string | null): string {
  const unit = department?.trim();
  return unit ? `${entity} · ${unit}` : entity;
}

async function loadActor(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      isActive: true,
      role: true,
      fullNameAr: true,
      fullNameEn: true,
      entity: true,
      department: true,
      userRoles: { select: { role: { select: { name: true } } } },
    },
  });
}

function hasRole(
  actor: {
    role: string;
    userRoles: { role: { name: string } }[];
  },
  roleName: string
): boolean {
  return actor.role === roleName || actor.userRoles.some((entry) => entry.role.name === roleName);
}

async function listEntityManagerRecipientIds(
  actorId: string,
  entity: string
): Promise<string[]> {
  const rows = await prisma.user.findMany({
    where: {
      isActive: true,
      id: { not: actorId },
      entity,
      OR: [
        { role: ENTITY_MANAGER_ROLE },
        { userRoles: { some: { role: { name: ENTITY_MANAGER_ROLE } } } },
      ],
    },
    select: { id: true },
  });
  return rows.map((row) => row.id);
}

async function fanout(inputs: Parameters<typeof createNotification>[0][]): Promise<FanoutResult> {
  let created = 0;
  let skipped = 0;
  for (let i = 0; i < inputs.length; i += FANOUT_BATCH) {
    const batch = inputs.slice(i, i + FANOUT_BATCH);
    const results = await Promise.all(
      batch.map(async (input) => {
        try {
          const result = await createNotification(input);
          return result.created ? "created" : "skipped";
        } catch (error) {
          console.error("[entity-manager-activity] notify item failed", {
            code: errorCode(error),
            type: input.type,
          });
          return "skipped";
        }
      })
    );
    for (const result of results) {
      if (result === "created") created += 1;
      else skipped += 1;
    }
  }
  return { attempted: inputs.length, created, skipped };
}

/**
 * يُشعر عميد الكلية أو مدير المركز بتسجيل باحث جديد تابع لتشكيله.
 * يُستدعى عند إنشاء الحساب، حتى إن كان بانتظار تأكيد البريد.
 */
export async function notifyEntityManagersOfNewResearcher(
  userId: string
): Promise<FanoutResult> {
  const actor = await loadActor(userId);
  const entity = actor?.entity?.trim() || "";
  if (
    !actor ||
    actor.role !== "RESEARCHER" ||
    hasRole(actor, "ADMIN") ||
    hasRole(actor, ENTITY_MANAGER_ROLE) ||
    !entity
  ) {
    return { attempted: 0, created: 0, skipped: 0 };
  }

  const recipientIds = await listEntityManagerRecipientIds(actor.id, entity);
  if (recipientIds.length === 0) {
    return { attempted: 0, created: 0, skipped: 0 };
  }

  const name = displayName(actor);
  const place = affiliationLabel(entity, actor.department);
  const pending = actor.isActive ? "" : " والحساب بانتظار تأكيد البريد.";
  const body = `سجّل ${name} في ${place}.${pending}`;

  return fanout(
    recipientIds.map((recipientId) => ({
      userId: recipientId,
      actorId: actor.id,
      type: "ENTITY_RESEARCHER_JOINED",
      title: "تسجيل باحث جديد",
      body: clip(body, 2000),
      link: `/dean/faculty/${actor.id}`,
      source: "SYSTEM",
      dedupeKey: buildDedupeKey("ENTITY_RESEARCHER_JOINED", actor.id, recipientId),
      metadata: {
        entity,
        department: actor.department?.trim() || null,
        pendingVerification: !actor.isActive,
      },
    }))
  );
}

export async function notifyEntityManagersOfNewResearcherSafe(
  userId: string
): Promise<void> {
  try {
    await notifyEntityManagersOfNewResearcher(userId);
  } catch (error) {
    console.error("[entity-manager-activity] new researcher notify failed", {
      code: errorCode(error),
    });
  }
}

/**
 * يُشعر عميد الكلية أو مدير المركز بإضافة نشاط أكاديمي لباحث تابع لتشكيله.
 * التحديث والحذف والمزامنة لا تمر من هنا.
 */
export async function notifyEntityManagersOfActivityAdded(args: {
  actorId: string;
  kind: PeerActivityKind;
  recordId: string;
  itemTitle?: string | null;
}): Promise<FanoutResult> {
  const actor = await loadActor(args.actorId);
  const entity = actor?.entity?.trim() || "";
  if (
    !actor?.isActive ||
    actor.role !== "RESEARCHER" ||
    hasRole(actor, "ADMIN") ||
    hasRole(actor, ENTITY_MANAGER_ROLE) ||
    !entity
  ) {
    return { attempted: 0, created: 0, skipped: 0 };
  }

  const recipientIds = await listEntityManagerRecipientIds(actor.id, entity);
  if (recipientIds.length === 0) {
    return { attempted: 0, created: 0, skipped: 0 };
  }

  const kind = PEER_ACTIVITY_KINDS[args.kind];
  const name = displayName(actor);
  const place = affiliationLabel(entity, actor.department);
  const itemTitle = clip(args.itemTitle?.trim() || kind.fallbackTitle, 180);

  return fanout(
    recipientIds.map((recipientId) => ({
      userId: recipientId,
      actorId: actor.id,
      type: "ENTITY_ACTIVITY_ADDED",
      title: "نشاط أكاديمي جديد",
      body: clip(`أضاف ${name} من ${place} ${kind.added}: ${itemTitle}`, 2000),
      link: `/dean/faculty/${actor.id}`,
      source: "SYSTEM",
      dedupeKey: buildDedupeKey(
        "ENTITY_ACTIVITY_ADDED",
        `${args.kind}:${args.recordId}`,
        recipientId
      ),
      metadata: {
        entity,
        department: actor.department?.trim() || null,
        kind: args.kind,
        recordId: args.recordId,
      },
    }))
  );
}

export async function notifyEntityManagersOfActivityAddedSafe(args: {
  actorId: string;
  kind: PeerActivityKind;
  recordId: string;
  itemTitle?: string | null;
}): Promise<void> {
  try {
    await notifyEntityManagersOfActivityAdded(args);
  } catch (error) {
    console.error("[entity-manager-activity] activity notify failed", {
      code: errorCode(error),
      kind: args.kind,
    });
  }
}
