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
      {/* هاتف: ثلاثة مؤشرات أفقية بلا أيقونات، مفصولة بخطوط */}
      <div className="md:hidden overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-sm">
        <div className="flex items-stretch divide-x divide-x-reverse divide-slate-200/90">
          <div className="min-w-0 flex-1 px-2 py-2 text-center">
            <p className="text-[9px] font-medium text-slate-500 leading-none mb-1">
              أقوى تصنيف
            </p>
            <p
              className={cn(
                "text-[11px] font-bold leading-snug truncate",
                indexingLabel === "لا يوجد بحث مصنّف"
                  ? "text-slate-400"
                  : "text-sky-900"
              )}
              title={indexingLabel}
            >
              {indexingLabel}
            </p>
          </div>
          <div className="min-w-0 flex-1 px-2 py-2 text-center">
            <p className="text-[9px] font-medium text-slate-500 leading-none mb-1">
              أكثر نشاط
            </p>
            <p
              className={cn(
                "text-[11px] font-bold leading-snug truncate",
                activityLabel === "لا يوجد نشاط بعد"
                  ? "text-slate-400"
                  : "text-violet-900"
              )}
              title={activityLabel}
            >
              {activityLabel}
            </p>
          </div>
          <div className="min-w-0 flex-1 px-2 py-2 text-center">
            <p className="text-[9px] font-medium text-slate-500 leading-none mb-1">
              آخر تحديث
            </p>
            <p
              className="text-[11px] font-bold leading-snug text-slate-800 truncate"
              title={updateLabel}
            >
              {updateLabel}
            </p>
          </div>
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
