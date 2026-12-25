"use client";

import { AdminPageHeader } from "../../_components/AdminPageHeader";
import { ADMIN_RESEARCH_SECTIONS } from "@/lib/admin/researchListUrl";
import { formatNumber } from "@/lib/utils";
import type { AdminResearchPageData } from "@/lib/admin/researchTypes";
import { ResearchScopusStatsCards } from "./ResearchScopusStatsCards";
import { ResearchScopusChartsSection } from "./ResearchScopusChartsSection";
import { ResearchListFiltersCard } from "./ResearchListFiltersCard";
import { ResearchTable } from "./ResearchTable";
import { useResearchListFilters } from "./useResearchListFilters";

interface ResearchScopusPageClientProps {
  data: AdminResearchPageData;
  portalBase?: "/admin" | "/dean";
  lockEntity?: boolean;
  readOnly?: boolean;
}

export function ResearchScopusPageClient({
  data,
  portalBase = "/admin",
  lockEntity = false,
  readOnly = false,
}: ResearchScopusPageClientProps) {
  const sectionMeta = ADMIN_RESEARCH_SECTIONS.scopus;
  const filtersHook = useResearchListFilters(data, "scopus", portalBase);
  const { isPending } = filtersHook;

  const hasExtraFilters =
    data.filters.search.trim() !== "" ||
    !!data.filters.year ||
    !!data.filters.entity ||
    !!data.filters.publishType ||
    !!data.filters.scopusQuartile;

  return (
    <div className={`space-y-4 sm:space-y-6 ${isPending ? "opacity-70 pointer-events-none" : ""}`}>
      <AdminPageHeader title={sectionMeta.title} description={sectionMeta.description} />

      <ResearchScopusStatsCards stats={data.stats} chartStats={data.chartStats} />

      {hasExtraFilters && (
        <p className="text-xs text-slate-500 -mt-2">
          المؤشرات والتحليلات تعكس الفلاتر النشطة ({formatNumber(data.pagination.totalCount)} بحث
          SCOPUS)
        </p>
      )}

      <ResearchScopusChartsSection stats={data.chartStats} />

      <div>
        <h2 className="mb-2 text-sm font-semibold text-slate-700 sm:mb-3">سجل بحوث SCOPUS</h2>
        <ResearchListFiltersCard
          data={data}
          section="scopus"
          filtersHook={filtersHook}
          options={{
            hidePeriod: true,
            hideCategory: true,
            hideResearchType: true,
            hideStatus: true,
            hidePublishStatus: true,
            hideEntity: lockEntity,
            hideExport: readOnly,
            fullWidth: true,
          }}
        />
      </div>

      <ResearchTable
        items={data.items}
        rowOffset={data.pagination.rowOffset}
        pagination={data.pagination}
        filters={data.filters}
        section="scopus"
        variant="scopus"
        portalBase={portalBase}
      />
    </div>
  );
}
