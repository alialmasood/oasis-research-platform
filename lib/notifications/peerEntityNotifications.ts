import { prisma } from "@/lib/db";
import { FACULTY_BASE_WHERE } from "@/lib/admin/facultyRepo";
import { isCenterEntity, isCollegeEntity } from "@/lib/entities";
import { buildDedupeKey } from "./dedupe";
import { createNotification } from "./service";
import { isNotificationError } from "./errors";

const FANOUT_BATCH = 20;

export const PEER_ACTIVITY_KINDS = {
  research: { added: "بحثاً", fallbackTitle: "بحث جديد" },
  conferences: { added: "مؤتمراً", fallbackTitle: "مؤتمر جديد" },
  positions: { added: "منصباً", fallbackTitle: "منصب جديد" },
  seminars: { added: "ندوة", fallbackTitle: "ندوة جديدة" },
  courses: { added: "دورة", fallbackTitle: "دورة جديدة" },
  workshops: { added: "ورشة عمل", fallbackTitle: "ورشة عمل جديدة" },
  assignments: { added: "تكليفاً", fallbackTitle: "تكليف جديد" },
  thanks: { added: "كتاب شكر", fallbackTitle: "كتاب شكر جديد" },
  committees: { added: "لجنة", fallbackTitle: "لجنة جديدة" },
  certificates: { added: "شهادة مشاركة", fallbackTitle: "شهادة مشاركة جديدة" },
  journals: { added: "عضوية مجلة", fallbackTitle: "عضوية مجلة جديدة" },
  supervision: { added: "إشرافاً", fallbackTitle: "إشراف جديد" },
  reviewing: { added: "تقويماً علمياً", fallbackTitle: "تقويم علمي جديد" },
  volunteering: { added: "عملاً تطوعياً", fallbackTitle: "عمل تطوعي جديد" },
  "field-visits": { added: "زيارة ميدانية", fallbackTitle: "زيارة ميدانية جديدة" },
  "academic-cv": { added: "شهادة علمية", fallbackTitle: "شهادة علمية جديدة" },
} as const;

export type PeerActivityKind = keyof typeof PEER_ACTIVITY_KINDS;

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

function affiliationPhrase(entity: string): string {
  if (isCollegeEntity(entity)) return "كليتك";
  if (isCenterEntity(entity) || entity.trim() === "المكتبة المركزية") {
    return "مركزك";
  }
  return "تشكيلك";
}

function clip(text: string, max: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max - 1)}…`;
}

async function loadActor(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      isActive: true,
      fullNameAr: true,
      fullNameEn: true,
      entity: true,
      department: true,
      profileSlug: true,
      cvPublicEnabled: true,
    },
  });
}

async function listEntityPeerIds(actorId: string, entity: string): Promise<string[]> {
  const rows = await prisma.user.findMany({
    where: {
      AND: [
        FACULTY_BASE_WHERE,
        {
          isActive: true,
          id: { not: actorId },
          entity,
        },
      ],
    },
    select: { id: true },
  });
  return rows.map((row) => row.id);
}

function actorProfileLink(actor: {
  profileSlug: string | null;
  cvPublicEnabled: boolean;
}): string {
  const slug = actor.profileSlug?.trim();
  if (slug && actor.cvPublicEnabled) return `/cv/${slug}`;
  return "/researchers";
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
          console.error("[peer-entity] notify item failed", {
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
 * يُشعر باحثي نفس التشكيل بانضمام زميل جديد.
 * يُستدعى بعد أن يصبح الحساب نشطاً. فشل الإشعار لا يلغي التسجيل.
 */
export async function notifyEntityPeersOfNewResearcher(
  userId: string
): Promise<FanoutResult> {
  const actor = await loadActor(userId);
  const entity = actor?.entity?.trim() || "";
  if (!actor?.isActive || !entity) {
    return { attempted: 0, created: 0, skipped: 0 };
  }

  const recipientIds = await listEntityPeerIds(actor.id, entity);
  if (recipientIds.length === 0) {
    return { attempted: 0, created: 0, skipped: 0 };
  }

  const name = displayName(actor);
  const department = actor.department?.trim();
  const place = affiliationPhrase(entity);
  const body = department
    ? `انضم ${name} إلى المنصة ضمن ${entity} · ${department}.`
    : `انضم ${name} إلى المنصة ضمن ${entity}.`;
  const link = actorProfileLink(actor);

  return fanout(
    recipientIds.map((recipientId) => ({
      userId: recipientId,
      actorId: actor.id,
      type: "PEER_RESEARCHER_JOINED",
      title: `باحث جديد في ${place}`,
      body: clip(body, 2000),
      link,
      source: "SYSTEM",
      dedupeKey: buildDedupeKey("PEER_RESEARCHER_JOINED", actor.id, recipientId),
      metadata: {
        entity,
        department: department || null,
      },
    }))
  );
}

export async function notifyEntityPeersOfNewResearcherSafe(
  userId: string
): Promise<void> {
  try {
    await notifyEntityPeersOfNewResearcher(userId);
  } catch (error) {
    console.error("[peer-entity] new researcher notify failed", {
      code: errorCode(error),
    });
  }
  const { notifyAdminsOfNewResearcherSafe } = await import("./adminActivityNotifications");
  await notifyAdminsOfNewResearcherSafe(userId);
}

/**
 * يُشعر باحثي نفس التشكيل بإضافة نشاط أكاديمي جديد.
 * التحديث والحذف والمزامنة لا تمر من هنا.
 */
export async function notifyEntityPeersOfActivityAdded(args: {
  actorId: string;
  kind: PeerActivityKind;
  recordId: string;
  itemTitle?: string | null;
}): Promise<FanoutResult> {
  const actor = await loadActor(args.actorId);
  const entity = actor?.entity?.trim() || "";
  if (!actor?.isActive || !entity) {
    return { attempted: 0, created: 0, skipped: 0 };
  }

  const recipientIds = await listEntityPeerIds(actor.id, entity);
  if (recipientIds.length === 0) {
    return { attempted: 0, created: 0, skipped: 0 };
  }

  const kind = PEER_ACTIVITY_KINDS[args.kind];
  const name = displayName(actor);
  const itemTitle = clip(args.itemTitle?.trim() || kind.fallbackTitle, 180);
  const place = affiliationPhrase(entity);
  const link = actorProfileLink(actor);

  return fanout(
    recipientIds.map((recipientId) => ({
      userId: recipientId,
      actorId: actor.id,
      type: "PEER_ACTIVITY_ADDED",
      title: `نشاط جديد في ${place}`,
      body: clip(`أضاف ${name} ${kind.added}: ${itemTitle}`, 2000),
      link,
      source: "SYSTEM",
      dedupeKey: buildDedupeKey(
        "PEER_ACTIVITY_ADDED",
        `${args.kind}:${args.recordId}`,
        recipientId
      ),
      metadata: {
        entity,
        kind: args.kind,
        recordId: args.recordId,
      },
    }))
  );
}

export async function notifyEntityPeersOfActivityAddedSafe(args: {
  actorId: string;
  kind: PeerActivityKind;
  recordId: string;
  itemTitle?: string | null;
}): Promise<void> {
  try {
    await notifyEntityPeersOfActivityAdded(args);
  } catch (error) {
    console.error("[peer-entity] activity notify failed", {
      code: errorCode(error),
      kind: args.kind,
    });
  }
  const { notifyAdminsOfActivityAddedSafe } = await import("./adminActivityNotifications");
  await notifyAdminsOfActivityAddedSafe(args);
}
