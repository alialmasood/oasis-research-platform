import { requireAdminPage } from "@/lib/auth/pageGuards";
import { getAdminResearcherIndicatorsPageData } from "@/lib/admin/researchResearcherGaps";
import { ResearchIndicatorsPageClient } from "../_components/ResearchIndicatorsPageClient";

export default async function AdminResearchIndicatorsPage() {
  await requireAdminPage();
  const data = await getAdminResearcherIndicatorsPageData();

  return <ResearchIndicatorsPageClient data={data} />;
}
