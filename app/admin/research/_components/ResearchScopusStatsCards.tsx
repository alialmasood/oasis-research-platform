"use client";

import { Card, CardContent } from "@/components/ui/card";
import { Database, Users } from "lucide-react";
import type { ResearchStats } from "@/lib/research/researchStats";
import type { AdminResearchStats } from "@/lib/admin/researchTypes";
import { cn, formatNumber } from "@/lib/utils";

interface ResearchScopusStatsCardsProps {
  stats: AdminResearchStats;
  chartStats: ResearchStats;
}

const quartileCards = [
  { key: "Q1" as const, label: "Q1", border: "border-slate-200", iconBg: "bg-blue-50", iconColor: "text-blue-600" },
  { key: "Q2" as const, label: "Q2", border: "border-slate-200", iconBg: "bg-blue-50", iconColor: "text-blue-600" },
  { key: "Q3" as const, label: "Q3", border: "border-slate-200", iconBg: "bg-blue-50", iconColor: "text-blue-600" },
  { key: "Q4" as const, label: "Q4", border: "border-slate-200", iconBg: "bg-blue-50", iconColor: "text-blue-600" },
];

type StatCard = {
  label: string;
  value: number;
  icon: typeof Database;
  border: string;
  iconBg: string;
  iconColor: string;
};

function StatCardItem({ label, value, icon: Icon, border, iconBg, iconColor }: StatCard) {
  return (
    <Card
      className={cn(
        "min-h-0 min-w-0 gap-0 border border-slate-100 bg-white py-0 shadow-sm sm:min-h-[88px] sm:shadow-sm",
        border
      )}
    >
      <CardContent className="p-2 sm:p-3">
        <div className="flex items-start justify-between gap-1">
          <div className={cn("shrink-0 rounded-lg p-1.5", iconBg)}>
            <Icon className={cn("h-3.5 w-3.5", iconColor)} />
          </div>
          <span className="text-base font-bold leading-none tabular-nums text-slate-900 sm:text-lg" dir="ltr">
            {formatNumber(value)}
          </span>
        </div>
        <p className="mt-1.5 text-xs leading-tight text-slate-500 sm:mt-2">{label}</p>
      </CardContent>
    </Card>
  );
}

export function ResearchScopusStatsCards({ stats, chartStats }: ResearchScopusStatsCardsProps) {
  const q = chartStats.scopusQuartiles;

  const summaryCards: StatCard[] = [
    { label: "إجمالي سكوبس", value: stats.total, icon: Database, border: "border-slate-200", iconBg: "bg-blue-50", iconColor: "text-blue-600" },
    { label: "باحثون", value: stats.researchersWithResearch, icon: Users, border: "border-slate-200", iconBg: "bg-blue-50", iconColor: "text-blue-600" },
  ];

  const quartileStatCards: StatCard[] = quartileCards.map(({ key, label, border, iconBg, iconColor }) => ({
    label,
    value: q[key],
    icon: Database,
    border,
    iconBg,
    iconColor,
  }));

  const allCards = [...summaryCards, ...quartileStatCards];

  return (
    <div className="space-y-3">
      <h2 className="text-sm font-semibold text-slate-700">ملخص بحوث SCOPUS</h2>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-6 sm:gap-3">
        {allCards.map((card) => (
          <StatCardItem key={card.label} {...card} />
        ))}
      </div>
    </div>
  );
}
