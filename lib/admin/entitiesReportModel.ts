import {
  DEPARTMENTS_BY_ENTITY,
  ENTITIES,
  getUniversityStructureCounts,
  isBranchUnit,
  isCenterEntity,
  isCollegeEntity,
} from "@/lib/entities";
import type { UniversityCatalog } from "@/lib/universityCatalogShared";

export type EntityKind = "college" | "center" | "other" | "external";
export type UnitKind = "department" | "branch" | "unclassified";

export type EntitiesReportPerson = {
  name: string;
  academicTitle: string | null;
  isActive: boolean;
};

export type EntitiesReportUnit = {
  name: string;
  kind: UnitKind;
  researchers: EntitiesReportPerson[];
};

export type EntitiesReportGroup = {
  name: string;
  kind: EntityKind;
  units: EntitiesReportUnit[];
};

export type EntitiesReportRosterRow = {
  name: string;
  academicTitle: string | null;
  isActive: boolean;
  entity: string;
  entityKind: EntityKind;
  unit: string;
  unitKind: UnitKind;
};

export type EntitiesReport = {
  generatedAt: string;
  groups: EntitiesReportGroup[];
  roster: EntitiesReportRosterRow[];
  totals: {
    colleges: number;
    centers: number;
    others: number;
    departments: number;
    branches: number;
    researchers: number;
    activeResearchers: number;
  };
};

export type EntitiesReportSourceUser = {
  fullNameAr: string | null;
  fullNameEn: string | null;
  academicTitle: string | null;
  entity: string | null;
  department: string | null;
  isActive: boolean;
};

export const ENTITY_KIND_LABEL: Record<EntityKind, string> = {
  college: "كلية",
  center: "مركز",
  other: "تشكيل آخر",
  external: "خارج الدليل",
};

export const UNIT_KIND_LABEL: Record<UnitKind, string> = {
  department: "قسم",
  branch: "فرع",
  unclassified: "غير مصنّف",
};

export function normalizeOrgLabel(value: string | null | undefined): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

export function entityKindOf(name: string): EntityKind {
  if (isCollegeEntity(name)) return "college";
  if (isCenterEntity(name)) return "center";
  return "other";
}

function displayName(fullNameAr: string | null, fullNameEn: string | null): string {
  return fullNameAr?.trim() || fullNameEn?.trim() || "—";
}

function compareAr(a: string, b: string): number {
  return a.localeCompare(b, "ar");
}

function sortPeople(people: EntitiesReportPerson[]) {
  people.sort((a, b) => compareAr(a.name, b.name));
}

type Bucket = {
  name: string;
  kind: EntityKind;
  catalogUnits: EntitiesReportUnit[];
  unitIndex: Map<string, EntitiesReportUnit>;
  extra: Map<string, EntitiesReportUnit>;
};

function createCatalogBucket(
  name: string,
  departmentsByEntity: Record<string, string[]> = DEPARTMENTS_BY_ENTITY,
  unitKinds?: Record<string, "department" | "branch">,
  entityKind?: EntityKind
): Bucket {
  const departments: EntitiesReportUnit[] = [];
  const branches: EntitiesReportUnit[] = [];
  for (const raw of departmentsByEntity[name] ?? []) {
    const unitName = normalizeOrgLabel(raw);
    if (!unitName) continue;
    const storedKind = unitKinds?.[`${name}::${unitName}`];
    const unit: EntitiesReportUnit = {
      name: unitName,
      kind: storedKind ?? (isBranchUnit(unitName, name) ? "branch" : "department"),
      researchers: [],
    };
    if (unit.kind === "branch") branches.push(unit);
    else departments.push(unit);
  }
  const catalogUnits = [...departments, ...branches];
  return {
    name,
    kind: entityKind ?? entityKindOf(name),
    catalogUnits,
    unitIndex: new Map(catalogUnits.map((unit) => [normalizeOrgLabel(unit.name), unit])),
    extra: new Map(),
  };
}

function extraUnit(bucket: Bucket, department: string | null): EntitiesReportUnit {
  const label = normalizeOrgLabel(department) || "غير محدد";
  const existing = bucket.extra.get(label);
  if (existing) return existing;
  const unit: EntitiesReportUnit = {
    name: label,
    kind: "unclassified",
    researchers: [],
  };
  bucket.extra.set(label, unit);
  return unit;
}

export function countResearchers(group: EntitiesReportGroup): number {
  return group.units.reduce((sum, unit) => sum + unit.researchers.length, 0);
}

export function countActiveResearchers(group: EntitiesReportGroup): number {
  return group.units.reduce(
    (sum, unit) => sum + unit.researchers.filter((person) => person.isActive).length,
    0
  );
}

export function countUnits(group: EntitiesReportGroup, kind: "department" | "branch"): number {
  return group.units.filter((unit) => unit.kind === kind).length;
}

function toGroup(bucket: Bucket): EntitiesReportGroup {
  const extra = [...bucket.extra.values()].sort((a, b) => compareAr(a.name, b.name));
  const units = [...bucket.catalogUnits, ...extra];
  for (const unit of units) sortPeople(unit.researchers);
  return { name: bucket.name, kind: bucket.kind, units };
}

export function assembleEntitiesReport(
  users: EntitiesReportSourceUser[],
  generatedAt = new Date(),
  catalogInput?: UniversityCatalog
): EntitiesReport {
  const names = catalogInput?.names ?? ENTITIES;
  const departmentsByEntity = catalogInput?.departmentsByEntity ?? DEPARTMENTS_BY_ENTITY;
  const unitKinds: Record<string, "department" | "branch"> = {};
  if (catalogInput) {
    for (const entity of catalogInput.entities) {
      for (const unit of entity.units) {
        unitKinds[`${entity.name}::${unit.name}`] = unit.kind;
      }
    }
  }
  const entityKinds = new Map(
    (catalogInput?.entities ?? []).map((entity) => [entity.name, entity.kind] as const)
  );
  const catalog = names.map((name) =>
    createCatalogBucket(name, departmentsByEntity, unitKinds, entityKinds.get(name))
  );
  const catalogIndex = new Map(catalog.map((bucket) => [normalizeOrgLabel(bucket.name), bucket]));
  const external = new Map<string, Bucket>();

  const ensureExternal = (entity: string | null): Bucket => {
    const label = normalizeOrgLabel(entity) || "غير محدد";
    const existing = external.get(label);
    if (existing) return existing;
    const bucket: Bucket = {
      name: label,
      kind: "external",
      catalogUnits: [],
      unitIndex: new Map(),
      extra: new Map(),
    };
    external.set(label, bucket);
    return bucket;
  };

  for (const user of users) {
    const person: EntitiesReportPerson = {
      name: displayName(user.fullNameAr, user.fullNameEn),
      academicTitle: normalizeOrgLabel(user.academicTitle) || null,
      isActive: user.isActive,
    };
    const entityKey = normalizeOrgLabel(user.entity);
    const bucket = entityKey ? catalogIndex.get(entityKey) : undefined;
    const target = bucket ?? ensureExternal(user.entity);
    const departmentKey = normalizeOrgLabel(user.department);
    const unit = departmentKey ? target.unitIndex.get(departmentKey) : undefined;
    if (unit) unit.researchers.push(person);
    else extraUnit(target, user.department).researchers.push(person);
  }

  const externalGroups = [...external.values()]
    .sort((a, b) => {
      if (a.name === "غير محدد") return 1;
      if (b.name === "غير محدد") return -1;
      return compareAr(a.name, b.name);
    })
    .map(toGroup);

  const groups = [...catalog.map(toGroup), ...externalGroups];
  const roster: EntitiesReportRosterRow[] = [];
  for (const group of groups) {
    for (const unit of group.units) {
      for (const person of unit.researchers) {
        roster.push({
          name: person.name,
          academicTitle: person.academicTitle,
          isActive: person.isActive,
          entity: group.name,
          entityKind: group.kind,
          unit: unit.name,
          unitKind: unit.kind,
        });
      }
    }
  }

  const structure = catalogInput
    ? {
        colleges: catalogInput.entities.filter((entity) => entity.kind === "college").length,
        centers: catalogInput.entities.filter((entity) => entity.kind === "center").length,
        departments: catalogInput.entities
          .filter((entity) => entity.kind === "college" || entity.kind === "center")
          .reduce(
            (sum, entity) => sum + entity.units.filter((unit) => unit.kind === "department").length,
            0
          ),
        branches: catalogInput.entities
          .filter((entity) => entity.kind === "college" || entity.kind === "center")
          .reduce(
            (sum, entity) => sum + entity.units.filter((unit) => unit.kind === "branch").length,
            0
          ),
      }
    : getUniversityStructureCounts();
  const others = catalogInput
    ? catalogInput.entities.filter((entity) => entity.kind === "other").length
    : ENTITIES.filter((name) => !isCollegeEntity(name) && !isCenterEntity(name)).length;

  return {
    generatedAt: generatedAt.toISOString(),
    groups,
    roster,
    totals: {
      colleges: structure.colleges,
      centers: structure.centers,
      others,
      departments: structure.departments,
      branches: structure.branches,
      researchers: roster.length,
      activeResearchers: roster.filter((row) => row.isActive).length,
    },
  };
}
