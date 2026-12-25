import { requireAdminPage } from "@/lib/auth/pageGuards";
import { loadResearchIndicatorsOverview } from "@/lib/admin/researchIndicators";
import { loadResearchLinksOverview } from "@/lib/admin/researchLinks";
import { ResearchIndicatorsHubClient } from "./_components/ResearchIndicatorsHubClient";

export default async function AdminResearchIndicatorsPage() {
  await requireAdminPage();
  const [data, links] = await Promise.all([
    loadResearchIndicatorsOverview(),
    loadResearchLinksOverview(),
  ]);
  return <ResearchIndicatorsHubClient data={data} links={links} />;
}
