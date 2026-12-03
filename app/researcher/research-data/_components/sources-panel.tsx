"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, Info } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  AVAILABILITY_LABELS,
  COMPLETENESS_LABELS,
  METRIC_LABELS,
  SourceMark,
  cardShell,
  fmtDate,
  fmtNum,
  sourceLabel,
  translateSourceError,
  type AnalyticsSource,
  type AnalyticsSourceState,
  type MetricCell,
} from "./analytics-shared";
import { cn } from "@/lib/utils";

export type SourcesPanelProps = {
  sources: AnalyticsSource[];
  sourceStates: AnalyticsSourceState[];
};

const COMPARED = ["SCOPUS", "OPENALEX", "ORCID", "SEMANTIC_SCHOLAR", "OASIS_CALCULATED"] as const;
const METRIC_ORDER = ["PUBLICATIONS_COUNT", "CITATIONS_COUNT", "H_INDEX", "I10_INDEX"] as const;

function availabilityTone(a: string | undefined) {
  switch (a) {
    case "AVAILABLE":
      return "border-emerald-200 bg-emerald-50 text-emerald-700";
    case "PARTIAL":
      return "border-amber-200 bg-amber-50 text-amber-800";
    case "ERROR":
    case "RATE_LIMITED":
      return "border-red-200 bg-red-50 text-red-700";
    default:
      return "border-slate-200 bg-slate-50 text-slate-500";
  }
}

function CellValue({
  cell,
  unofficial,
}: {
  cell: MetricCell | undefined;
  unofficial?: boolean;
}) {
  if (!cell || cell.value == null) {
    return <span className="text-slate-300">—</span>;
  }
  const incomplete = cell.completeness && cell.completeness !== "FULL";
  return (
    <span className="break-all tabular-nums font-medium text-slate-800" dir="ltr">
      {fmtNum(cell.value)}
      {incomplete ? (
        <span className="ms-1 text-[10px] font-normal text-amber-700">
          ({COMPLETENESS_LABELS[cell.completeness!] ?? cell.completeness} — غير نهائي)
        </span>
      ) : null}
      {unofficial ? (
        <span className="ms-1 text-[10px] font-normal text-slate-400">غير رسمي</span>
      ) : null}
    </span>
  );
}

function SourceCard({
  source,
  data,
  state,
}: {
  source: string;
  data?: AnalyticsSource;
  state?: AnalyticsSourceState;
}) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const isOasis = source === "OASIS_CALCULATED";
  const isScopus = source === "SCOPUS";
  const availability = state?.availability ?? (isOasis ? "AVAILABLE" : undefined);
  const hasData = Boolean(data?.providerReported || data?.locallyCalculated);
  const userError = translateSourceError(state?.lastErrorCode, state?.sanitizedError);
  const listComplete =
    state?.truncationStatus === "NOT_TRUNCATED"
      ? "مكتملة"
      : state?.truncationStatus === "TRUNCATED"
        ? "مقتطعة"
        : "—";
  const citationComplete = state?.completeness
    ? COMPLETENESS_LABELS[state.completeness] ?? state.completeness
    : "—";

  return (
    <Card className={cn(cardShell, "flex h-full w-full min-w-0 flex-col gap-0 py-0 shadow-none")}>
      <CardHeader className="space-y-2 border-b border-slate-100 px-3.5 py-3 sm:px-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <SourceMark source={source} />
            <div className="min-w-0">
              <CardTitle className="truncate text-[15px] font-semibold text-slate-900" dir="ltr">
                {sourceLabel(source)}
              </CardTitle>
              {isOasis ? (
                <p className="text-[10px] text-slate-500">محسوب محلياً · مرجع OpenAlex</p>
              ) : null}
              {isScopus ? (
                <p className="text-[10px] text-amber-700">المؤشرات المحلية غير رسمية</p>
              ) : null}
            </div>
          </div>
          <Badge variant="outline" className={cn("shrink-0 text-[10px]", availabilityTone(availability))}>
            {availability ? AVAILABILITY_LABELS[availability] ?? availability : "غير مربوط"}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-3 px-3.5 py-3 sm:px-4">
        {hasData ? (
          <>
            {/* Mobile stacked metrics */}
            <div className="space-y-2 sm:hidden">
              {METRIC_ORDER.map((k) => (
                <div
                  key={k}
                  className="rounded-lg border border-slate-100 bg-slate-50/40 px-2.5 py-2"
                >
                  <p className="text-[11px] font-medium text-slate-500">{METRIC_LABELS[k]}</p>
                  <div className="mt-1.5 grid grid-cols-2 gap-2 text-[11px]">
                    <div className="min-w-0">
                      <p className="text-slate-400">{isOasis ? "—" : "رسمي"}</p>
                      <div className="mt-0.5">
                        <CellValue cell={data?.providerReported?.[k]} />
                      </div>
                    </div>
                    <div className="min-w-0">
                      <p className="text-slate-400">محلي</p>
                      <div className="mt-0.5">
                        <CellValue cell={data?.locallyCalculated?.[k]} unofficial={isScopus} />
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop table */}
            <div className="hidden overflow-hidden rounded-lg border border-slate-100 sm:block">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50/80 text-slate-500">
                    <th className="px-2.5 py-1.5 text-right font-medium">المؤشر</th>
                    <th className="px-2.5 py-1.5 text-right font-medium">
                      {isOasis ? "—" : "رسمي من المصدر"}
                    </th>
                    <th className="px-2.5 py-1.5 text-right font-medium">محلي</th>
                  </tr>
                </thead>
                <tbody>
                  {METRIC_ORDER.map((k) => (
                    <tr key={k} className="border-t border-slate-100">
                      <td className="px-2.5 py-1.5 text-slate-600">{METRIC_LABELS[k]}</td>
                      <td className="px-2.5 py-1.5">
                        <CellValue cell={data?.providerReported?.[k]} />
                      </td>
                      <td className="px-2.5 py-1.5">
                        <CellValue cell={data?.locallyCalculated?.[k]} unofficial={isScopus} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/50 px-3 py-4 text-center text-xs text-slate-500">
            لا مؤشرات مخزّنة بعد
          </div>
        )}

        <div className="mt-auto">
          <Button
            type="button"
            variant="ghost"
            onClick={() => setDetailsOpen((v) => !v)}
            className="h-10 w-full justify-between px-2 text-xs text-slate-600 touch-manipulation sm:h-8"
            aria-expanded={detailsOpen}
          >
            تفاصيل المصدر
            {detailsOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </Button>
          {detailsOpen ? (
            <dl className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-lg border border-slate-100 bg-slate-50/50 px-2.5 py-2 text-[11px]">
              <dt className="text-slate-500">آخر نجاح</dt>
              <dd className="break-all text-slate-700 tabular-nums" dir="ltr" style={{ textAlign: "right" }}>
                {fmtDate(state?.lastSuccessfulSyncAt)}
              </dd>
              <dt className="text-slate-500">اكتمال القائمة</dt>
              <dd className="text-slate-700">{listComplete}</dd>
              <dt className="text-slate-500">اكتمال الاستشهادات</dt>
              <dd className="text-slate-700">{citationComplete}</dd>
            </dl>
          ) : null}
        </div>

        {userError ? (
          <p className="rounded-md border border-amber-100 bg-amber-50/70 px-2.5 py-1.5 text-[11px] leading-relaxed text-amber-900">
            {userError}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function SourcesPanel({ sources, sourceStates }: SourcesPanelProps) {
  const dataBySource = new Map(sources.map((s) => [s.source, s]));
  const stateBySource = new Map(sourceStates.map((s) => [s.source, s]));

  return (
    <div className="min-w-0 max-w-full space-y-4 overflow-x-hidden pb-2">
      <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-xs text-slate-600">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
        <p className="leading-relaxed">
          تُعرض أرقام كل مصدر بشكل منفصل دون خلط الاستشهادات. «—» تعني غير متاح وليست صفراً.
          المؤشرات ذات اكتمال جزئي تُعرض كغير نهائية.
        </p>
      </div>
      <div className="grid grid-cols-1 items-stretch gap-3 md:grid-cols-2 xl:grid-cols-3">
        {COMPARED.map((src) => (
          <SourceCard
            key={src}
            source={src}
            data={dataBySource.get(src)}
            state={stateBySource.get(src)}
          />
        ))}
      </div>
    </div>
  );
}
