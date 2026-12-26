import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { loadUniversityCatalog } from "@/lib/universityCatalog";
import {
  ENTITY_ACCOUNT_KIND_LABEL,
  ENTITY_MANAGER_ROLE,
  generateEasyPassword,
  isEntityAccountKind,
  isValidUsername,
  kindForEntityCatalog,
  normalizeUsername,
  suggestUsername,
  type CreatedEntityAccount,
  type EntityAccountKind,
} from "@/lib/admin/entityAccountsShared";

export type { CreatedEntityAccount };

export type EntityAccountRow = {
  entity: string;
  catalogKind: "college" | "center" | "other";
  accountKind: EntityAccountKind;
  accountKindLabel: string;
  userId: string | null;
  username: string | null;
  displayName: string | null;
  isActive: boolean | null;
};

async function ensureEntityManagerRole() {
  return prisma.role.upsert({
    where: { name: ENTITY_MANAGER_ROLE },
    update: {},
    create: {
      name: ENTITY_MANAGER_ROLE,
      description: "عميد كلية أو مدير مركز",
    },
  });
}

function displayNameFor(kind: EntityAccountKind, entity: string): string {
  return kind === "DEAN" ? `عميد ${entity}` : `مدير ${entity}`;
}

export async function listEntityAccounts(): Promise<EntityAccountRow[]> {
  const [catalog, users] = await Promise.all([
    loadUniversityCatalog(),
    prisma.user.findMany({
      where: {
        OR: [{ role: ENTITY_MANAGER_ROLE }, { userRoles: { some: { role: { name: ENTITY_MANAGER_ROLE } } } }],
      },
      select: {
        id: true,
        email: true,
        fullNameAr: true,
        entity: true,
        entityAccountKind: true,
        isActive: true,
      },
    }),
  ]);

  const byEntity = new Map(users.filter((user) => user.entity).map((user) => [user.entity!, user]));

  return catalog.entities
    .filter((entity) => entity.kind === "college" || entity.kind === "center")
    .map((entity) => {
      const accountKind = kindForEntityCatalog(entity.kind);
      const user = byEntity.get(entity.name);
      return {
        entity: entity.name,
        catalogKind: entity.kind,
        accountKind: isEntityAccountKind(user?.entityAccountKind) ? user.entityAccountKind : accountKind,
        accountKindLabel: ENTITY_ACCOUNT_KIND_LABEL[
          isEntityAccountKind(user?.entityAccountKind) ? user.entityAccountKind : accountKind
        ],
        userId: user?.id ?? null,
        username: user?.email ?? null,
        displayName: user?.fullNameAr ?? null,
        isActive: user?.isActive ?? null,
      };
    });
}

async function assertUsernameAvailable(username: string, exceptUserId?: string) {
  const existing = await prisma.user.findFirst({
    where: {
      email: { equals: username, mode: "insensitive" },
      ...(exceptUserId ? { id: { not: exceptUserId } } : {}),
    },
    select: { id: true },
  });
  if (existing) throw new Error("اسم المستخدم مستخدم مسبقاً");
}

async function assertEntityAvailable(entity: string, exceptUserId?: string) {
  const existing = await prisma.user.findFirst({
    where: {
      entity,
      OR: [{ role: ENTITY_MANAGER_ROLE }, { userRoles: { some: { role: { name: ENTITY_MANAGER_ROLE } } } }],
      ...(exceptUserId ? { id: { not: exceptUserId } } : {}),
    },
    select: { id: true },
  });
  if (existing) throw new Error("يوجد حساب مسبقاً لهذا التشكيل");
}

export async function createEntityAccount(input: {
  entity: string;
  username: string;
  password: string;
}): Promise<CreatedEntityAccount> {
  const catalog = await loadUniversityCatalog();
  const entity = catalog.entities.find((item) => item.name === input.entity);
  if (!entity || (entity.kind !== "college" && entity.kind !== "center")) {
    throw new Error("التشكيل غير صالح لإنشاء حساب عميد أو مدير مركز");
  }

  const username = normalizeUsername(input.username);
  if (!isValidUsername(username)) {
    throw new Error("اسم المستخدم يجب أن يكون من 3 إلى 40 حرفاً لاتينياً أو رقماً");
  }
  if (input.password.length < 8) throw new Error("كلمة المرور يجب أن تكون 8 أحرف على الأقل");
  if (input.password.length > 72) throw new Error("كلمة المرور طويلة جداً");

  await assertUsernameAvailable(username);
  await assertEntityAvailable(entity.name);

  const kind = kindForEntityCatalog(entity.kind);
  const role = await ensureEntityManagerRole();
  const displayName = displayNameFor(kind, entity.name);
  const passwordHash = await bcrypt.hash(input.password, 10);

  await prisma.user.create({
    data: {
      email: username,
      passwordHash,
      fullNameAr: displayName,
      entity: entity.name,
      role: ENTITY_MANAGER_ROLE,
      entityAccountKind: kind,
      isActive: true,
      userRoles: { create: { roleId: role.id } },
    },
  });

  return { entity: entity.name, username, password: input.password, kind, displayName };
}

export async function createEntityAccountsBatch(): Promise<CreatedEntityAccount[]> {
  const rows = await listEntityAccounts();
  const pending = rows.filter((row) => !row.userId);
  const created: CreatedEntityAccount[] = [];
  const used = new Set(
    (
      await prisma.user.findMany({
        select: { email: true },
      })
    ).map((user) => user.email.toLowerCase())
  );

  let deanIndex = 1;
  let centerIndex = 1;
  for (const row of pending) {
    let username = "";
    for (let attempt = 0; attempt < 200; attempt += 1) {
      const index = row.accountKind === "DEAN" ? deanIndex : centerIndex;
      const candidate = suggestUsername(row.accountKind, index + attempt);
      if (!used.has(candidate)) {
        username = candidate;
        break;
      }
    }
    if (!username) throw new Error(`تعذر توليد اسم مستخدم لـ ${row.entity}`);
    if (row.accountKind === "DEAN") deanIndex += 1;
    else centerIndex += 1;
    used.add(username);
    const password = generateEasyPassword(8);
    created.push(
      await createEntityAccount({
        entity: row.entity,
        username,
        password,
      })
    );
  }
  return created;
}

export async function setEntityAccountPassword(userId: string, password: string): Promise<void> {
  if (password.length < 8) throw new Error("كلمة المرور يجب أن تكون 8 أحرف على الأقل");
  if (password.length > 72) throw new Error("كلمة المرور طويلة جداً");
  const user = await prisma.user.findFirst({
    where: {
      id: userId,
      OR: [{ role: ENTITY_MANAGER_ROLE }, { userRoles: { some: { role: { name: ENTITY_MANAGER_ROLE } } } }],
    },
    select: { id: true },
  });
  if (!user) throw new Error("حساب التشكيل غير موجود");
  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await bcrypt.hash(password, 10),
      sessionVersion: { increment: 1 },
    },
  });
}

export async function setEntityAccountActive(userId: string, isActive: boolean): Promise<void> {
  const user = await prisma.user.findFirst({
    where: {
      id: userId,
      OR: [{ role: ENTITY_MANAGER_ROLE }, { userRoles: { some: { role: { name: ENTITY_MANAGER_ROLE } } } }],
    },
    select: { id: true },
  });
  if (!user) throw new Error("حساب التشكيل غير موجود");
  await prisma.user.update({
    where: { id: user.id },
    data: {
      isActive,
      sessionVersion: { increment: 1 },
    },
  });
}

export async function deleteEntityAccount(userId: string): Promise<void> {
  const user = await prisma.user.findFirst({
    where: {
      id: userId,
      OR: [{ role: ENTITY_MANAGER_ROLE }, { userRoles: { some: { role: { name: ENTITY_MANAGER_ROLE } } } }],
    },
    select: {
      id: true,
      role: true,
      userRoles: { select: { role: { select: { name: true } } } },
    },
  });
  if (!user) throw new Error("حساب التشكيل غير موجود");
  const roles = new Set([user.role, ...user.userRoles.map((entry) => entry.role.name)]);
  if (roles.has("ADMIN") || roles.has("RESEARCHER")) {
    throw new Error("لا يمكن حذف هذا الحساب");
  }
  await prisma.user.delete({ where: { id: user.id } });
}
