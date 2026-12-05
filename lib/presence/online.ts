import { prisma } from "@/lib/db";

/** نافذة اعتبار الباحث متصلاً (دقيقتان) */
export const ONLINE_WINDOW_MS = 120_000;

export type OnlineResearcher = {
  id: string;
  fullName: string;
  entity: string | null;
  department: string | null;
  lastActiveAt: string;
};

function displayName(row: {
  fullNameAr: string | null;
  fullNameEn: string | null;
}): string {
  return row.fullNameAr?.trim() || row.fullNameEn?.trim() || "باحث";
}

/**
 * تحديث/إنشاء نبضة حضور للباحث على ResearcherProfile.lastActiveAt
 */
export async function touchPresence(userId: string): Promise<void> {
  const now = new Date();
  await prisma.researcherProfile.upsert({
    where: { userId },
    create: {
      userId,
      lastActiveAt: now,
    },
    update: {
      lastActiveAt: now,
    },
  });
}

/**
 * قائمة الباحثين المتصلين حالياً من قاعدة البيانات.
 * يستثني الحساب الحالي وحسابات الإدارة.
 */
export async function listOnlineResearchers(opts: {
  excludeUserId: string;
}): Promise<OnlineResearcher[]> {
  const since = new Date(Date.now() - ONLINE_WINDOW_MS);

  const rows = await prisma.user.findMany({
    where: {
      id: { not: opts.excludeUserId },
      isActive: true,
      role: { not: "ADMIN" },
      userRoles: {
        none: { role: { name: "ADMIN" } },
      },
      researcherProfile: {
        lastActiveAt: { gte: since },
      },
    },
    select: {
      id: true,
      fullNameAr: true,
      fullNameEn: true,
      entity: true,
      department: true,
      departmentRelation: { select: { name: true } },
      researcherProfile: { select: { lastActiveAt: true } },
    },
    orderBy: {
      researcherProfile: {
        lastActiveAt: "desc",
      },
    },
    take: 50,
  });

  return rows
    .filter((row) => row.researcherProfile?.lastActiveAt != null)
    .map((row) => ({
      id: row.id,
      fullName: displayName(row),
      entity: row.entity?.trim() || null,
      department:
        row.department?.trim() ||
        row.departmentRelation?.name?.trim() ||
        null,
      lastActiveAt: row.researcherProfile!.lastActiveAt!.toISOString(),
    }));
}
