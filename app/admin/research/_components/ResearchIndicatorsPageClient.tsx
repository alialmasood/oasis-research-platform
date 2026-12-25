"use client";

import { FileX, Database, GraduationCap, Users, BookOpen } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn, formatNumber } from "@/lib/utils";
import { AdminPageHeader } from "../../_components/AdminPageHeader";
import { ResearchResearcherGapTables } from "./ResearchResearcherGapTables";
import { ResearchOrgInsightCards } from "./ResearchOrgInsightCards";
import type { AdminResearcherIndicatorsPageData } from "@/lib/admin/researchTypes";

const gapIcons = {
  no_research: BookOpen,
  no_scopus: Database,
  no_academic_activity: GraduationCap,
} as const;

const gapStyles = {
  no_research: {
    border: "border-slate-200",
    iconBg: "bg-blue-50",
    iconColor: "text-amber-600",
  },
  no_scopus: {
    border: "border-slate-200",
    iconBg: "bg-blue-50",
    iconColor: "text-cyan-600",
  },
  no_academic_activity: {
    border: "border-slate-200",
    iconBg: "bg-blue-50",
    iconColor: "text-indigo-600",
  },
} as const;

interface ResearchIndicatorsPageClientProps {
  data: AdminResearcherIndicatorsPageData;
  portalBase?: "/admin" | "/dean";
  scopeLabel?: string;
}

export function ResearchIndicatorsPageClient({
  data,
  portalBase = "/admin",
  scopeLabel = "الجامعة",
}: ResearchIndicatorsPageClientProps) {
  return (
    <div className="space-y-5 sm:space-y-8">
      <AdminPageHeader
        title="مؤشرات الباحثين"
        description={`تدريسيون نشطون بلا نشاط بحثي في معايير محددة — ${scopeLabel}`}
      />

      <Card className="gap-0 border-slate-100 bg-white py-0 shadow-sm sm:gap-6 sm:py-6 sm:shadow-sm">
        <CardContent className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:p-4">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="rounded-lg bg-primary/10 p-2 sm:p-2.5">
              <Users className="h-4 w-4 text-primary sm:h-5 sm:w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-800 sm:text-sm">إجمالي التدريسيين النشطين</p>
              <p className="text-xl font-bold tabular-nums text-slate-900 sm:text-2xl" dir="ltr">
                {formatNumber(data.totalResearchers)}
              </p>
            </div>
          </div>
          <p className="text-xs text-slate-500">
            العام الدراسي الحالي:{" "}
            <span className="font-medium tabular-nums" dir="ltr">
              {data.academicYearLabel}
            </span>
          </p>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-1 sm:gap-4 md:grid-cols-3">
        {data.metrics.map((metric) => {
          const Icon = gapIcons[metric.id] ?? FileX;
          const styles = gapStyles[metric.id];
          const pct =
            metric.totalResearchers > 0
              ? Math.round((metric.count / metric.totalResearchers) * 100)
              : 0;

          return (
            <Card
              key={metric.id}
              className={cn(
                "gap-0 border border-slate-100 bg-white py-0 shadow-sm sm:col-span-1 sm:gap-6 sm:py-6 sm:shadow-sm",
                metric.id === "no_academic_activity" && "col-span-2",
                styles.border
              )}
            >
              <CardContent className="p-2.5 sm:p-4">
                <div className="mb-1 flex items-start justify-between gap-2 sm:mb-2">
                  <div className={cn("rounded-lg p-1.5 sm:p-2", styles.iconBg)}>
                    <Icon className={cn("h-3.5 w-3.5 sm:h-4 sm:w-4", styles.iconColor)} />
                  </div>
                  <span className="text-xs tabular-nums text-slate-500" dir="ltr">
                    {formatNumber(pct)}%
                  </span>
                </div>
                <h3 className="text-xs font-semibold text-slate-900 sm:text-sm">{metric.label}</h3>
                <p className="mt-1 hidden text-xs text-slate-500 sm:block">{metric.description}</p>
                <p className="mt-1 text-lg font-bold tabular-nums text-slate-900 sm:mt-2 sm:text-2xl" dir="ltr">
                  {formatNumber(metric.count)}
                </p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <ResearchOrgInsightCards insights={data.orgInsights} />

      <ResearchResearcherGapTables
        tables={data.tables}
        totalResearchers={data.totalResearchers}
        academicYearLabel={data.academicYearLabel}
        portalBase={portalBase}
      />
    </div>
  );
}
