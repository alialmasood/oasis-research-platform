import { redirect } from "next/navigation";
import { buildResearchLinksUrl, parseResearchLinksFilters } from "@/lib/admin/researchLinksUrl";

export default async function AdminResearchLinksRedirectPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filters = parseResearchLinksFilters(await searchParams);
  redirect(buildResearchLinksUrl(filters));
}
