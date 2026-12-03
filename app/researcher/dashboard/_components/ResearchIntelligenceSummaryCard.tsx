"use client";

import Link from "next/link";
import { ArrowLeft, BookOpenCheck, Clock3, FileSearch, Quote, TrendingUp } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type { IntelligenceDashboardSummary } from "@/lib/research/intelligence/read/approvedExtracted";

function fmt(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return v.toLocaleString("en-US");
}

function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("ar", { dateStyle: "medium", timeStyle: "short" });
}

export function ResearchIntelligenceSummaryCard({
  summary,
}: {
  summary: IntelligenceDashboardSummary;
}) {
  if (!summary.enabled) return null;

  return (
    <Card className="min-w-0 gap-3 overflow-hidden border-slate-200/80 py-4 shadow-sm">
      <CardHeader className="flex-col items-stretch gap-3 space-y-0 px-3 pb-0 sm:flex-row sm:items-start sm:justify-between sm:px-4">
        <div className="min-w-0 space-y-1">
          <CardTitle className="text-sm font-semibold text-slate-900">
            ملخص تحليلات البحث
          </CardTitle>
          <p className="text-[11px] leading-relaxed text-slate-500">
            بيانات مخزّنة فقط · {summary.metricScopeLabel}
          </p>
        </div>
        <Button asChild variant="outline" className="h-11 w-full shrink-0 touch-manipulation text-xs sm:h-8 sm:w-auto">
          <Link href="/researcher/research-data">
            تحليلات البحث
            <ArrowLeft className="h-3.5 w-3.5" />
          </Link>
        </Button>
      </CardHeader>
      <CardContent className="space-y-3 px-3 sm:px-4">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Metric
            icon={BookOpenCheck}
            label="مؤكد من الباحث"
            value={fmt(summary.confirmedPublications)}
          />
          <Metric
            icon={Quote}
            label="الاستشهادات المعروفة"
            value={fmt(summary.citations)}
            hint={summary.citationSourceLabel}
          />
          <Metric
            icon={TrendingUp}
            label="H-Index"
            value={fmt(summary.hIndex)}
            hint={`${summary.citationSourceLabel} · ${summary.metricScopeLabel}`}
          />
          <Metric
            icon={FileSearch}
            label="يحتاج مراجعة"
            value={fmt(summary.needsReview)}
          />
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
          <span className="inline-flex min-w-0 items-center gap-1">
            <Clock3 className="h-3.5 w-3.5 shrink-0" />
            <span className="min-w-0">
              آخر تحديث:{" "}
              <span className="font-medium tabular-nums text-slate-700" dir="ltr">
                {fmtDate(summary.lastSuccessAt)}
              </span>
            </span>
          </span>
          <span className="text-slate-300">·</span>
          <span>مكتشف: {fmt(summary.discovered)}</span>
          <span className="text-slate-300">·</span>
          <span>مرفوض: {fmt(summary.rejected)}</span>
        </div>
      </CardContent>
    </Card>
  );
}

function Metric({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: typeof Quote;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="min-w-0 rounded-lg border border-slate-100 bg-slate-50/50 px-2.5 py-2">
      <div className="flex min-w-0 items-center gap-1.5 text-[10px] text-slate-500">
        <Icon className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">{label}</span>
      </div>
      <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900" dir="ltr">
        {value}
      </p>
      {hint ? <p className="break-words text-[10px] leading-snug text-slate-400">{hint}</p> : null}
    </div>
  );
}
