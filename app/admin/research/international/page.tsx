import { requireAdminPage } from "@/lib/auth/pageGuards";
import { loadAdminResearchSectionPage } from "../_lib/loadResearchSectionPage";

export default async function AdminInternationalResearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdminPage();
  return loadAdminResearchSectionPage(searchParams, "international");
}
