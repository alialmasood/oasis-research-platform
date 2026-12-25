import { requireDeanPage } from "@/lib/auth/pageGuards";
import { loadResearchLinksPage } from "@/lib/admin/researchLinks";
import { parseResearchLinksFilters } from "@/lib/admin/researchLinksUrl";
import { ResearchLinksClient } from "@/app/admin/research-links/_components/ResearchLinksClient";

export default async function DeanResearchLinksPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const manager = await requireDeanPage();
  const filters = parseResearchLinksFilters(await searchParams);
  const data = await loadResearchLinksPage(filters, manager.entity);
  return <ResearchLinksClient data={data} portalBase="/dean" lockEntity />;
}
