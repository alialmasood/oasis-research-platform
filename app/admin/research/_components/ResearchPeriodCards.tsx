"use client";

import Link from "next/link";
import { Calendar, CalendarDays, GraduationCap, BookOpen } from "lucide-react";
import { cn, formatNumber } from "@/lib/utils";
import { buildResearchListUrl, type AdminResearchSection } from "@/lib/admin/researchListUrl";
import { getPeriodOptions } from "@/lib/admin/researchPeriods";
import type { AdminResearchListFilters, AdminResearchPeriodCounts } from "@/lib/admin/researchTypes";

interface ResearchPeriodCardsProps {
  counts: AdminResearchPeriodCounts;
  filters: AdminResearchListFilters;
  section?: AdminResearchSection;
  portalBase?: "/admin" | "/dean";
}

const periodIcons = {
  month: CalendarDays,
  year: Calendar,
  academic: GraduationCap,
  semester: BookOpen,
};

export function ResearchPeriodCards({
  counts,
  filters,
  section = "overview",
  portalBase = "/admin",
}: ResearchPeriodCardsProps) {
  const options = getPeriodOptions().filter((p) => p.id !== "all");

  const countMap: Record<string, number> = {
    month: counts.month,
    year: counts.year,
    academic: counts.academic,
    semester: counts.semester,
  };

  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-2 sm:gap-3 xl:grid-cols-4">
      {options.map((period) => {
        const Icon = periodIcons[period.id as keyof typeof periodIcons] ?? Calendar;
        const isActive = filters.period === period.id;
        const href = buildResearchListUrl(
          {
            ...filters,
            period: period.id,
            page: 1,
          },
          section,
          portalBase
        );

        return (
          <Link
            key={period.id}
            href={href}
            className={cn(
              "rounded-xl border bg-white p-2.5 shadow-sm transition-all sm:p-4 sm:shadow-sm sm:hover:-translate-y-0.5 sm:hover:shadow-sm",
              isActive
                ? "border-primary ring-2 ring-primary/20"
                : "border-slate-100"
            )}
          >
            <div className="flex items-center justify-between gap-2 sm:items-start">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-800 sm:text-sm">{period.label}</p>
                <p className="mt-0.5 hidden text-xs text-slate-500 tabular-nums sm:block" dir="ltr">
                  {period.description}
                </p>
              </div>
              <div className="flex-shrink-0 rounded-lg bg-primary/10 p-1.5 sm:p-2">
                <Icon className="h-3.5 w-3.5 text-primary sm:h-4 sm:w-4" />
              </div>
            </div>
            <p className="mt-1 text-lg font-bold tabular-nums text-slate-900 sm:mt-3 sm:text-2xl" dir="ltr">
              {formatNumber(countMap[period.id] ?? 0)}
            </p>
            <p className="mt-1 hidden text-xs text-slate-500 sm:block">بحث في هذه الفترة</p>
          </Link>
        );
      })}
    </div>
  );
}
