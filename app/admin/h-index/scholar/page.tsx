import { requireAdminPage } from "@/lib/auth/pageGuards";
import { loadResearchIndicatorSourcePage } from "@/lib/admin/researchIndicators";
import { parseResearchIndicatorFilters } from "@/lib/admin/researchIndicatorsUrl";
import { ResearchIndicatorSourceClient } from "../_components/ResearchIndicatorSourceClient";

export default async function AdminScholarIndicatorsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdminPage();
  const filters = parseResearchIndicatorFilters(await searchParams);
  const data = await loadResearchIndicatorSourcePage("scholar", filters);
  return <ResearchIndicatorSourceClient data={data} />;
}
