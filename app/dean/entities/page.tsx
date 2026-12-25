import { requireDeanPage } from "@/lib/auth/pageGuards";
import { loadUniversityCatalog } from "@/lib/universityCatalog";
import {
  EntitiesPageClient,
  type EntityGroupView,
} from "@/app/admin/entities/_components/EntitiesPageClient";

export default async function DeanEntitiesPage() {
  const manager = await requireDeanPage();
  const catalog = await loadUniversityCatalog();
  const entity = catalog.entities.find((item) => item.name === manager.entity);

  const group: EntityGroupView | null = entity
    ? {
        name: entity.name,
        departments: entity.units.filter((unit) => unit.kind === "department").map((unit) => unit.name),
        branches: entity.units.filter((unit) => unit.kind === "branch").map((unit) => unit.name),
      }
    : null;

  const isCenter = manager.kind === "CENTER_DIRECTOR";

  return (
    <EntitiesPageClient
      readOnly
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
