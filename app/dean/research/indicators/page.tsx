import { requireDeanPage } from "@/lib/auth/pageGuards";
import { getAdminResearcherIndicatorsPageData } from "@/lib/admin/researchResearcherGaps";
import { ResearchIndicatorsPageClient } from "@/app/admin/research/_components/ResearchIndicatorsPageClient";

export default async function DeanResearchIndicatorsPage() {
  const manager = await requireDeanPage();
  const data = await getAdminResearcherIndicatorsPageData(manager.entity);

  return (
    <ResearchIndicatorsPageClient
      data={data}
      portalBase="/dean"
      scopeLabel={manager.entity}
    />
  );
}
