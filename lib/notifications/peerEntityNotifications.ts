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

const NO_PEER_FANOUT: FanoutResult = { attempted: 0, created: 0, skipped: 0 };

/**
 * إشعارات زملاء التشكيل عند انضمام باحث متوقفة.
 * الإشعار يبقى موجهاً إلى الإدارة وعميد الكلية أو مدير المركز.
 */
export async function notifyEntityPeersOfNewResearcher(): Promise<FanoutResult> {
  return NO_PEER_FANOUT;
}

export async function notifyEntityPeersOfNewResearcherSafe(
  userId: string
): Promise<void> {
  const { notifyAdminsOfNewResearcherSafe } = await import("./adminActivityNotifications");
  await notifyAdminsOfNewResearcherSafe(userId);
}

/**
 * إشعارات زملاء التشكيل عند إضافة نشاط أكاديمي متوقفة.
 * الإشعار يبقى موجهاً إلى الإدارة وعميد الكلية أو مدير المركز.
 */
export async function notifyEntityPeersOfActivityAdded(): Promise<FanoutResult> {
  return NO_PEER_FANOUT;
}

export async function notifyEntityPeersOfActivityAddedSafe(args: {
  actorId: string;
  kind: PeerActivityKind;
  recordId: string;
  itemTitle?: string | null;
}): Promise<void> {
  const { notifyAdminsOfActivityAddedSafe } = await import("./adminActivityNotifications");
  await notifyAdminsOfActivityAddedSafe(args);
}
