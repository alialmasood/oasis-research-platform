import { requireDeanPage } from "@/lib/auth/pageGuards";
import { getAdminResearchPageData } from "@/lib/admin/researchRepo";
import { parseResearchListFilters } from "@/lib/admin/researchListUrl";
import { ResearchScopusPageClient } from "@/app/admin/research/_components/ResearchScopusPageClient";

export default async function DeanScopusResearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const manager = await requireDeanPage();
  const params = await searchParams;
  const filters = parseResearchListFilters(params, "scopus");
  const data = await getAdminResearchPageData(filters, manager.entity);

  return (
    <ResearchScopusPageClient
      data={data}
      portalBase="/dean"
      lockEntity
      readOnly
    />
  );
}
