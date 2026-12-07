import { getAdminResearchPageData } from "@/lib/admin/researchRepo";
import { getUniversityExtractedResearchStats } from "@/lib/admin/extractedResearchUniversityStats";
import {
  parseResearchListFilters,
  type AdminResearchSection,
} from "@/lib/admin/researchListUrl";
import { ResearchPageClient } from "../_components/ResearchPageClient";

function parseExtractedYear(
  raw: string | string[] | undefined
): number | null {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value || value === "all") return null;
  const year = Number(value);
  if (!Number.isFinite(year) || year < 1900 || year > 2100) return null;
  return Math.floor(year);
}

export async function loadAdminResearchSectionPage(
  searchParams: Promise<Record<string, string | string[] | undefined>>,
  section: AdminResearchSection
) {
  const params = await searchParams;
  const filters = parseResearchListFilters(params, section);

  if (section === "overview") {
    const extractedYear = parseExtractedYear(params.extractedYear);
    const [data, extractedStats] = await Promise.all([
      getAdminResearchPageData(filters),
      getUniversityExtractedResearchStats(extractedYear),
    ]);
    return (
      <ResearchPageClient
        data={{ ...data, extractedStats }}
        section={section}
      />
    );
  }

  const data = await getAdminResearchPageData(filters);
  return <ResearchPageClient data={data} section={section} />;
}
