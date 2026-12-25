import { requireDeanPage } from "@/lib/auth/pageGuards";
import { loadAdminResearchSectionPage } from "@/app/admin/research/_lib/loadResearchSectionPage";

export default async function DeanResearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const manager = await requireDeanPage();
  return loadAdminResearchSectionPage(searchParams, "overview", {
    scopeEntity: manager.entity,
    portalBase: "/dean",
    lockEntity: true,
    readOnly: true,
  });
}
