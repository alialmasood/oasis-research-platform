"use client";

import {
  Building2,
  Layers,
  TrendingDown,
  BookOpen,
  Database,
  CalendarRange,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn, formatNumber } from "@/lib/utils";
import type { AdminResearcherOrgInsight } from "@/lib/admin/researchTypes";

const insightIcons = {
  entity_most_no_research: Building2,
  department_most_no_research: Layers,
  entity_fewest_scopus_publishers: Database,
  department_fewest_scopus_publishers: Database,
  entity_least_academic_activity: CalendarRange,
  department_least_academic_activity: CalendarRange,
} as const;

const insightStyles = {
  entity_most_no_research: {
    border: "border-slate-200",
    iconBg: "bg-blue-50",
    iconColor: "text-amber-600",
  },
  department_most_no_research: {
    border: "border-slate-200",
    iconBg: "bg-blue-50",
    iconColor: "text-orange-600",
  },
  entity_fewest_scopus_publishers: {
    border: "border-slate-200",
    iconBg: "bg-blue-50",
    iconColor: "text-cyan-600",
  },
  department_fewest_scopus_publishers: {
    border: "border-slate-200",
    iconBg: "bg-blue-50",
    iconColor: "text-teal-600",
  },
  entity_least_academic_activity: {
    border: "border-slate-200",
    iconBg: "bg-blue-50",
    iconColor: "text-indigo-600",
  },
  department_least_academic_activity: {
    border: "border-slate-200",
    iconBg: "bg-blue-50",
    iconColor: "text-violet-600",
  },
} as const;

function getCountSuffix(insight: AdminResearcherOrgInsight): string {
  switch (insight.id) {
    case "entity_most_no_research":
    case "department_most_no_research":
      return "تدريسي بلا بحوث";
    case "entity_fewest_scopus_publishers":
    case "department_fewest_scopus_publishers":
      return "ينشرون SCOPUS";
    case "entity_least_academic_activity":
    case "department_least_academic_activity":
      return "بنشاط بحثي";
  }
}

function InsightCountLine({ insight }: { insight: AdminResearcherOrgInsight }) {
  return (
    <p className="mt-1 text-xs leading-snug text-slate-500 sm:leading-relaxed">
      <span className="tabular-nums" dir="ltr">
        {formatNumber(insight.count)}
      </span>{" "}
      {getCountSuffix(insight)}
      {" · من "}
      <span className="tabular-nums" dir="ltr">
        {formatNumber(insight.totalInGroup)}
      </span>
    </p>
  );
}

interface ResearchOrgInsightCardsProps {
  insights: AdminResearcherOrgInsight[];
}

export function ResearchOrgInsightCards({ insights }: ResearchOrgInsightCardsProps) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <TrendingDown className="h-4 w-4 text-primary" />
        <h2 className="text-sm font-semibold text-slate-800">مؤشرات التشكيلات والأقسام</h2>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
        {insights.map((insight) => {
          const Icon = insightIcons[insight.id] ?? BookOpen;
          const styles = insightStyles[insight.id];
          const hasData = insight.groupName !== "—" && insight.totalInGroup > 0;

          return (
            <Card
              key={insight.id}
              className={cn(
                "gap-0 border border-slate-100 bg-white py-0 shadow-sm sm:min-h-[132px] sm:gap-6 sm:py-6 sm:shadow-sm",
                styles.border
              )}
            >
              <CardContent className="flex h-full flex-col p-2.5 sm:p-4">
                <div className="mb-1.5 flex items-start justify-between gap-2 sm:mb-3">
                  <div className={cn("shrink-0 rounded-lg p-1.5 sm:p-2", styles.iconBg)}>
                    <Icon className={cn("h-3.5 w-3.5 sm:h-4 sm:w-4", styles.iconColor)} />
                  </div>
                  {hasData && insight.totalInGroup > 0 && (
                    <span className="text-xs tabular-nums text-slate-500" dir="ltr">
                      {formatNumber(
                        Math.round((insight.count / insight.totalInGroup) * 100)
                      )}
                      %
                    </span>
                  )}
                </div>

                <h3 className="text-xs font-semibold leading-snug text-slate-700 ">{insight.title}</h3>
                <p className="mt-1 hidden text-xs leading-relaxed text-slate-500 sm:block">{insight.description}</p>

                <p className="mt-auto line-clamp-2 pt-2 text-sm font-bold leading-snug text-slate-900 sm:pt-3 sm:text-base">
                  {insight.groupName}
                </p>

                {hasData ? (
                  <InsightCountLine insight={insight} />
                ) : (
                  <p className="text-xs text-slate-500 mt-1">لا توجد بيانات كافية</p>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
