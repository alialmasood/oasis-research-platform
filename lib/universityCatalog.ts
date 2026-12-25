import { prisma } from "@/lib/db";
import { DEPARTMENTS_BY_ENTITY, ENTITIES, isBranchUnit } from "@/lib/entities";
import {
  catalogFromStatic,
  inferEntityKind,
  isBranchOnlyEntityName,
  toCatalog,
  type UniversityCatalog,
  type UniversityCatalogKind,
  type UniversityCatalogUnitKind,
} from "@/lib/universityCatalogShared";

export type {
  UniversityCatalog,
  UniversityCatalogEntity,
  UniversityCatalogKind,
  UniversityCatalogUnit,
  UniversityCatalogUnitKind,
} from "@/lib/universityCatalogShared";
export {
  catalogFromStatic,
  structureCountsFromCatalog,
} from "@/lib/universityCatalogShared";

function toPrismaEntityKind(kind: UniversityCatalogKind) {
  if (kind === "college") return "COLLEGE" as const;
  if (kind === "center") return "CENTER" as const;
  return "OTHER" as const;
}

function fromPrismaEntityKind(kind: "COLLEGE" | "CENTER" | "OTHER"): UniversityCatalogKind {
  if (kind === "COLLEGE") return "college";
  if (kind === "CENTER") return "center";
  return "other";
}

function toPrismaUnitKind(kind: UniversityCatalogUnitKind) {
  return kind === "branch" ? ("BRANCH" as const) : ("DEPARTMENT" as const);
}

function fromPrismaUnitKind(kind: "DEPARTMENT" | "BRANCH"): UniversityCatalogUnitKind {
  return kind === "BRANCH" ? "branch" : "department";
}

export async function ensureUniversityCatalogSeeded(): Promise<void> {
  const count = await prisma.universityEntity.count();
  if (count > 0) return;

  for (const [index, name] of ENTITIES.entries()) {
    const entity = await prisma.universityEntity.create({
      data: {
        name,
        kind: toPrismaEntityKind(inferEntityKind(name)),
        branchOnly: isBranchOnlyEntityName(name),
        sortOrder: index,
      },
    });
    const units = DEPARTMENTS_BY_ENTITY[name] ?? [];
    if (units.length === 0) continue;
    await prisma.universityUnit.createMany({
      data: units.map((unitName, unitIndex) => ({
        entityId: entity.id,
        name: unitName,
        kind: toPrismaUnitKind(isBranchUnit(unitName, name) ? "branch" : "department"),
        sortOrder: unitIndex,
      })),
    });
  }
}

export async function loadUniversityCatalog(): Promise<UniversityCatalog> {
  try {
    await ensureUniversityCatalogSeeded();
    const rows = await prisma.universityEntity.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: {
        units: { orderBy: [{ sortOrder: "asc" }, { name: "asc" }] },
      },
    });
    if (rows.length === 0) return catalogFromStatic();
    return toCatalog(
      rows.map((row) => ({
        id: row.id,
        name: row.name,
        kind: fromPrismaEntityKind(row.kind),
        branchOnly: row.branchOnly,
        sortOrder: row.sortOrder,
        units: row.units.map((unit) => ({
          id: unit.id,
          name: unit.name,
          kind: fromPrismaUnitKind(unit.kind),
          sortOrder: unit.sortOrder,
        })),
      }))
    );
  } catch (error) {
    console.error("[university-catalog] load failed, using static catalog", error);
    return catalogFromStatic();
  }
}

function cleanName(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

export function isUniqueConstraintError(error: unknown): boolean {
  return Boolean(
    error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code?: string }).code === "P2002"
  );
}

export async function createUniversityEntity(input: {
  name: string;
  kind: UniversityCatalogKind;
  branchOnly?: boolean;
}) {
  const name = cleanName(input.name);
  if (!name) throw new Error("اسم التشكيل مطلوب");
  const existing = await prisma.universityEntity.findUnique({ where: { name } });
  if (existing) throw new Error("اسم التشكيل مستخدم مسبقاً");
  const last = await prisma.universityEntity.findFirst({
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });
  return prisma.universityEntity.create({
    data: {
      name,
      kind: toPrismaEntityKind(input.kind),
      branchOnly: Boolean(input.branchOnly),
      sortOrder: (last?.sortOrder ?? -1) + 1,
    },
  });
}

export async function updateUniversityEntity(
  id: string,
  input: { name: string; kind: UniversityCatalogKind; branchOnly?: boolean }
) {
  const current = await prisma.universityEntity.findUnique({ where: { id } });
  if (!current) throw new Error("التشكيل غير موجود");
  const name = cleanName(input.name);
  if (!name) throw new Error("اسم التشكيل مطلوب");
  if (name !== current.name) {
    const existing = await prisma.universityEntity.findUnique({ where: { name } });
    if (existing) throw new Error("اسم التشكيل مستخدم مسبقاً");
  }

  const updated = await prisma.universityEntity.update({
    where: { id },
    data: {
      name,
      kind: toPrismaEntityKind(input.kind),
      branchOnly: Boolean(input.branchOnly),
    },
  });

  if (current.name !== name) {
    await prisma.user.updateMany({
      where: { entity: current.name },
      data: { entity: name },
    });
  }
  return updated;
}

export async function deleteUniversityEntity(id: string) {
  const current = await prisma.universityEntity.findUnique({ where: { id } });
  if (!current) throw new Error("التشكيل غير موجود");
  const assigned = await prisma.user.count({ where: { entity: current.name } });
  if (assigned > 0) {
    throw new Error("لا يمكن حذف التشكيل لوجود باحثين مرتبطين به");
  }
  await prisma.universityEntity.delete({ where: { id } });
}

export async function createUniversityUnit(input: {
  entityId: string;
  name: string;
  kind: UniversityCatalogUnitKind;
}) {
  const entity = await prisma.universityEntity.findUnique({ where: { id: input.entityId } });
  if (!entity) throw new Error("التشكيل غير موجود");
  const name = cleanName(input.name);
  if (!name) throw new Error("اسم القسم أو الفرع مطلوب");
  const existing = await prisma.universityUnit.findUnique({
    where: { entityId_name: { entityId: entity.id, name } },
  });
  if (existing) throw new Error("اسم القسم أو الفرع مستخدم مسبقاً في هذا التشكيل");
  const last = await prisma.universityUnit.findFirst({
    where: { entityId: entity.id },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });
  return prisma.universityUnit.create({
    data: {
      entityId: entity.id,
      name,
      kind: toPrismaUnitKind(entity.branchOnly ? "branch" : input.kind),
      sortOrder: (last?.sortOrder ?? -1) + 1,
    },
  });
}

export async function updateUniversityUnit(
  id: string,
  input: { name: string; kind: UniversityCatalogUnitKind }
) {
  const current = await prisma.universityUnit.findUnique({
    where: { id },
    include: { entity: true },
  });
  if (!current) throw new Error("القسم أو الفرع غير موجود");
  const name = cleanName(input.name);
  if (!name) throw new Error("اسم القسم أو الفرع مطلوب");
  if (name !== current.name) {
    const existing = await prisma.universityUnit.findUnique({
      where: { entityId_name: { entityId: current.entityId, name } },
    });
    if (existing) throw new Error("اسم القسم أو الفرع مستخدم مسبقاً في هذا التشكيل");
  }

  const updated = await prisma.universityUnit.update({
    where: { id },
    data: {
      name,
      kind: toPrismaUnitKind(current.entity.branchOnly ? "branch" : input.kind),
    },
  });

  if (current.name !== name) {
    await prisma.user.updateMany({
      where: { entity: current.entity.name, department: current.name },
      data: { department: name },
    });
  }
  return updated;
}

export async function deleteUniversityUnit(id: string) {
  const current = await prisma.universityUnit.findUnique({
    where: { id },
    include: { entity: true },
  });
  if (!current) throw new Error("القسم أو الفرع غير موجود");
  const assigned = await prisma.user.count({
    where: { entity: current.entity.name, department: current.name },
  });
  if (assigned > 0) {
    throw new Error("لا يمكن حذف القسم أو الفرع لوجود باحثين مرتبطين به");
  }
  await prisma.universityUnit.delete({ where: { id } });
}
