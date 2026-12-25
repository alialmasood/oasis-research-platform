import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { writeAuditLog } from "@/lib/superAdmin/audit";
import { resolvePublicUrl } from "@/lib/utils";
import type { AcademicDegreeType, Prisma } from "@prisma/client";
import { DEPARTMENTS_BY_ENTITY } from "@/lib/entities";
import { loadUniversityCatalog } from "@/lib/universityCatalog";
import { applyFacultyMemoryFilters, presentDegreeTypes } from "@/lib/admin/facultySearch";
import {
  DEGREE_LABELS,
  FACULTY_PAGE_SIZE,
  type FacultyDegreeType,
  type FacultyListFilters,
  type FacultyMember,
  type FacultyMemberDetail,
  type EntityUnitOverview,
  type EntityUnitMemberPreview,
  type FacultyPageData,
  type FacultyShowcaseItem,
  type FacultyStats,
} from "./facultyTypes";

const DEGREE_RANK: Record<AcademicDegreeType, number> = {
  DIPLOMA: 1,
  BACHELORS: 2,
  HIGHER_DIPLOMA: 3,
  MASTERS: 4,
  BOARD: 5,
  PHD: 6,
};

const GENDER_LABELS: Record<string, string> = {
  MALE: "ذكر",
  FEMALE: "أنثى",
  OTHER: "آخر",
};

/** تدريسيون فقط — يستبعد حسابات الإدارة وحسابات التشكيل */
export const FACULTY_BASE_WHERE: Prisma.UserWhereInput = {
  role: "RESEARCHER",
  NOT: {
    userRoles: {
      some: { role: { name: { in: ["ADMIN", "ENTITY_MANAGER"] } } },
    },
  },
};

const BASE_WHERE = FACULTY_BASE_WHERE;

const USER_LIST_SELECT = {
  id: true,
  email: true,
  fullNameAr: true,
  fullNameEn: true,
  phone: true,
  academicTitle: true,
  entity: true,
  department: true,
  generalSpecialization: true,
  specificSpecialization: true,
  employeeNumber: true,
  appointmentYear: true,
  isActive: true,
  researcherProfile: {
    select: { avatarUrl: true, avatarData: true },
  },
  profileCv: {
    select: { gender: true },
  },
  academicDegrees: {
    select: { degree: true },
  },
} as const;

const USER_COMPLETION_SELECT = {
  id: true,
  fullNameAr: true,
  fullNameEn: true,
  academicTitle: true,
  phone: true,
  entity: true,
  department: true,
  generalSpecialization: true,
  specificSpecialization: true,
  employeeNumber: true,
  appointmentYear: true,
} as const;

const LIST_ORDER: Prisma.UserOrderByWithRelationInput[] = [
  { entity: "asc" },
  { fullNameAr: "asc" },
  { fullNameEn: "asc" },
];

type UserListRow = Prisma.UserGetPayload<{ select: typeof USER_LIST_SELECT }>;
type UserCompletionRow = Prisma.UserGetPayload<{ select: typeof USER_COMPLETION_SELECT }>;

function getDisplayName(fullNameAr: string | null, fullNameEn: string | null): string {
  return fullNameAr?.trim() || fullNameEn?.trim() || "—";
}

function getHighestDegree(
  degrees: { degree: AcademicDegreeType }[]
): { type: AcademicDegreeType | null; label: string | null } {
  if (degrees.length === 0) return { type: null, label: null };

  const highest = degrees.reduce((best, current) =>
    DEGREE_RANK[current.degree] > DEGREE_RANK[best.degree] ? current : best
  );

  return { type: highest.degree, label: DEGREE_LABELS[highest.degree] };
}

function calcProfileCompletePercent(
  user: UserCompletionRow,
  departmentsByEntity: Record<string, string[]> = DEPARTMENTS_BY_ENTITY
): number {
  const hasName = !!(user.fullNameAr?.trim() || user.fullNameEn?.trim());
  const basicComplete = hasName && !!user.academicTitle && !!user.phone;

  const departments = user.entity ? departmentsByEntity[user.entity] ?? [] : [];
  const departmentOk =
    !!user.entity &&
    (departments.length === 0 ? true : !!user.department) &&
    !!user.generalSpecialization &&
    !!user.specificSpecialization;
  const academicComplete = departmentOk;

  const adminComplete = !!user.employeeNumber && user.appointmentYear != null;

  const completedSections = [basicComplete, academicComplete, adminComplete].filter(Boolean).length;
  return Math.round((completedSections / 3) * 100);
}

function mapUserToFacultyMember(
  user: UserListRow,
  departmentsByEntity: Record<string, string[]> = DEPARTMENTS_BY_ENTITY
): FacultyMember {
  const { type: highestDegreeType, label: highestDegree } = getHighestDegree(user.academicDegrees);
  const avatarUrl = user.researcherProfile?.avatarData
    ? `/api/avatar/${user.id}`
    : resolvePublicUrl(user.researcherProfile?.avatarUrl);

  return {
    id: user.id,
    fullNameAr: user.fullNameAr,
    fullNameEn: user.fullNameEn,
    displayName: getDisplayName(user.fullNameAr, user.fullNameEn),
    email: user.email,
    phone: user.phone,
    academicTitle: user.academicTitle,
    entity: user.entity,
    department: user.department,
    generalSpecialization: user.generalSpecialization,
    specificSpecialization: user.specificSpecialization,
    employeeNumber: user.employeeNumber,
    appointmentYear: user.appointmentYear,
    gender: user.profileCv?.gender
      ? (GENDER_LABELS[user.profileCv.gender] ?? user.profileCv.gender)
      : null,
    avatarUrl,
    highestDegree,
    highestDegreeType,
    degreesCount: user.academicDegrees.length,
    profileCompletePercent: calcProfileCompletePercent(user, departmentsByEntity),
    isActive: user.isActive,
    privateNoticeCount: 0,
  };
}

async function attachPrivateNoticeCounts(faculty: FacultyMember[]): Promise<FacultyMember[]> {
  if (faculty.length === 0) return faculty;
  const groups = await prisma.notification.groupBy({
    by: ["userId"],
    where: {
      type: "ADMIN_PRIVATE",
      userId: { in: faculty.map((member) => member.id) },
    },
    _count: { _all: true },
  });
  const counts = new Map(groups.map((group) => [group.userId, group._count._all]));
  return faculty.map((member) => ({
    ...member,
    privateNoticeCount: counts.get(member.id) ?? 0,
  }));
}

function buildHighestDegreeWhere(degree: FacultyDegreeType): Prisma.UserWhereInput {
  const higher = (Object.entries(DEGREE_RANK) as [AcademicDegreeType, number][])
    .filter(([, rank]) => rank > DEGREE_RANK[degree])
    .map(([d]) => d);

  return {
    academicDegrees: { some: { degree } },
    ...(higher.length > 0
      ? { NOT: { academicDegrees: { some: { degree: { in: higher } } } } }
      : {}),
  };
}

function buildListWhere(filters: FacultyListFilters): Prisma.UserWhereInput {
  const conditions: Prisma.UserWhereInput[] = [BASE_WHERE];

  if (filters.entity) conditions.push({ entity: filters.entity });
  if (filters.department) conditions.push({ department: filters.department });

  if (filters.degree && filters.degree in DEGREE_LABELS) {
    conditions.push(buildHighestDegreeWhere(filters.degree as FacultyDegreeType));
  }

  return conditions.length === 1 ? conditions[0] : { AND: conditions };
}

export async function getFacultyStats(scopeEntity?: string): Promise<FacultyStats> {
  const where: Prisma.UserWhereInput = scopeEntity
    ? { AND: [BASE_WHERE, { entity: scopeEntity }] }
    : BASE_WHERE;
  const [totalFaculty, totalDegrees, phdHolders, mastersOrPhd, entitiesRows, departmentsRows, completionRows] =
    await Promise.all([
      prisma.user.count({ where }),
      prisma.academicDegree.count({ where: { user: where } }),
      prisma.user.count({
        where: { ...where, ...buildHighestDegreeWhere("PHD") },
      }),
      prisma.user.count({
        where: {
          AND: [
            where,
            {
              OR: [
                buildHighestDegreeWhere("MASTERS"),
                buildHighestDegreeWhere("PHD"),
              ],
            },
          ],
        },
      }),
      prisma.user.findMany({
        where: { ...where, entity: { not: null } },
        select: { entity: true },
        distinct: ["entity"],
      }),
      prisma.user.findMany({
        where: { ...where, department: { not: null } },
        select: { department: true },
        distinct: ["department"],
      }),
      prisma.user.findMany({
        where,
        select: USER_COMPLETION_SELECT,
      }),
    ]);

  const departmentsByEntity = (await loadUniversityCatalog()).departmentsByEntity;
  const completeProfiles = completionRows.filter(
    (u) => calcProfileCompletePercent(u, departmentsByEntity) === 100
  ).length;
  const withAcademicDegrees = await prisma.user.count({
    where: { ...where, academicDegrees: { some: {} } },
  });

  return {
    totalFaculty,
    totalDegrees,
    phdHolders,
    mastersHolders: mastersOrPhd,
    entitiesCount: entitiesRows.length,
    departmentsCount: departmentsRows.length,
    completeProfiles,
    incompleteProfiles: totalFaculty - completeProfiles,
    withAcademicDegrees,
  };
}

async function getFilterOptions(entityFilter: string, departmentFilter: string) {
  const [entitiesRows, departmentsRows, degreeRows] = await Promise.all([
    prisma.user.findMany({
      where: { ...BASE_WHERE, entity: { not: null } },
      select: { entity: true },
      distinct: ["entity"],
      orderBy: { entity: "asc" },
    }),
    prisma.user.findMany({
      where: {
        ...BASE_WHERE,
        department: { not: null },
        ...(entityFilter ? { entity: entityFilter } : {}),
      },
      select: { department: true },
      distinct: ["department"],
      orderBy: { department: "asc" },
    }),
    prisma.user.findMany({
      where: {
        ...BASE_WHERE,
        academicDegrees: { some: {} },
        ...(entityFilter ? { entity: entityFilter } : {}),
        ...(departmentFilter ? { department: departmentFilter } : {}),
      },
      select: { academicDegrees: { select: { degree: true } } },
    }),
  ]);

  const degrees = presentDegreeTypes(
    degreeRows.map((row) => getHighestDegree(row.academicDegrees).type)
  );
  const catalog = await loadUniversityCatalog();
  const fromUsers = entitiesRows
    .map((row) => row.entity?.trim() ?? "")
    .filter((name) => name.length > 0);
  const fromDepartments = departmentsRows
    .map((row) => row.department?.trim() ?? "")
    .filter((name) => name.length > 0);
  const catalogDepartments = entityFilter
    ? catalog.departmentsByEntity[entityFilter] ?? []
    : [];

  return {
    entities: [
      ...catalog.names,
      ...fromUsers.filter((name) => !catalog.names.includes(name)),
    ],
    departments: [
      ...catalogDepartments,
      ...fromDepartments.filter((name) => !catalogDepartments.includes(name)),
    ],
    degrees,
  };
}

async function getPaginatedFaculty(
  where: Prisma.UserWhereInput,
  filters: FacultyListFilters
): Promise<{ faculty: FacultyMember[]; totalCount: number }> {
  const departmentsByEntity = (await loadUniversityCatalog()).departmentsByEntity;
  const pageSize = filters.pageSize || FACULTY_PAGE_SIZE;
  const page = filters.page;
  const skip = (page - 1) * pageSize;

  const needsMemoryFilter =
    filters.search.trim() !== "" ||
    filters.completion === "complete" ||
    filters.completion === "incomplete";

  if (needsMemoryFilter) {
    const candidates = await prisma.user.findMany({
      where,
      select: USER_LIST_SELECT,
      orderBy: LIST_ORDER,
    });
    const filtered = applyFacultyMemoryFilters(
      candidates.map((user) => mapUserToFacultyMember(user, departmentsByEntity)),
      filters
    );
    const totalCount = filtered.length;
    const faculty = filtered.slice(skip, skip + pageSize);
    return { faculty, totalCount };
  }

  const [totalCount, users] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      select: USER_LIST_SELECT,
      orderBy: LIST_ORDER,
      skip,
      take: pageSize,
    }),
  ]);

  return {
    faculty: users.map((user) => mapUserToFacultyMember(user, departmentsByEntity)),
    totalCount,
  };
}

const SHOWCASE_PHOTO_WHERE: Prisma.ResearcherProfileWhereInput = {
  OR: [
    { avatarData: { not: null } },
    {
      AND: [{ avatarUrl: { not: null } }, { NOT: { avatarUrl: "" } }],
    },
  ],
};

/** كل من لديه صورة شخصية ضمن نطاق التصفية، بلا حد عددي وبدون تحميل ملف الصورة. */
async function getFacultyShowcaseStrip(scope: {
  entity: string;
  department: string;
}): Promise<FacultyShowcaseItem[]> {
  const rows = await prisma.user.findMany({
    where: {
      ...BASE_WHERE,
      ...(scope.entity ? { entity: scope.entity } : {}),
      ...(scope.department ? { department: scope.department } : {}),
      researcherProfile: SHOWCASE_PHOTO_WHERE,
    },
    select: {
      id: true,
      fullNameAr: true,
      fullNameEn: true,
      entity: true,
      researcherProfile: { select: { avatarUrl: true } },
    },
    orderBy: [{ fullNameAr: "asc" }, { fullNameEn: "asc" }],
  });

  if (rows.length === 0) return [];

  const withBytes = await prisma.user.findMany({
    where: {
      id: { in: rows.map((row) => row.id) },
      researcherProfile: { avatarData: { not: null } },
    },
    select: { id: true },
  });
  const byteIds = new Set(withBytes.map((row) => row.id));

  return rows.flatMap((user) => {
    const avatarUrl = byteIds.has(user.id)
      ? `/api/avatar/${user.id}`
      : resolvePublicUrl(user.researcherProfile?.avatarUrl);
    if (!avatarUrl) return [];
    return [
      {
        id: user.id,
        displayName: getDisplayName(user.fullNameAr, user.fullNameEn),
        entity: user.entity,
        avatarUrl,
      },
    ];
  });
}

export async function getFacultyPageData(
  filters: FacultyListFilters,
  scopeEntity?: string
): Promise<FacultyPageData> {
  const pageSize = filters.pageSize || FACULTY_PAGE_SIZE;
  let page = Math.max(1, filters.page);

  const normalizedFilters: FacultyListFilters = {
    ...filters,
    entity: scopeEntity || filters.entity,
    page,
    pageSize,
  };

  const where = buildListWhere(normalizedFilters);

  let { faculty, totalCount } = await getPaginatedFaculty(where, normalizedFilters);
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  if (page > totalPages && totalCount > 0) {
    page = totalPages;
    normalizedFilters.page = page;
    ({ faculty, totalCount } = await getPaginatedFaculty(where, normalizedFilters));
  }

  faculty = await attachPrivateNoticeCounts(faculty);

  const [stats, filterOptions, showcase] = await Promise.all([
    getFacultyStats(scopeEntity),
    getFilterOptions(normalizedFilters.entity, normalizedFilters.department),
    getFacultyShowcaseStrip({
      entity: normalizedFilters.entity,
      department: normalizedFilters.department,
    }),
  ]);

  return {
    faculty,
    stats,
    showcase,
    entities: filterOptions.entities,
    departments: filterOptions.departments,
    degrees: filterOptions.degrees,
    pagination: {
      page,
      pageSize,
      totalCount,
      totalPages,
      rowOffset: (page - 1) * pageSize,
    },
    filters: { ...normalizedFilters, page },
  };
}

export async function listFacultyRegistrationCounts(): Promise<
  { entity: string | null; department: string | null; count: number }[]
> {
  const rows = await prisma.user.groupBy({
    by: ["entity", "department"],
    where: FACULTY_BASE_WHERE,
    _count: { _all: true },
  });
  return rows.map((row) => ({
    entity: row.entity,
    department: row.department,
    count: row._count._all,
  }));
}

export async function listFacultyForExport(filters: FacultyListFilters): Promise<FacultyMember[]> {
  const users = await prisma.user.findMany({
    where: buildListWhere(filters),
    select: USER_LIST_SELECT,
    orderBy: LIST_ORDER,
  });

  const departmentsByEntity = (await loadUniversityCatalog()).departmentsByEntity;
  return applyFacultyMemoryFilters(
    users.map((user) => mapUserToFacultyMember(user, departmentsByEntity)),
    filters
  );
}

export async function getFacultyMemberById(
  userId: string,
  scopeEntity?: string
): Promise<FacultyMemberDetail | null> {
  const user = await prisma.user.findFirst({
    where: {
      id: userId,
      ...FACULTY_BASE_WHERE,
      ...(scopeEntity ? { entity: scopeEntity } : {}),
    },
    select: {
      id: true,
      email: true,
      fullNameAr: true,
      fullNameEn: true,
      phone: true,
      academicTitle: true,
      entity: true,
      department: true,
      generalSpecialization: true,
      specificSpecialization: true,
      employeeNumber: true,
      appointmentYear: true,
      isActive: true,
      researcherProfile: {
        select: { avatarUrl: true, avatarData: true },
      },
      profileCv: {
        select: { gender: true, dateOfBirth: true },
      },
      academicDegrees: {
        select: {
          id: true,
          degree: true,
          graduationYear: true,
          majorGeneral: true,
          majorSpecific: true,
          university: true,
          country: true,
        },
        orderBy: { graduationYear: "desc" },
      },
    },
  });

  if (!user) return null;

  const departmentsByEntity = (await loadUniversityCatalog()).departmentsByEntity;
  const { type: highestDegreeType, label: highestDegree } = getHighestDegree(user.academicDegrees);
  const avatarUrl = user.researcherProfile?.avatarData
    ? `/api/avatar/${user.id}`
    : resolvePublicUrl(user.researcherProfile?.avatarUrl);

  const dateOfBirth = user.profileCv?.dateOfBirth
    ? user.profileCv.dateOfBirth.toLocaleDateString("ar-IQ", {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : null;

  return {
    id: user.id,
    fullNameAr: user.fullNameAr,
    fullNameEn: user.fullNameEn,
    displayName: getDisplayName(user.fullNameAr, user.fullNameEn),
    email: user.email,
    phone: user.phone,
    academicTitle: user.academicTitle,
    entity: user.entity,
    department: user.department,
    generalSpecialization: user.generalSpecialization,
    specificSpecialization: user.specificSpecialization,
    employeeNumber: user.employeeNumber,
    appointmentYear: user.appointmentYear,
    gender: user.profileCv?.gender
      ? (GENDER_LABELS[user.profileCv.gender] ?? user.profileCv.gender)
      : null,
    avatarUrl,
    highestDegree,
    highestDegreeType,
    degreesCount: user.academicDegrees.length,
    profileCompletePercent: calcProfileCompletePercent(
      user,
      departmentsByEntity
    ),
    isActive: user.isActive,
    privateNoticeCount: 0,
    dateOfBirth,
    degrees: user.academicDegrees.map((d) => ({
      id: d.id,
      degreeLabel: DEGREE_LABELS[d.degree],
      graduationYear: d.graduationYear,
      majorGeneral: d.majorGeneral,
      majorSpecific: d.majorSpecific,
      university: d.university,
      country: d.country,
    })),
  };
}

export async function getEntityUnitOverview(params: {
  entity: string;
  unitName: string;
  unitKind: "department" | "branch";
}): Promise<EntityUnitOverview> {
  const entity = params.entity.trim();
  const unitName = params.unitName.trim();

  const users = await prisma.user.findMany({
    where: {
      ...BASE_WHERE,
      isActive: true,
      entity,
      department: unitName,
    },
    select: {
      id: true,
      fullNameAr: true,
      fullNameEn: true,
      academicTitle: true,
      phone: true,
      entity: true,
      department: true,
      generalSpecialization: true,
      specificSpecialization: true,
      employeeNumber: true,
      appointmentYear: true,
      researcherProfile: {
        select: { avatarUrl: true, avatarData: true },
      },
      _count: {
        select: { research: true },
      },
    },
    orderBy: [{ fullNameAr: "asc" }, { fullNameEn: "asc" }],
  });

  const titleMap = new Map<string, number>();
  let completionSum = 0;
  const departmentsByEntity = (await loadUniversityCatalog()).departmentsByEntity;

  const researchers: EntityUnitMemberPreview[] = users.map((user) => {
    const title = user.academicTitle?.trim() || "بدون لقب";
    titleMap.set(title, (titleMap.get(title) ?? 0) + 1);

    const completion = calcProfileCompletePercent(user, departmentsByEntity);
    completionSum += completion;

    const avatarUrl = user.researcherProfile?.avatarData
      ? `/api/avatar/${user.id}`
      : resolvePublicUrl(user.researcherProfile?.avatarUrl);

    return {
      id: user.id,
      displayName: getDisplayName(user.fullNameAr, user.fullNameEn),
      academicTitle: user.academicTitle,
      avatarUrl,
      generalSpecialization: user.generalSpecialization,
      specificSpecialization: user.specificSpecialization,
      profileCompletePercent: completion,
      researchCount: user._count.research,
    };
  });

  const titleStats = [...titleMap.entries()]
    .map(([title, count]) => ({ title, count }))
    .sort((a, b) => b.count - a.count || a.title.localeCompare(b.title, "ar"));

  const ranked = [...researchers].sort((a, b) => {
    if (b.researchCount !== a.researchCount) return b.researchCount - a.researchCount;
    return b.profileCompletePercent - a.profileCompletePercent;
  });

  return {
    entity,
    unitName,
    unitKind: params.unitKind,
    professorsCount: researchers.length,
    distinctTitlesCount: titleStats.filter((t) => t.title !== "بدون لقب").length,
    titleStats,
    averageCompletionPercent:
      researchers.length === 0
        ? 0
        : Math.round(completionSum / researchers.length),
    topResearcher: ranked[0] ?? null,
    researchers: ranked.slice(0, 24),
  };
}

export async function deleteFacultyMember(
  targetId: string,
  actorId: string
): Promise<{ ok: true } | { error: string }> {
  if (targetId === actorId) {
    return { error: "لا يمكنك حذف حسابك الخاص" };
  }

  const target = await prisma.user.findUnique({
    where: { id: targetId },
    select: {
      id: true,
      role: true,
      userRoles: { select: { role: { select: { name: true } } } },
    },
  });

  if (!target) {
    return { error: "التدريسي غير موجود" };
  }

  if (target.role !== "RESEARCHER") {
    return { error: "لا يمكن حذف هذا الحساب" };
  }

  const isAdmin = target.userRoles.some((entry) => entry.role.name === "ADMIN");
  if (isAdmin) {
    return { error: "لا يمكن حذف حساب إداري" };
  }

  try {
    await prisma.user.delete({ where: { id: targetId } });
    return { ok: true };
  } catch {
    return { error: "فشل حذف الحساب من قاعدة البيانات" };
  }
}

export async function setFacultyMemberPassword(args: {
  targetId: string;
  actorId: string;
  actorEmail: string;
  password: string;
}): Promise<{ ok: true } | { error: string }> {
  const password = args.password;
  if (password.length < 8) {
    return { error: "كلمة المرور يجب أن تكون 8 أحرف على الأقل" };
  }
  if (password.length > 72) {
    return { error: "كلمة المرور طويلة جداً" };
  }

  const target = await prisma.user.findUnique({
    where: { id: args.targetId },
    select: {
      id: true,
      email: true,
      role: true,
      userRoles: { select: { role: { select: { name: true } } } },
    },
  });

  if (!target) {
    return { error: "التدريسي غير موجود" };
  }

  if (target.role !== "RESEARCHER") {
    return { error: "لا يمكن تغيير كلمة مرور هذا الحساب" };
  }

  const isAdmin = target.userRoles.some((entry) => entry.role.name === "ADMIN");
  if (isAdmin || target.id === args.actorId) {
    return { error: "لا يمكن تغيير كلمة مرور حساب إداري من هذه الصفحة" };
  }

  const passwordHash = await bcrypt.hash(password, 10);

  try {
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: target.id },
        data: {
          passwordHash,
          sessionVersion: { increment: 1 },
        },
      });
      await writeAuditLog(tx, {
        action: "FACULTY_PASSWORD_RESET",
        targetType: "USER",
        targetId: target.id,
        targetEmail: target.email,
        actorEmail: args.actorEmail,
        metadata: { sessionInvalidated: true },
      });
    });
    return { ok: true };
  } catch {
    return { error: "تعذّر حفظ كلمة المرور" };
  }
}
