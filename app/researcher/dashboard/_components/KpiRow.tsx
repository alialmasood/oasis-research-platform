"use client";

import { Badge } from "@/components/ui/badge";
import { Award, Calendar, Activity } from "lucide-react";
import { cn } from "@/lib/utils";

interface KpiRowProps {
  topIndexing: string;
  topActivity: string;
  lastUpdate?: string;
}

function displayOrEmpty(value: string, emptyLabel: string) {
  const trimmed = value?.trim();
  if (!trimmed || trimmed === "—" || trimmed === "-") return emptyLabel;
  return trimmed;
}

export function KpiRow({
  topIndexing,
  topActivity,
  lastUpdate,
}: KpiRowProps) {
  const indexingLabel = displayOrEmpty(topIndexing, "لا يوجد بحث مصنّف");
  const activityLabel = displayOrEmpty(topActivity, "لا يوجد نشاط بعد");
  const updateLabel = displayOrEmpty(lastUpdate ?? "", "لا يوجد تحديث");

  return (
    <>
      {/* هاتف: لوحة موحّدة بدون تكرار النقاط */}
      <div className="md:hidden overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
        <div className="flex items-center gap-3 bg-sky-50/60 px-3 py-2.5 border-b border-slate-100">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-500 text-white shadow-sm">
            <Award className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1 flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-sky-900/80 shrink-0">
              أقوى تصنيف
            </p>
            <span
              className={cn(
                "max-w-[62%] truncate rounded-lg border px-2 py-1 text-[11px] font-bold",
                indexingLabel === "لا يوجد بحث مصنّف"
                  ? "border-slate-200 bg-slate-50 text-slate-500"
                  : "border-sky-200/80 bg-sky-500/10 text-sky-900"
              )}
              title={indexingLabel}
            >
              {indexingLabel}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 bg-violet-50/60 px-3 py-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-500 text-white shadow-sm">
            <Activity className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1 flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-violet-900/80 shrink-0">
              أكثر نشاط
            </p>
            <span
              className={cn(
                "max-w-[62%] truncate rounded-lg border px-2 py-1 text-[11px] font-bold",
                activityLabel === "لا يوجد نشاط بعد"
                  ? "border-slate-200 bg-slate-50 text-slate-500"
                  : "border-violet-200/80 bg-violet-500/10 text-violet-900"
              )}
              title={activityLabel}
            >
              {activityLabel}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/80 px-3 py-1.5">
          <span className="inline-flex items-center gap-1.5 text-[10px] text-slate-500">
            <Calendar className="h-3 w-3 shrink-0" />
            آخر تحديث
          </span>
          <span className="text-[11px] font-semibold tabular-nums text-slate-700 truncate">
            {updateLabel}
          </span>
        </div>
      </div>

      {/* حاسوب: بدون تكرار النقاط (موجودة في رأس القسم) */}
      <div className="hidden md:flex md:items-center md:gap-2 md:flex-wrap">
        <div className="min-w-0 overflow-hidden bg-white rounded-md border border-slate-200 shadow-sm p-2.5 h-9 flex items-center gap-1.5">
          <Award className="h-3.5 w-3.5 flex-shrink-0 text-blue-600" />
          <span className="text-xs font-medium text-slate-600 whitespace-nowrap">
            أقوى تصنيف
          </span>
          <Badge className="h-4 max-w-full px-1.5 text-[10px] bg-blue-50 text-blue-700 border-blue-200 truncate inline-flex">
            {topIndexing}
          </Badge>
        </div>

        <div className="min-w-0 overflow-hidden bg-white rounded-md border border-slate-200 shadow-sm p-2.5 h-9 flex items-center gap-1.5">
          <Activity className="h-3.5 w-3.5 flex-shrink-0 text-purple-600" />
          <span className="text-xs font-medium text-slate-600 whitespace-nowrap">
            أكثر نشاط
          </span>
          <Badge className="h-4 max-w-full px-1.5 text-[10px] bg-purple-50 text-purple-700 border-purple-200 truncate inline-flex">
            {topActivity}
          </Badge>
        </div>

        <div className="min-w-0 overflow-hidden bg-white rounded-md border border-slate-200 shadow-sm p-2.5 h-9 flex items-center gap-1.5">
          <Calendar className="h-3.5 w-3.5 flex-shrink-0 text-slate-500" />
          <span className="text-xs font-medium text-slate-600 whitespace-nowrap">
            آخر تحديث
          </span>
          <span className="text-xs text-slate-500 truncate">{lastUpdate}</span>
        </div>
      </div>
    </>
  );
}
