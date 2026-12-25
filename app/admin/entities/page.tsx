import { requireAdminPage } from "@/lib/auth/pageGuards";
import { loadUniversityCatalog, structureCountsFromCatalog } from "@/lib/universityCatalog";
import {
  EntitiesPageClient,
  type EntityGroupView,
} from "./_components/EntitiesPageClient";

export default async function AdminEntitiesPage() {
  await requireAdminPage();
  const catalog = await loadUniversityCatalog();
  const structure = structureCountsFromCatalog(catalog);

  const toGroup = (entity: (typeof catalog.entities)[number]): EntityGroupView => ({
    name: entity.name,
    departments: entity.units.filter((unit) => unit.kind === "department").map((unit) => unit.name),
    branches: entity.units.filter((unit) => unit.kind === "branch").map((unit) => unit.name),
  });

  return (
    <EntitiesPageClient
      data={{
        structure,
        colleges: catalog.entities.filter((entity) => entity.kind === "college").map(toGroup),
        centers: catalog.entities.filter((entity) => entity.kind === "center").map(toGroup),
        others: catalog.entities
          .filter((entity) => entity.kind === "other")
          .map((entity) => entity.name),
      }}
    />
  );
}
