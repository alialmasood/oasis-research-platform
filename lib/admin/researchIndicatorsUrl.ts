import type {
  ResearchIndicatorCoverage,
  ResearchIndicatorFilters,
  ResearchIndicatorSource,
} from "@/lib/admin/researchIndicatorsShared";
import { RESEARCH_INDICATOR_META } from "@/lib/admin/researchIndicatorsShared";

const COVERAGES: ResearchIndicatorCoverage[] = ["all", "with_metrics", "missing_link", "no_metrics"];

export function parseResearchIndicatorFilters(
  searchParams: Record<string, string | string[] | undefined>
): ResearchIndicatorFilters {
  const get = (key: string) => {
    const value = searchParams[key];
    return typeof value === "string" ? value : "";
  };
  const coverageRaw = get("coverage");
  const coverage = COVERAGES.includes(coverageRaw as ResearchIndicatorCoverage)
    ? (coverageRaw as ResearchIndicatorCoverage)
    : "all";

  return {
    page: Math.max(1, parseInt(get("page"), 10) || 1),
    search: get("q"),
    entity: get("entity"),
    department: get("department"),
    coverage,
  };
}

export function buildResearchIndicatorUrl(
  source: ResearchIndicatorSource,
  filters: Partial<ResearchIndicatorFilters> & { page?: number },
  portalBase: "/admin" | "/dean" = "/admin"
): string {
  const params = new URLSearchParams();
  const page = filters.page ?? 1;
  if (page > 1) params.set("page", String(page));
  if (filters.search?.trim()) params.set("q", filters.search.trim());
  if (filters.entity) params.set("entity", filters.entity);
  if (filters.department) params.set("department", filters.department);
  if (filters.coverage && filters.coverage !== "all") params.set("coverage", filters.coverage);
  const query = params.toString();
  const base = RESEARCH_INDICATOR_META[source].href.replace(/^\/admin/, portalBase);
  return query ? `${base}?${query}` : base;
}
