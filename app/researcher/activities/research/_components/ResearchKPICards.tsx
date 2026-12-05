"use client";

import { Card, CardContent } from "@/components/ui/card";
import {
  BookOpen,
  CheckCircle2,
  Loader2,
  FileEdit,
  Database,
  Percent,
  DownloadCloud,
  type LucideIcon,
} from "lucide-react";
import type { ResearchStats } from "@/lib/research/researchStats";

type KpiItem = {
  id: string;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  color: string;
  softBg: string;
  softText: string;
  value: string;
  accent?: "teal";
};

export function ResearchKPICards({
  stats,
  extractedCount = 0,
}: {
  stats: ResearchStats;
  extractedCount?: number;
}) {
  const combinedTotal = stats.totals.total + extractedCount;

  const items: KpiItem[] = [
    {
      id: "total",
      label: "إجمالي البحوث",
      shortLabel: "الإجمالي",
      icon: BookOpen,
      color: "bg-blue-500",
      softBg: "bg-blue-50",
      softText: "text-blue-600",
      value: String(combinedTotal),
    },
    {
      id: "completed",
      label: "منجز",
      shortLabel: "منجز",
      icon: CheckCircle2,
      color: "bg-green-500",
      softBg: "bg-green-50",
      softText: "text-green-600",
      value: String(stats.totals.completed),
    },
    {
      id: "inProgress",
      label: "غير منجز",
      shortLabel: "غير منجز",
      icon: Loader2,
      color: "bg-amber-500",
      softBg: "bg-amber-50",
      softText: "text-amber-600",
      value: String(stats.totals.inProgress),
    },
    {
      id: "published",
      label: "منشور",
      shortLabel: "منشور",
      icon: FileEdit,
      color: "bg-purple-500",
      softBg: "bg-purple-50",
      softText: "text-purple-600",
      value: String(stats.totals.published),
    },
    {
      id: "scopus",
      label: "سكوبس",
      shortLabel: "سكوبس",
      icon: Database,
      color: "bg-cyan-500",
      softBg: "bg-cyan-50",
      softText: "text-cyan-600",
      value: String(stats.totals.scopus),
    },
    {
      id: "avgProgress",
      label: "متوسط التقدّم",
      shortLabel: "متوسط التقدّم",
      icon: Percent,
      color: "bg-slate-600",
      softBg: "bg-slate-100",
      softText: "text-slate-600",
      value: `${stats.totals.avgProgressInProgress}%`,
    },
    {
      id: "extracted",
      label: "بحوث مستخرجة",
      shortLabel: "بحوث مستخرجة",
      icon: DownloadCloud,
      color: "bg-teal-600",
      softBg: "bg-teal-50",
      softText: "text-teal-600",
      value: String(extractedCount),
      accent: "teal",
    },
  ];

  return (
    <>
      {/* موبايل */}
      <div className="grid grid-cols-2 gap-2 md:hidden">
        {items.map(({ id, shortLabel, icon: Icon, softBg, softText, value, accent }) => (
          <div
            key={id}
            className={`flex h-full min-w-0 items-center gap-2.5 rounded-xl border bg-white p-2.5 shadow-sm ${
              accent === "teal"
                ? "col-span-2 border-teal-100"
                : "border-slate-100"
            }`}
          >
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${softBg}`}
            >
              <Icon className={`h-4 w-4 ${softText}`} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-base font-bold leading-none tabular-nums text-gray-900">
                {value}
              </div>
              <p className="mt-1 truncate text-[10px] leading-tight text-slate-500">
                {shortLabel}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* حاسوب */}
      <div className="hidden md:grid md:grid-cols-4 xl:grid-cols-7 gap-2 sm:gap-3">
        {items.map(({ id, label, icon: Icon, color, value, accent }) => (
          <Card
            key={id}
            className={`h-full gap-0 overflow-hidden rounded-xl bg-white shadow-lg transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl ${
              accent === "teal" ? "border-teal-100" : "border-slate-100"
            }`}
          >
            <CardContent className="flex h-full flex-col p-2.5 sm:p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className={`shrink-0 rounded-lg p-1.5 ${color}`}>
                  <Icon className="h-3.5 w-3.5 text-white" />
                </div>
                <div className="min-w-0 text-end text-lg font-black leading-none tabular-nums text-gray-900 sm:text-xl">
                  {value}
                </div>
              </div>
              <p className="mt-auto line-clamp-2 min-h-[2.25rem] text-[11px] leading-snug text-slate-500 sm:text-xs">
                {label}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>
    </>
  );
}
