"use client";

import { Loader2, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  AVAILABILITY_LABELS,
  SYNC_STATUS_LABELS,
  cardShell,
  fmtDate,
  sourceLabel,
  type AnalyticsSourceState,
} from "./analytics-shared";
import { cn } from "@/lib/utils";

export type SyncPanelProps = {
  syncStatus: string;
  lastSuccessAt: string | null;
  sourceStates: AnalyticsSourceState[];
  progress?: { percent: number | null; message?: string | null } | null;
  refreshing: boolean;
  onRefresh: () => void;
  notice?: { kind: "success" | "error"; text: string } | null;
  /** True only when an active PENDING/RUNNING job exists. */
  syncActive?: boolean;
  displayIsStale?: boolean;
  waitReason?: string | null;
};

const PRIMARY = new Set(["ORCID", "OPENALEX", "SCOPUS", "SEMANTIC_SCHOLAR"]);

function syncQuality(states: AnalyticsSourceState[]): {
  label: string;
  tone: string;
} {
  const relevant = states.filter((s) => PRIMARY.has(s.source));
  if (!relevant.length) return { label: "لا بيانات مصادر", tone: "border-slate-200 bg-slate-50 text-slate-600" };
  const ok = relevant.filter((s) => s.availability === "AVAILABLE" && s.lastSuccessfulSyncAt);
  const partial = relevant.some(
    (s) => s.availability === "PARTIAL" || s.availability === "ERROR" || s.availability === "RATE_LIMITED"
  );
  if (ok.length === relevant.length && !partial) {
    return { label: "مزامنة كاملة", tone: "border-emerald-200 bg-emerald-50 text-emerald-700" };
  }
  if (ok.length > 0 || partial) {
    return { label: "مزامنة جزئية", tone: "border-amber-200 bg-amber-50 text-amber-800" };
  }
  return { label: "بانتظار المزامنة", tone: "border-slate-200 bg-slate-50 text-slate-600" };
}

function sourceDotTone(availability: string) {
  if (availability === "AVAILABLE") return "bg-emerald-500";
  if (availability === "PARTIAL") return "bg-amber-500";
  if (availability === "ERROR" || availability === "RATE_LIMITED") return "bg-red-500";
  return "bg-slate-300";
}

export function SyncPanel({
  syncStatus,
  lastSuccessAt,
  sourceStates,
  progress,
  refreshing,
  onRefresh,
  notice,
  syncActive,
  displayIsStale,
  waitReason,
}: SyncPanelProps) {
  const active =
    syncActive ?? (syncStatus === "PENDING" || syncStatus === "RUNNING");
  const statusLabel =
    displayIsStale && !active && syncStatus === "IDLE"
      ? SYNC_STATUS_LABELS.NEEDS_SYNC
      : SYNC_STATUS_LABELS[syncStatus] ?? syncStatus;
  const quality = syncQuality(sourceStates);
  const chips = sourceStates.filter((s) => PRIMARY.has(s.source));
  const busy = refreshing || active;

  return (
    <div className={cn(cardShell, "px-3 py-2.5 sm:px-4")}>
      {/* Mobile: compact stacked row */}
      <div className="flex flex-col gap-2.5 sm:hidden">
        <div className="flex items-center gap-2">
          <Button
            onClick={onRefresh}
            disabled={busy}
            className="h-11 min-w-[7.5rem] shrink-0 touch-manipulation bg-blue-600 px-4 text-sm text-white hover:bg-blue-700"
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            تحديث
          </Button>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge
                variant="outline"
                className={cn(
                  "h-7 gap-1 px-2 text-[11px] font-medium",
                  active
                    ? "border-blue-200 bg-blue-50 text-blue-700"
                    : syncStatus === "FAILED"
                      ? "border-red-200 bg-red-50 text-red-700"
                      : "border-slate-200 bg-slate-50 text-slate-600"
                )}
              >
                {active ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                {statusLabel}
              </Badge>
              <Badge variant="outline" className={cn("h-7 px-2 text-[11px] font-medium", quality.tone)}>
                {quality.label}
              </Badge>
            </div>
            <p className="truncate text-[11px] text-slate-500">
              آخر نجاح:{" "}
              <span className="font-medium text-slate-700 tabular-nums" dir="ltr">
                {fmtDate(lastSuccessAt)}
              </span>
            </p>
            {waitReason ? (
              <p className="text-[10px] leading-snug text-slate-500">{waitReason}</p>
            ) : null}
          </div>
        </div>

        {chips.length ? (
          <div className="flex flex-wrap gap-1.5">
            {chips.map((s) => (
              <span
                key={s.source}
                title={`${sourceLabel(s.source)}: ${AVAILABILITY_LABELS[s.availability] ?? s.availability}`}
                className="inline-flex h-7 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2 text-[10px] font-medium text-slate-600"
              >
                <span className={cn("h-1.5 w-1.5 rounded-full", sourceDotTone(s.availability))} />
                <span dir="ltr">{sourceLabel(s.source)}</span>
              </span>
            ))}
          </div>
        ) : null}
      </div>

      {/* Desktop / tablet: existing wrap layout */}
      <div className="hidden flex-wrap items-center gap-x-3 gap-y-2 sm:flex">
        <Button
          size="sm"
          onClick={onRefresh}
          disabled={busy}
          className="h-9 shrink-0 bg-blue-600 px-3 text-xs text-white hover:bg-blue-700"
        >
          {busy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          تحديث
        </Button>

        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1.5 text-[11px] text-slate-600">
          <Badge
            variant="outline"
            className={cn(
              "h-6 gap-1 font-medium",
              active
                ? "border-blue-200 bg-blue-50 text-blue-700"
                : syncStatus === "FAILED"
                  ? "border-red-200 bg-red-50 text-red-700"
                  : "border-slate-200 bg-slate-50 text-slate-600"
            )}
          >
            {active ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
            {statusLabel}
          </Badge>

          <Badge variant="outline" className={cn("h-6 font-medium", quality.tone)}>
            {quality.label}
          </Badge>

          <span className="text-slate-400">|</span>
          <span>
            آخر نجاح:{" "}
            <span className="font-medium text-slate-700 tabular-nums" dir="ltr">
              {fmtDate(lastSuccessAt)}
            </span>
          </span>
          {waitReason ? (
            <>
              <span className="text-slate-400">|</span>
              <span className="text-slate-500">{waitReason}</span>
            </>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {chips.map((s) => {
            const ok = s.availability === "AVAILABLE";
            const partial = s.availability === "PARTIAL";
            return (
              <Badge
                key={s.source}
                variant="outline"
                title={`${sourceLabel(s.source)}: ${AVAILABILITY_LABELS[s.availability] ?? s.availability}`}
                className={cn(
                  "h-6 px-1.5 text-[10px] font-medium",
                  ok
                    ? "border-emerald-200/80 bg-emerald-50/80 text-emerald-700"
                    : partial
                      ? "border-amber-200/80 bg-amber-50/80 text-amber-800"
                      : "border-slate-200 bg-slate-50 text-slate-500"
                )}
              >
                <span dir="ltr">{sourceLabel(s.source)}</span>
              </Badge>
            );
          })}
        </div>
      </div>

      {active || progress ? (
        <div className="mt-2 space-y-1">
          <Progress
            value={progress?.percent ?? undefined}
            className={cn("h-1.5", active && progress?.percent == null && "animate-pulse")}
          />
          <p className="text-[10px] text-slate-500">
            {progress?.message ||
              (progress?.percent != null
                ? `${Math.round(progress.percent)}%`
                : "المزامنة جارية دون انتظار المصادر الخارجية في الصفحة…")}
          </p>
        </div>
      ) : null}

      {notice ? (
        <p
          className={cn(
            "mt-2 rounded-md border px-2.5 py-1.5 text-[11px] leading-relaxed",
            notice.kind === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-red-200 bg-red-50 text-red-700"
          )}
          role="status"
        >
          {notice.text}
        </p>
      ) : null}
    </div>
  );
}
