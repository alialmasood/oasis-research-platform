import { requireAdminPage } from "@/lib/auth/pageGuards";
import { loadResearchLinksPage } from "@/lib/admin/researchLinks";
import { parseResearchLinksFilters } from "@/lib/admin/researchLinksUrl";
import { ResearchLinksClient } from "./_components/ResearchLinksClient";

export default async function AdminResearchLinksPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdminPage();
  const filters = parseResearchLinksFilters(await searchParams);
  const data = await loadResearchLinksPage(filters);
  return <ResearchLinksClient data={data} />;
}
