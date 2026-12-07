"use client";

import { Award, Calendar, Activity, DownloadCloud } from "lucide-react";
import { cn } from "@/lib/utils";

interface KpiRowProps {
  topIndexing: string;
  topActivity: string;
  lastUpdate?: string;
  extractedCount?: number;
}

function displayOrEmpty(value: string, emptyLabel: string) {
  const trimmed = value?.trim();
  if (!trimmed || trimmed === "—" || trimmed === "-") return emptyLabel;
  return trimmed;
}

function fmtCount(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-US").format(value);
}

export function KpiRow({
  topIndexing,
  topActivity,
  lastUpdate,
  extractedCount = 0,
}: KpiRowProps) {
  const indexingLabel = displayOrEmpty(topIndexing, "لا يوجد بحث مصنّف");
  const activityLabel = displayOrEmpty(topActivity, "لا يوجد نشاط بعد");
  const updateLabel = displayOrEmpty(lastUpdate ?? "", "لا يوجد تحديث");
  const extractedLabel = fmtCount(extractedCount);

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

      {/* حاسوب فقط: شريط مؤشرات رسمي مضغوط + البحوث المستخرجة */}
      <div className="hidden md:block overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="grid grid-cols-4 divide-x divide-x-reverse divide-slate-200">
          <div className="flex items-center gap-2.5 px-3.5 py-2.5 min-w-0">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <Award className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-slate-400 leading-none">
                أقوى تصنيف
              </p>
              <p
                className={cn(
                  "mt-1 text-sm font-semibold leading-snug truncate",
                  indexingLabel === "لا يوجد بحث مصنّف"
                    ? "text-slate-400"
                    : "text-slate-800"
                )}
                title={indexingLabel}
              >
                {indexingLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 px-3.5 py-2.5 min-w-0">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-700">
              <Activity className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-slate-400 leading-none">
                أكثر نشاط
              </p>
              <p
                className={cn(
                  "mt-1 text-sm font-semibold leading-snug truncate",
                  activityLabel === "لا يوجد نشاط بعد"
                    ? "text-slate-400"
                    : "text-slate-800"
                )}
                title={activityLabel}
              >
                {activityLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 px-3.5 py-2.5 min-w-0">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
              <DownloadCloud className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-slate-400 leading-none">
                بحوث مستخرجة
              </p>
              <p
                className="mt-1 text-sm font-semibold tabular-nums leading-snug text-slate-800 truncate"
                title="من ORCID وScopus وGoogle Scholar دون تكرار"
              >
                {extractedLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 px-3.5 py-2.5 min-w-0">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
              <Calendar className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-slate-400 leading-none">
                آخر تحديث
              </p>
              <p
                className="mt-1 text-sm font-semibold leading-snug text-slate-800 truncate"
                title={updateLabel}
              >
                {updateLabel}
              </p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
