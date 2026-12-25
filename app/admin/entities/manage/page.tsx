import { requireAdminPage } from "@/lib/auth/pageGuards";
import { loadUniversityCatalog } from "@/lib/universityCatalog";
import { EntitiesManageClient } from "../_components/EntitiesManageClient";

export default async function AdminEntitiesManagePage() {
  await requireAdminPage();
  const catalog = await loadUniversityCatalog();
  return <EntitiesManageClient initialCatalog={catalog} />;
}
