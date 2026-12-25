import {
  BRANCH_ONLY_ENTITIES,
  DEPARTMENTS_BY_ENTITY,
  ENTITIES,
  isBranchUnit,
  isCenterEntity,
  isCollegeEntity,
} from "@/lib/entities";

export type UniversityCatalogKind = "college" | "center" | "other";
export type UniversityCatalogUnitKind = "department" | "branch";

export type UniversityCatalogUnit = {
  id: string;
  name: string;
  kind: UniversityCatalogUnitKind;
  sortOrder: number;
};

export type UniversityCatalogEntity = {
  id: string;
  name: string;
  kind: UniversityCatalogKind;
  branchOnly: boolean;
  sortOrder: number;
  units: UniversityCatalogUnit[];
};

export type UniversityCatalog = {
  entities: UniversityCatalogEntity[];
  names: string[];
  departmentsByEntity: Record<string, string[]>;
};

const BRANCH_ONLY_SET = new Set<string>(BRANCH_ONLY_ENTITIES);

export function inferEntityKind(name: string): UniversityCatalogKind {
  if (isCollegeEntity(name)) return "college";
  if (isCenterEntity(name) || name.trim() === "المكتبة المركزية") return "center";
  return "other";
}

export function isBranchOnlyEntityName(name: string): boolean {
  return BRANCH_ONLY_SET.has(name);
}

export function toCatalog(entities: UniversityCatalogEntity[]): UniversityCatalog {
  const departmentsByEntity: Record<string, string[]> = {};
  for (const entity of entities) {
    departmentsByEntity[entity.name] = entity.units.map((unit) => unit.name);
  }
  return {
    entities,
    names: entities.map((entity) => entity.name),
    departmentsByEntity,
  };
}

export function catalogFromStatic(): UniversityCatalog {
  const entities = ENTITIES.map((name, index) => {
    const units = (DEPARTMENTS_BY_ENTITY[name] ?? []).map((unitName, unitIndex) => ({
      id: `static:${name}:${unitName}`,
      name: unitName,
      kind: (isBranchUnit(unitName, name) ? "branch" : "department") as UniversityCatalogUnitKind,
      sortOrder: unitIndex,
    }));
    return {
      id: `static:${name}`,
      name,
      kind: inferEntityKind(name),
      branchOnly: BRANCH_ONLY_SET.has(name),
      sortOrder: index,
      units,
    };
  });
  return toCatalog(entities);
}

export function structureCountsFromCatalog(catalog: UniversityCatalog) {
  let colleges = 0;
  let centers = 0;
  let departments = 0;
  let branches = 0;
  for (const entity of catalog.entities) {
    if (entity.kind === "college") colleges += 1;
    else if (entity.kind === "center") centers += 1;
    if (entity.kind !== "college" && entity.kind !== "center") continue;
    for (const unit of entity.units) {
      if (unit.kind === "branch") branches += 1;
      else departments += 1;
    }
  }
  return { colleges, centers, departments, branches };
}
