import type { ResearchLinksCoverage, ResearchLinksFilters } from "@/lib/admin/researchLinksShared";

const COVERAGES: ResearchLinksCoverage[] = ["all", "complete", "incomplete", "none"];

export function parseResearchLinksFilters(
  searchParams: Record<string, string | string[] | undefined>
): ResearchLinksFilters {
  const get = (key: string) => {
    const value = searchParams[key];
    return typeof value === "string" ? value : "";
  };
  const coverageRaw = get("coverage");
  const coverage = COVERAGES.includes(coverageRaw as ResearchLinksCoverage)
    ? (coverageRaw as ResearchLinksCoverage)
    : "all";

  return {
    page: Math.max(1, parseInt(get("page"), 10) || 1),
    search: get("q"),
    entity: get("entity"),
    department: get("department"),
    coverage,
  };
}

export function buildResearchLinksUrl(
  filters: Partial<ResearchLinksFilters> & { page?: number },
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
  const base = `${portalBase}/research-links`;
  return query ? `${base}?${query}` : base;
}
