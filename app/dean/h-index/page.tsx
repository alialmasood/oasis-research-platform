import { requireDeanPage } from "@/lib/auth/pageGuards";
import { loadResearchIndicatorsOverview } from "@/lib/admin/researchIndicators";
import { loadResearchLinksOverview } from "@/lib/admin/researchLinks";
import { ResearchIndicatorsHubClient } from "@/app/admin/h-index/_components/ResearchIndicatorsHubClient";

export default async function DeanResearchIndicatorsHubPage() {
  const manager = await requireDeanPage();
  const [data, links] = await Promise.all([
    loadResearchIndicatorsOverview(manager.entity),
    loadResearchLinksOverview(manager.entity),
  ]);
  return (
    <ResearchIndicatorsHubClient
      data={data}
      links={links}
      portalBase="/dean"
      scopeLabel={manager.entity}
    />
  );
}
