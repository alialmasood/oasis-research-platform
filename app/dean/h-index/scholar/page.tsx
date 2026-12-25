import { requireDeanPage } from "@/lib/auth/pageGuards";
import { loadResearchIndicatorSourcePage } from "@/lib/admin/researchIndicators";
import { parseResearchIndicatorFilters } from "@/lib/admin/researchIndicatorsUrl";
import { ResearchIndicatorSourceClient } from "@/app/admin/h-index/_components/ResearchIndicatorSourceClient";

export default async function DeanScholarIndicatorsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const manager = await requireDeanPage();
  const filters = parseResearchIndicatorFilters(await searchParams);
  const data = await loadResearchIndicatorSourcePage("scholar", filters, manager.entity);
  return <ResearchIndicatorSourceClient data={data} portalBase="/dean" lockEntity />;
}
