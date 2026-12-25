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
  section: AdminResearchSection,
  options?: {
    scopeEntity?: string;
    portalBase?: "/admin" | "/dean";
    lockEntity?: boolean;
    readOnly?: boolean;
  }
) {
  const params = await searchParams;
  const filters = parseResearchListFilters(params, section);
  const portalBase = options?.portalBase ?? "/admin";
  const lockEntity = options?.lockEntity ?? false;
  const readOnly = options?.readOnly ?? false;

  if (section === "overview") {
    const extractedYear = parseExtractedYear(params.extractedYear);
    const data = await getAdminResearchPageData(filters, options?.scopeEntity);
    const extractedStats = options?.scopeEntity
      ? undefined
      : await getUniversityExtractedResearchStats(extractedYear);
    return (
      <ResearchPageClient
        data={extractedStats ? { ...data, extractedStats } : data}
        section={section}
        portalBase={portalBase}
        lockEntity={lockEntity}
        readOnly={readOnly}
      />
    );
  }

  const data = await getAdminResearchPageData(filters, options?.scopeEntity);
  return (
    <ResearchPageClient
      data={data}
      section={section}
      portalBase={portalBase}
      lockEntity={lockEntity}
      readOnly={readOnly}
    />
  );
}
