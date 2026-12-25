"use client";

import { Card, CardContent } from "@/components/ui/card";
import {
  BookOpen,
  CheckCircle2,
  Loader2,
  FileEdit,
  FileX,
  Database,
  Globe,
  MapPin,
  User,
  Percent,
  Users,
  ClipboardList,
  ClipboardX,
} from "lucide-react";
import type { AdminResearchStats } from "@/lib/admin/researchTypes";
import { formatNumber } from "@/lib/utils";

const cards: Array<{
  key: keyof AdminResearchStats;
  label: string;
  icon: typeof BookOpen;
  border: string;
  iconBg: string;
  iconColor: string;
  suffix?: string;
}> = [
  { key: "total", label: "إجمالي البحوث", icon: BookOpen, border: "border-slate-200", iconBg: "bg-blue-50", iconColor: "text-blue-600" },
  { key: "planned", label: "مخططة", icon: ClipboardList, border: "border-slate-200", iconBg: "bg-blue-50", iconColor: "text-blue-600" },
  { key: "unplanned", label: "غير مخططة", icon: ClipboardX, border: "border-slate-200", iconBg: "bg-blue-50", iconColor: "text-slate-600" },
  { key: "completed", label: "منجزة", icon: CheckCircle2, border: "border-slate-200", iconBg: "bg-blue-50", iconColor: "text-blue-600" },
  { key: "inProgress", label: "غير منجزة", icon: Loader2, border: "border-slate-200", iconBg: "bg-blue-50", iconColor: "text-blue-600" },
  { key: "published", label: "منشورة", icon: FileEdit, border: "border-slate-200", iconBg: "bg-blue-50", iconColor: "text-blue-600" },
  { key: "unpublished", label: "غير منشورة", icon: FileX, border: "border-slate-200", iconBg: "bg-blue-50", iconColor: "text-blue-600" },
  { key: "international", label: "عالمية", icon: Globe, border: "border-slate-200", iconBg: "bg-blue-50", iconColor: "text-blue-600" },
  { key: "local", label: "محلية", icon: MapPin, border: "border-slate-200", iconBg: "bg-blue-50", iconColor: "text-blue-600" },
  { key: "individual", label: "فردية", icon: User, border: "border-slate-200", iconBg: "bg-blue-50", iconColor: "text-blue-600" },
  { key: "scopus", label: "سكوبس", icon: Database, border: "border-slate-200", iconBg: "bg-blue-50", iconColor: "text-blue-600" },
  { key: "isi", label: "ISI / Thomson", icon: Database, border: "border-slate-200", iconBg: "bg-blue-50", iconColor: "text-blue-600" },
  { key: "researchersWithResearch", label: "باحثون نشطون", icon: Users, border: "border-slate-200", iconBg: "bg-blue-50", iconColor: "text-blue-800" },
  { key: "avgProgressInProgress", label: "متوسط التقدّم", icon: Percent, border: "border-slate-200", iconBg: "bg-blue-50", iconColor: "text-slate-600", suffix: "%" },
];

interface ResearchStatsCardsProps {
  stats: AdminResearchStats;
  hiddenKeys?: Array<keyof AdminResearchStats>;
}

export const INTERNATIONAL_STATS_HIDDEN: Array<keyof AdminResearchStats> = [
  "avgProgressInProgress",
  "unpublished",
  "inProgress",
  "local",
];

export function ResearchStatsCards({ stats, hiddenKeys = [] }: ResearchStatsCardsProps) {
  const hidden = new Set(hiddenKeys);
  const visibleCards = cards.filter(({ key }) => !hidden.has(key));
  const gridCols =
    visibleCards.length <= 5
      ? "grid-cols-2 sm:grid-cols-3 xl:grid-cols-5"
      : visibleCards.length <= 10
        ? "grid-cols-2 sm:grid-cols-4 xl:grid-cols-5"
        : "grid-cols-2 sm:grid-cols-4 xl:grid-cols-7";

  return (
    <div className={`grid gap-3 ${gridCols}`}>
        {visibleCards.map(({ key, label, icon: Icon, border, iconBg, iconColor, suffix }) => (
          <Card
            key={key}
            className={`py-0 gap-0 border border-slate-100 bg-white shadow-sm min-h-[92px] ${border}`}
          >
            <CardContent className="p-3">
              <div className="flex items-start justify-between gap-1">
                <div className={`p-1.5 rounded-lg ${iconBg}`}>
                  <Icon className={`h-3.5 w-3.5 ${iconColor}`} />
                </div>
                <span className="text-lg font-bold text-slate-900 leading-none tabular-nums" dir="ltr">
                  {formatNumber(stats[key])}
                  {suffix ?? ""}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-2 leading-tight">{label}</p>
            </CardContent>
          </Card>
        ))}
    </div>
  );
}
