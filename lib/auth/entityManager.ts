import { prisma } from "@/lib/db";
import { ENTITY_MANAGER_ROLE, isEntityAccountKind, type EntityAccountKind } from "@/lib/admin/entityAccountsShared";

export type EntityManagerSession = {
  id: string;
  email: string;
  fullName: string;
  entity: string;
  kind: EntityAccountKind;
  title: string;
};

export async function loadEntityManagerSession(userId: string): Promise<EntityManagerSession | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      fullNameAr: true,
      fullNameEn: true,
      entity: true,
      entityAccountKind: true,
      isActive: true,
      role: true,
      userRoles: { select: { role: { select: { name: true } } } },
    },
  });
  if (!user?.isActive) return null;
  const roles = new Set([user.role, ...user.userRoles.map((entry) => entry.role.name)]);
  if (!roles.has(ENTITY_MANAGER_ROLE)) return null;
  const entity = user.entity?.trim();
  if (!entity || !isEntityAccountKind(user.entityAccountKind)) return null;
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullNameAr?.trim() || user.fullNameEn?.trim() || user.email,
    entity,
    kind: user.entityAccountKind,
    title: user.entityAccountKind === "DEAN" ? "عميد الكلية" : "مدير المركز",
  };
}
