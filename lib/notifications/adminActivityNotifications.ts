import { prisma } from "@/lib/db";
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

function affiliationLabel(entity: string | null, department: string | null): string {
  const formation = entity?.trim() || "بدون تشكيل";
  const unit = department?.trim();
  return unit ? `${formation} · ${unit}` : formation;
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

function isAdminActor(actor: {
  role: string;
  userRoles: { role: { name: string } }[];
}): boolean {
  return actor.role === "ADMIN" || actor.userRoles.some((entry) => entry.role.name === "ADMIN");
}

async function listAdminRecipientIds(actorId: string): Promise<string[]> {
  const rows = await prisma.user.findMany({
    where: {
      isActive: true,
      id: { not: actorId },
      OR: [{ role: "ADMIN" }, { userRoles: { some: { role: { name: "ADMIN" } } } }],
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
          console.error("[admin-activity] notify item failed", {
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
 * يُشعر حسابات الإدارة بتسجيل باحث جديد من أي تشكيل.
 * يُستدعى عند إنشاء الحساب، حتى إن كان بانتظار تأكيد البريد.
 */
export async function notifyAdminsOfNewResearcher(userId: string): Promise<FanoutResult> {
  const actor = await loadActor(userId);
  if (!actor || actor.role !== "RESEARCHER" || isAdminActor(actor)) {
    return { attempted: 0, created: 0, skipped: 0 };
  }

  const recipientIds = await listAdminRecipientIds(actor.id);
  if (recipientIds.length === 0) {
    return { attempted: 0, created: 0, skipped: 0 };
  }

  const name = displayName(actor);
  const place = affiliationLabel(actor.entity, actor.department);
  const pending = actor.isActive ? "" : " والحساب بانتظار تأكيد البريد.";
  const body = `سجّل ${name} في ${place}.${pending}`;

  return fanout(
    recipientIds.map((recipientId) => ({
      userId: recipientId,
      actorId: actor.id,
      type: "ADMIN_RESEARCHER_JOINED",
      title: "تسجيل باحث جديد",
      body: clip(body, 2000),
      link: `/admin/faculty/${actor.id}`,
      source: "SYSTEM",
      dedupeKey: buildDedupeKey("ADMIN_RESEARCHER_JOINED", actor.id, recipientId),
      metadata: {
        entity: actor.entity?.trim() || null,
        department: actor.department?.trim() || null,
        pendingVerification: !actor.isActive,
      },
    }))
  );
}

export async function notifyAdminsOfNewResearcherSafe(userId: string): Promise<void> {
  try {
    await notifyAdminsOfNewResearcher(userId);
  } catch (error) {
    console.error("[admin-activity] new researcher notify failed", {
      code: errorCode(error),
    });
  }
  const { notifyEntityManagersOfNewResearcherSafe } = await import(
    "./entityManagerActivityNotifications"
  );
  await notifyEntityManagersOfNewResearcherSafe(userId);
}

/**
 * يُشعر حسابات الإدارة بإضافة نشاط أكاديمي جديد من أي تشكيل.
 * التحديث والحذف والمزامنة لا تمر من هنا.
 */
export async function notifyAdminsOfActivityAdded(args: {
  actorId: string;
  kind: PeerActivityKind;
  recordId: string;
  itemTitle?: string | null;
}): Promise<FanoutResult> {
  const actor = await loadActor(args.actorId);
  if (!actor?.isActive || actor.role !== "RESEARCHER" || isAdminActor(actor)) {
    return { attempted: 0, created: 0, skipped: 0 };
  }

  const recipientIds = await listAdminRecipientIds(actor.id);
  if (recipientIds.length === 0) {
    return { attempted: 0, created: 0, skipped: 0 };
  }

  const kind = PEER_ACTIVITY_KINDS[args.kind];
  const name = displayName(actor);
  const place = affiliationLabel(actor.entity, actor.department);
  const itemTitle = clip(args.itemTitle?.trim() || kind.fallbackTitle, 180);

  return fanout(
    recipientIds.map((recipientId) => ({
      userId: recipientId,
      actorId: actor.id,
      type: "ADMIN_ACTIVITY_ADDED",
      title: "نشاط أكاديمي جديد",
      body: clip(`أضاف ${name} من ${place} ${kind.added}: ${itemTitle}`, 2000),
      link: `/admin/faculty/${actor.id}`,
      source: "SYSTEM",
      dedupeKey: buildDedupeKey(
        "ADMIN_ACTIVITY_ADDED",
        `${args.kind}:${args.recordId}`,
        recipientId
      ),
      metadata: {
        entity: actor.entity?.trim() || null,
        department: actor.department?.trim() || null,
        kind: args.kind,
        recordId: args.recordId,
      },
    }))
  );
}

export async function notifyAdminsOfActivityAddedSafe(args: {
  actorId: string;
  kind: PeerActivityKind;
  recordId: string;
  itemTitle?: string | null;
}): Promise<void> {
  try {
    await notifyAdminsOfActivityAdded(args);
  } catch (error) {
    console.error("[admin-activity] activity notify failed", {
      code: errorCode(error),
      kind: args.kind,
    });
  }
  const { notifyEntityManagersOfActivityAddedSafe } = await import(
    "./entityManagerActivityNotifications"
  );
  await notifyEntityManagersOfActivityAddedSafe(args);
}
