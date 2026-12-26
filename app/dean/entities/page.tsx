import { requireDeanPage } from "@/lib/auth/pageGuards";
import { prisma } from "@/lib/db";
import { FACULTY_BASE_WHERE } from "@/lib/admin/facultyRepo";
import { loadUniversityCatalog } from "@/lib/universityCatalog";
import {
  EntitiesPageClient,
  type EntityGroupView,
} from "@/app/admin/entities/_components/EntitiesPageClient";

export default async function DeanEntitiesPage() {
  const manager = await requireDeanPage();
  const catalog = await loadUniversityCatalog();
  const entity = catalog.entities.find((item) => item.name === manager.entity);
  const departmentRows = await prisma.user.groupBy({
    by: ["department"],
    where: { AND: [FACULTY_BASE_WHERE, { entity: manager.entity }] },
    _count: { _all: true },
  });
  const departments = entity?.units.filter((unit) => unit.kind === "department").map((unit) => unit.name) ?? [];
  const branches = entity?.units.filter((unit) => unit.kind === "branch").map((unit) => unit.name) ?? [];
  const researcherCounts: Record<string, number> = Object.fromEntries(
    [...departments, ...branches].map((name) => [name, 0])
  );
  for (const row of departmentRows) {
    const name = row.department?.trim();
    if (name && name in researcherCounts) {
      researcherCounts[name] = row._count._all;
    }
  }

  const group: EntityGroupView | null = entity
    ? {
        name: entity.name,
        departments,
        branches,
        researcherCounts,
      }
    : null;

  const isCenter = manager.kind === "CENTER_DIRECTOR";

  return (
    <EntitiesPageClient
      readOnly
      singleFormation
      portalBase="/dean"
      title="الأقسام أو الفروع"
      description={`الهيكل التنظيمي لـ ${manager.entity}`}
      data={{
        structure: {
          colleges: isCenter ? 0 : group ? 1 : 0,
          centers: isCenter && group ? 1 : 0,
          departments: group?.departments.length ?? 0,
          branches: group?.branches.length ?? 0,
        },
        colleges: !isCenter && group ? [group] : [],
        centers: isCenter && group ? [group] : [],
        others: [],
      }}
    />
  );
}
