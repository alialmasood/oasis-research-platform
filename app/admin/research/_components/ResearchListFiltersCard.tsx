"use client";

import { Search, Filter, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import { ResearchExportBar } from "./ResearchExportBar";
import {
  RESEARCH_STATUS_LABELS,
  PUBLISH_STATUS_LABELS,
  PUBLISH_TYPE_LABELS,
  SCOPUS_QUARTILE_LABELS,
  RESEARCH_TYPE_LABELS,
  type AdminResearchPageData,
} from "@/lib/admin/researchTypes";
import { getPeriodOptions } from "@/lib/admin/researchPeriods";
import { cn, formatNumber } from "@/lib/utils";
import type { AdminResearchSection } from "@/lib/admin/researchListUrl";
import { useResearchListFilters } from "./useResearchListFilters";

const ALL = "__all__";

type ResearchFiltersHook = ReturnType<typeof useResearchListFilters>;

interface ResearchListFiltersCardProps {
  data: AdminResearchPageData;
  section: AdminResearchSection;
  filtersHook: ResearchFiltersHook;
  options?: {
    hidePeriod?: boolean;
    hideCategory?: boolean;
    hideResearchType?: boolean;
    hideStatus?: boolean;
    hidePublishStatus?: boolean;
    hideEntity?: boolean;
    hideExport?: boolean;
    fullWidth?: boolean;
  };
}

export function ResearchListFiltersCard({
  data,
  section,
  filtersHook,
  options = {},
}: ResearchListFiltersCardProps) {
  const {
    searchInput,
    setSearchInput,
    navigate,
    hasActiveFilters,
    resetFilters,
    fixedCategory,
  } = filtersHook;

  const periodOptions = getPeriodOptions();
  const {
    hidePeriod = false,
    hideCategory = false,
    hideResearchType = false,
    hideStatus = false,
    hidePublishStatus = false,
    hideEntity = false,
    hideExport = false,
    fullWidth = false,
  } = options;

  return (
    <Card className="gap-0 border-slate-100 bg-white py-0 shadow-sm sm:gap-6 sm:py-6 sm:shadow-sm">
      <CardContent className="px-3 py-2.5 sm:px-4 sm:py-3">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-slate-700">
              <Filter className="h-4 w-4 text-primary" />
              <span className="text-sm font-medium">البحث والتصفية</span>
            </div>
            {!hideExport ? (
            <ResearchExportBar filters={data.filters} totalCount={data.pagination.totalCount} />
            ) : null}
          </div>
          <div
            className={cn(
              "w-full",
              fullWidth
                ? "grid grid-cols-2 items-stretch gap-2 sm:flex sm:flex-nowrap sm:items-center"
                : "flex flex-nowrap items-center gap-2 overflow-x-auto"
            )}
          >
            <div
              className={cn(
                "relative min-w-0",
                fullWidth
                  ? "shrink flex-[2] max-sm:col-span-2 max-sm:w-full"
                  : "max-w-[280px] min-w-[160px] flex-[2]"
              )}
            >
              <Search className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="عنوان، باحث، DOI، الناشر..."
                className="h-9 pr-9 text-sm border-slate-200 focus:border-primary focus:ring-primary/20"
              />
            </div>

            {!hidePeriod && (
              <div
                className={cn(
                  "min-w-0",
                  fullWidth ? "shrink flex-1 max-sm:w-full" : "max-w-[130px] min-w-[110px] flex-1"
                )}
              >
                <Select
                  value={data.filters.period || "all"}
                  onValueChange={(value) =>
                    navigate({ period: value as typeof data.filters.period, page: 1 })
                  }
                >
                  <SelectTrigger className="h-9 w-full border-slate-200 text-sm max-sm:min-w-0 max-sm:max-w-full max-sm:overflow-hidden max-sm:px-2">
                    <SelectValue placeholder="الفترة" />
                  </SelectTrigger>
                  <SelectContent>
                    {periodOptions.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <FilterSelect
              label="السنة"
              value={data.filters.year || ALL}
              allLabel="كل السنوات"
              options={Object.fromEntries(data.years.map((y) => [String(y), String(y)]))}
              onChange={(v) => navigate({ year: v, page: 1 })}
              fullWidth={fullWidth}
            />

            {!hideEntity ? (
            <FilterSelect
              label="التشكيل"
              value={data.filters.entity || ALL}
              allLabel="كل التشكيلات"
              options={Object.fromEntries(data.entities.map((e) => [e, e]))}
              onChange={(v) => navigate({ entity: v, page: 1 })}
              fullWidth={fullWidth}
            />
            ) : null}

            {!hideResearchType && (
              <FilterSelect
                label="النوع"
                value={data.filters.researchType || ALL}
                allLabel="كل الأنواع"
                options={RESEARCH_TYPE_LABELS}
                onChange={(v) => navigate({ researchType: v, page: 1 })}
                fullWidth={fullWidth}
              />
            )}

            {!hideStatus && (
              <FilterSelect
                label="الحالة"
                value={data.filters.status || ALL}
                allLabel="كل الحالات"
                options={RESEARCH_STATUS_LABELS}
                onChange={(v) => navigate({ status: v, page: 1 })}
                fullWidth={fullWidth}
              />
            )}

            {!hidePublishStatus && (
              <FilterSelect
                label="النشر"
                value={data.filters.publishStatus || ALL}
                allLabel="كل حالات النشر"
                options={PUBLISH_STATUS_LABELS}
                onChange={(v) => navigate({ publishStatus: v, page: 1 })}
                fullWidth={fullWidth}
              />
            )}

            {!hideCategory &&
              (fixedCategory ? (
                <div className="flex h-9 min-w-[90px] shrink-0 items-center rounded-md border border-slate-200 bg-slate-50 px-2 text-xs text-slate-600 max-sm:w-full max-sm:justify-center">
                  SCOPUS
                </div>
              ) : (
                <FilterSelect
                  label="التصنيف"
                  value={data.filters.category || ALL}
                  allLabel="كل التصنيفات"
                  options={{
                    SCOPUS: "SCOPUS",
                    ISI: "ISI",
                    LOCAL: "محلي",
                    INTERNATIONAL: "عالمي",
                  }}
                  onChange={(v) => navigate({ category: v, page: 1 })}
                  fullWidth={fullWidth}
                />
              ))}

            <FilterSelect
              label="نوع النشر"
              value={data.filters.publishType || ALL}
              allLabel="كل أنواع النشر"
              options={PUBLISH_TYPE_LABELS}
              onChange={(v) => navigate({ publishType: v, page: 1 })}
              fullWidth={fullWidth}
            />

            <FilterSelect
              label="الربع"
              value={data.filters.scopusQuartile || ALL}
              allLabel="كل الأرباع"
              options={SCOPUS_QUARTILE_LABELS}
              onChange={(v) => navigate({ scopusQuartile: v, page: 1 })}
              fullWidth={fullWidth}
            />

            <div className="flex shrink-0 items-center gap-2 max-sm:col-span-2 max-sm:justify-between">
              {hasActiveFilters && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={resetFilters}
                  className="h-9 shrink-0 text-slate-500 hover:text-slate-800 px-2"
                >
                  <X className="h-4 w-4 ml-1" />
                  <span className="whitespace-nowrap">مسح</span>
                </Button>
              )}

              <span className="text-xs text-slate-500 whitespace-nowrap tabular-nums" dir="ltr">
                {formatNumber(data.pagination.totalCount)} بحث
              </span>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function FilterSelect({
  value,
  allLabel,
  options,
  onChange,
  fullWidth = false,
}: {
  label: string;
  value: string;
  allLabel: string;
  options: Record<string, string>;
  onChange: (value: string) => void;
  fullWidth?: boolean;
}) {
  return (
    <div
      className={cn(
        "min-w-0",
        fullWidth ? "shrink flex-1 max-sm:w-full" : "max-w-[120px] min-w-[100px] flex-1"
      )}
    >
      <Select
        value={value}
        onValueChange={(v) => onChange(v === ALL ? "" : v)}
      >
        <SelectTrigger className="h-9 w-full border-slate-200 text-sm max-sm:min-w-0 max-sm:max-w-full max-sm:overflow-hidden max-sm:px-2">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{allLabel}</SelectItem>
          {Object.entries(options).map(([key, label]) => (
            <SelectItem key={key} value={key}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
