import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { FACULTY_BASE_WHERE } from "@/lib/admin/facultyRepo";
import { loadUniversityCatalog } from "@/lib/universityCatalog";
import type { UniversityCatalog } from "@/lib/universityCatalogShared";
import { NotificationError } from "./errors";
import { buildDedupeKey } from "./dedupe";
import { createNotification } from "./service";

export const ADMIN_AUDIENCE_TYPES = [
  "ALL",
  "COLLEGE",
  "DEPARTMENT",
  "USERS",
] as const;

export type AdminAudienceType = (typeof ADMIN_AUDIENCE_TYPES)[number];

export type AdminBroadcastInput = {
  adminId: string;
  idempotencyKey: string;
  title: string;
  body: string;
  audienceType: AdminAudienceType;
  entity?: string | null;
  department?: string | null;
  userIds?: string[] | null;
};

export type AdminBroadcastCampaignDTO = {
  id: string;
  title: string;
  body: string;
  audienceType: string;
  audienceLabelAr: string;
  targetCount: number;
  successCount: number;
  failedCount: number;
  status: string;
  createdAt: string;
  completedAt: string | null;
  adminId: string;
  adminName: string | null;
};

const BATCH_SIZE = 40;
const TITLE_MAX = 200;
const BODY_MAX = 2000;
const IDEMPOTENCY_MAX = 80;

function researcherActiveWhere(): Prisma.UserWhereInput {
  return {
    AND: [FACULTY_BASE_WHERE, { isActive: true }],
  };
}

function assertAudience(
  input: AdminBroadcastInput,
  catalog: Pick<UniversityCatalog, "names" | "departmentsByEntity">
): {
  where: Prisma.UserWhereInput;
  labelAr: string;
  meta: Prisma.InputJsonValue;
} {
  const type = input.audienceType;
  if (type === "ALL") {
    return {
      where: researcherActiveWhere(),
      labelAr: "جميع الباحثين",
      meta: { audienceType: "ALL" },
    };
  }

  if (type === "COLLEGE") {
    const entity = input.entity?.trim() ?? "";
    if (!entity || !catalog.names.includes(entity)) {
      throw new NotificationError("VALIDATION", "الكلية/التشكيل غير صالح");
    }
    return {
      where: { AND: [researcherActiveWhere(), { entity }] },
      labelAr: `باحثو: ${entity}`,
      meta: { audienceType: "COLLEGE", entity },
    };
  }

  if (type === "DEPARTMENT") {
    const entity = input.entity?.trim() ?? "";
    const department = input.department?.trim() ?? "";
    if (!entity || !catalog.names.includes(entity)) {
      throw new NotificationError("VALIDATION", "الكلية/التشكيل غير صالح");
    }
    const allowed = catalog.departmentsByEntity[entity] ?? [];
    if (!department) {
      throw new NotificationError("VALIDATION", "يجب اختيار القسم العلمي");
    }
    // Allow departments that exist in data even if not in static list, but entity must match.
    if (allowed.length > 0 && !allowed.includes(department)) {
      // still accept if present in DB for that entity — validated by recipient resolve
    }
    return {
      where: {
        AND: [researcherActiveWhere(), { entity }, { department }],
      },
      labelAr: `باحثو قسم ${department} — ${entity}`,
      meta: { audienceType: "DEPARTMENT", entity, department },
    };
  }

  if (type === "USERS") {
    const ids = Array.from(
      new Set((input.userIds ?? []).map((id) => id.trim()).filter(Boolean))
    );
    if (ids.length === 0) {
      throw new NotificationError("VALIDATION", "يجب اختيار باحث واحد على الأقل");
    }
    if (ids.length > 500) {
      throw new NotificationError("VALIDATION", "عدد الباحثين المحددين كبير جدًا");
    }
    const entity = input.entity?.trim() ?? "";
    return {
      where: {
        AND: [
          researcherActiveWhere(),
          { id: { in: ids } },
          ...(entity ? [{ entity }] : []),
        ],
      },
      labelAr: `باحثون محددون (${ids.length})`,
      meta: { audienceType: "USERS", userIds: ids, ...(entity ? { entity } : {}) },
    };
  }

  throw new NotificationError("VALIDATION", "فئة مستهدفة غير صالحة");
}

export async function resolveAdminBroadcastRecipients(
  input: Omit<AdminBroadcastInput, "adminId" | "idempotencyKey" | "title" | "body"> & {
    audienceType: AdminAudienceType;
  }
): Promise<{ count: number; labelAr: string; userIds: string[] }> {
  const catalog = await loadUniversityCatalog();
  const { where, labelAr, meta } = assertAudience(
    {
      adminId: "preview",
      idempotencyKey: "preview",
      title: "x",
      body: "x",
      ...input,
    },
    catalog
  );

  // For USERS: ensure all provided IDs exist and are eligible
  if (input.audienceType === "USERS") {
    const requested = Array.from(
      new Set((input.userIds ?? []).map((id) => id.trim()).filter(Boolean))
    );
    const found = await prisma.user.findMany({
      where,
      select: { id: true },
    });
    if (found.length !== requested.length) {
      throw new NotificationError(
        "VALIDATION",
        "بعض الباحثين المحددين غير موجودين أو غير مؤهلين"
      );
    }
    return {
      count: found.length,
      labelAr: `باحثون محددون (${found.length})`,
      userIds: found.map((u) => u.id),
    };
  }

  // DEPARTMENT: verify at least the department string appears under entity if static list empty
  if (input.audienceType === "DEPARTMENT") {
    const entity = input.entity?.trim() ?? "";
    const department = input.department?.trim() ?? "";
    const allowed = catalog.departmentsByEntity[entity] ?? [];
    if (allowed.length > 0 && !allowed.includes(department)) {
      const exists = await prisma.user.count({
        where: { AND: [researcherActiveWhere(), { entity }, { department }] },
      });
      if (exists === 0) {
        throw new NotificationError("VALIDATION", "القسم العلمي غير صالح لهذه الكلية");
      }
    }
  }

  const users = await prisma.user.findMany({
    where,
    select: { id: true },
    orderBy: { id: "asc" },
  });

  void meta;
  return { count: users.length, labelAr, userIds: users.map((u) => u.id) };
}

function mapCampaign(
  row: {
    id: string;
    title: string;
    body: string;
    audienceType: string;
    audienceLabelAr: string;
    targetCount: number;
    successCount: number;
    failedCount: number;
    status: string;
    createdAt: Date;
    completedAt: Date | null;
    adminId: string;
    admin?: { fullNameAr: string | null; fullNameEn: string | null } | null;
  }
): AdminBroadcastCampaignDTO {
  const adminName =
    row.admin?.fullNameAr?.trim() ||
    row.admin?.fullNameEn?.trim() ||
    null;
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    audienceType: row.audienceType,
    audienceLabelAr: row.audienceLabelAr,
    targetCount: row.targetCount,
    successCount: row.successCount,
    failedCount: row.failedCount,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    adminId: row.adminId,
    adminName,
  };
}

export async function listAdminBroadcastCampaigns(args: {
  limit?: number;
  cursor?: string | null;
  adminId?: string | null;
}): Promise<{ items: AdminBroadcastCampaignDTO[]; nextCursor: string | null }> {
  const limit = Math.min(Math.max(args.limit ?? 20, 1), 50);
  let cursorCreatedAt: Date | null = null;
  let cursorId: string | null = null;
  if (args.cursor) {
    try {
      const raw = Buffer.from(args.cursor, "base64url").toString("utf8");
      const [iso, id] = raw.split("|");
      cursorCreatedAt = new Date(iso);
      cursorId = id;
      if (!id || Number.isNaN(cursorCreatedAt.getTime())) throw new Error("bad");
    } catch {
      throw new NotificationError("VALIDATION", "مؤشر التصفح غير صالح");
    }
  }

  const rows = await prisma.adminNotificationCampaign.findMany({
    where: {
      ...(args.adminId ? { adminId: args.adminId } : {}),
      ...(cursorCreatedAt && cursorId
        ? {
            OR: [
              { createdAt: { lt: cursorCreatedAt } },
              { createdAt: cursorCreatedAt, id: { lt: cursorId } },
            ],
          }
        : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    include: {
      admin: { select: { fullNameAr: true, fullNameEn: true } },
    },
  });

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page[page.length - 1];
  return {
    items: page.map(mapCampaign),
    nextCursor:
      hasMore && last
        ? Buffer.from(`${last.createdAt.toISOString()}|${last.id}`, "utf8").toString(
            "base64url"
          )
        : null,
  };
}

export async function sendAdminBroadcast(
  input: AdminBroadcastInput
): Promise<{
  campaign: AdminBroadcastCampaignDTO;
  created: boolean;
  partial: boolean;
}> {
  const title = input.title.trim();
  const body = input.body.trim();
  const idempotencyKey = input.idempotencyKey.trim();

  if (!idempotencyKey || idempotencyKey.length > IDEMPOTENCY_MAX) {
    throw new NotificationError("VALIDATION", "مفتاح منع التكرار غير صالح");
  }
  if (!title || title.length > TITLE_MAX) {
    throw new NotificationError("VALIDATION", "عنوان الإشعار غير صالح");
  }
  if (!body || body.length > BODY_MAX) {
    throw new NotificationError("VALIDATION", "محتوى الإشعار غير صالح");
  }

  const existing = await prisma.adminNotificationCampaign.findUnique({
    where: { idempotencyKey },
    include: { admin: { select: { fullNameAr: true, fullNameEn: true } } },
  });
  if (existing) {
    return {
      campaign: mapCampaign(existing),
      created: false,
      partial: existing.status === "PARTIAL",
    };
  }

  const resolved = await resolveAdminBroadcastRecipients(input);
  const catalog = await loadUniversityCatalog();
  const { where, labelAr, meta } = assertAudience(input, catalog);

  // Re-resolve IDs under transaction-safe snapshot
  const recipients =
    resolved.userIds.length > 0
      ? resolved.userIds
      : (
          await prisma.user.findMany({
            where,
            select: { id: true },
            orderBy: { id: "asc" },
          })
        ).map((u) => u.id);

  let campaign;
  try {
    campaign = await prisma.adminNotificationCampaign.create({
      data: {
        idempotencyKey,
        adminId: input.adminId,
        title,
        body,
        audienceType: input.audienceType,
        audienceLabelAr: labelAr,
        audienceMeta: meta,
        targetCount: recipients.length,
        successCount: 0,
        failedCount: 0,
        status: "PENDING",
      },
      include: { admin: { select: { fullNameAr: true, fullNameEn: true } } },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const again = await prisma.adminNotificationCampaign.findUnique({
        where: { idempotencyKey },
        include: { admin: { select: { fullNameAr: true, fullNameEn: true } } },
      });
      if (again) {
        return {
          campaign: mapCampaign(again),
          created: false,
          partial: again.status === "PARTIAL",
        };
      }
    }
    throw error;
  }

  if (recipients.length === 0) {
    const empty = await prisma.adminNotificationCampaign.update({
      where: { id: campaign.id },
      data: {
        status: "FAILED",
        completedAt: new Date(),
        successCount: 0,
        failedCount: 0,
      },
      include: { admin: { select: { fullNameAr: true, fullNameEn: true } } },
    });
    throw new NotificationError(
      "VALIDATION",
      "لا يوجد باحثون مؤهلون مطابقون للفئة المحددة",
      { details: { campaign: mapCampaign(empty) } }
    );
  }

  let success = 0;
  let failed = 0;

  for (let i = 0; i < recipients.length; i += BATCH_SIZE) {
    const batch = recipients.slice(i, i + BATCH_SIZE);
    for (const userId of batch) {
      try {
        await createNotification({
          userId,
          actorId: input.adminId,
          type: "ADMIN_ANNOUNCEMENT",
          title,
          body,
          link: "/researcher/notifications",
          source: "SYSTEM",
          dedupeKey: buildDedupeKey("ADMIN_ANNOUNCEMENT", campaign.id, userId),
          metadata: {
            campaignId: campaign.id,
            audienceType: input.audienceType,
          },
        });
        // created:false (dedupe) still counts as successful delivery intent
        success += 1;
      } catch {
        failed += 1;
      }
    }
  }

  const status =
    failed === 0 ? "COMPLETED" : success === 0 ? "FAILED" : "PARTIAL";

  const updated = await prisma.adminNotificationCampaign.update({
    where: { id: campaign.id },
    data: {
      successCount: success,
      failedCount: failed,
      status,
      completedAt: new Date(),
    },
    include: { admin: { select: { fullNameAr: true, fullNameEn: true } } },
  });

  return {
    campaign: mapCampaign(updated),
    created: true,
    partial: status === "PARTIAL",
  };
}

export async function listAdminAudienceOptions(entity?: string | null) {
  const entityFilter = entity?.trim() || "";
  const [entitiesRows, departmentRows] = await Promise.all([
    prisma.user.findMany({
      where: { ...researcherActiveWhere(), entity: { not: null } },
      select: { entity: true },
      distinct: ["entity"],
      orderBy: { entity: "asc" },
    }),
    prisma.user.findMany({
      where: {
        ...researcherActiveWhere(),
        department: { not: null },
        ...(entityFilter ? { entity: entityFilter } : {}),
      },
      select: { department: true },
      distinct: ["department"],
      orderBy: { department: "asc" },
    }),
  ]);

  const catalog = await loadUniversityCatalog();
  const fromDb = entitiesRows
    .map((r) => r.entity)
    .filter((v): v is string => Boolean(v));
  const entities = [
    ...catalog.names,
    ...fromDb.filter((e) => !catalog.names.includes(e)),
  ];

  let departments = departmentRows
    .map((r) => r.department)
    .filter((v): v is string => Boolean(v));

  if (entityFilter && catalog.departmentsByEntity[entityFilter]) {
    const catalogList = catalog.departmentsByEntity[entityFilter];
    departments = [
      ...catalogList,
      ...departments.filter((d) => !catalogList.includes(d)),
    ];
  }

  return { entities, departments };
}

export async function searchAdminResearchers(args: {
  q?: string | null;
  entity?: string | null;
  department?: string | null;
  limit?: number;
}) {
  const limit = Math.min(Math.max(args.limit ?? 20, 1), 50);
  const q = args.q?.trim() ?? "";
  const where: Prisma.UserWhereInput = {
    AND: [
      researcherActiveWhere(),
      ...(args.entity?.trim() ? [{ entity: args.entity.trim() }] : []),
      ...(args.department?.trim() ? [{ department: args.department.trim() }] : []),
      ...(q
        ? [
            {
              OR: [
                { fullNameAr: { contains: q, mode: "insensitive" as const } },
                { fullNameEn: { contains: q, mode: "insensitive" as const } },
                { email: { contains: q, mode: "insensitive" as const } },
              ],
            },
          ]
        : []),
    ],
  };

  const rows = await prisma.user.findMany({
    where,
    take: limit,
    orderBy: [{ fullNameAr: "asc" }, { email: "asc" }],
    select: {
      id: true,
      fullNameAr: true,
      fullNameEn: true,
      email: true,
      entity: true,
      department: true,
    },
  });

  return rows.map((r) => ({
    id: r.id,
    name: r.fullNameAr?.trim() || r.fullNameEn?.trim() || r.email,
    email: r.email,
    entity: r.entity,
    department: r.department,
  }));
}
