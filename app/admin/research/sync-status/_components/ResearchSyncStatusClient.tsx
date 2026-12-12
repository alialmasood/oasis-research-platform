"use client";

import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { AdminResearchSyncRow } from "@/lib/admin/researchSyncStatus";

function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("ar", { dateStyle: "medium", timeStyle: "short" });
}

const STATUS_AR: Record<string, string> = {
  IDLE: "خامل",
  PENDING: "بالانتظار",
  RUNNING: "جارٍ",
  SUCCEEDED: "مكتمل",
  FAILED: "فشل",
};

export function ResearchSyncStatusClient({
  rows,
  totals,
}: {
  rows: AdminResearchSyncRow[];
  totals: {
    profiles: number;
    pendingJobs: number;
    failedJobs: number;
    runningJobs: number;
  };
}) {
  return (
    <div className="space-y-4" dir="rtl">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        <Stat label="ملفات تحليلات" value={totals.profiles} />
        <Stat label="مهام معلّقة" value={totals.pendingJobs} />
        <Stat label="مهام جارية" value={totals.runningJobs} />
        <Stat label="مهام فاشلة" value={totals.failedJobs} />
      </div>

      {rows.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-8 text-center text-sm text-slate-500">
          لا توجد ملفات تحليلات بحثية مخزّنة بعد.
        </div>
      ) : (
        <>
          <div className="space-y-2 md:hidden sm:space-y-2.5">
            {rows.map((r) => (
              <article
                key={r.userId}
                className="rounded-xl border border-slate-200 bg-white p-3 sm:p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="break-words text-sm font-medium text-slate-900">{r.name}</p>
                    <p className="truncate text-[11px] text-slate-500" dir="ltr">
                      {r.email}
                    </p>
                    {r.entity ? (
                      <p className="mt-0.5 text-[11px] text-slate-400 sm:hidden">{r.entity}</p>
                    ) : null}
                  </div>
                  <Badge variant="outline" className="shrink-0 text-[10px]">
                    {STATUS_AR[r.syncStatus] ?? r.syncStatus}
                  </Badge>
                </div>
                <dl className="mt-2 grid grid-cols-1 gap-y-1 text-[11px] sm:mt-2.5 sm:grid-cols-2 sm:gap-x-3 sm:gap-y-1.5">
                  <div className="sm:contents">
                    <dt className="text-slate-500">آخر نجاح</dt>
                    <dd className="mb-1 font-medium tabular-nums text-slate-800 sm:mb-0 sm:font-normal sm:text-slate-700" dir="ltr">
                      {fmtDate(r.lastSuccessAt)}
                    </dd>
                  </div>
                  <div className="sm:contents">
                    <dt className="text-slate-500">مكتشف / مؤكد / مراجعة</dt>
                    <dd className="mb-1 font-medium tabular-nums text-slate-800 sm:mb-0 sm:font-normal sm:text-slate-700" dir="ltr">
                      {r.discovered} / {r.confirmed} / {r.needsReview}
                    </dd>
                  </div>
                  <div className="sm:contents">
                    <dt className="text-slate-500">تغطية الاستشهادات</dt>
                    <dd className="mb-1 font-medium tabular-nums text-slate-800 sm:mb-0 sm:font-normal sm:text-slate-700" dir="ltr">
                      {r.citationCoveragePercent == null
                        ? "—"
                        : `${r.citationCoveragePercent.toFixed(1)}%`}
                    </dd>
                  </div>
                  <div className="sm:contents">
                    <dt className="text-slate-500">المهام</dt>
                    <dd className="text-slate-800 sm:text-slate-700">
                      معلّق {r.pendingJobs} · فاشل {r.failedJobs}
                    </dd>
                  </div>
                </dl>
                {r.sources.length ? (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {r.sources.map((s) => (
                      <Badge
                        key={s.source}
                        variant="outline"
                        className="max-w-full text-[10px] max-sm:whitespace-normal"
                        title={s.completeness ?? undefined}
                      >
                        <span className="max-sm:break-all" dir="ltr">
                          {s.source}: {s.availability}
                        </span>
                      </Badge>
                    ))}
                  </div>
                ) : null}
              </article>
            ))}
          </div>

          <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white md:block">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50/80">
                  <TableHead className="text-right">الباحث</TableHead>
                  <TableHead className="text-right">الحالة</TableHead>
                  <TableHead className="text-right">آخر نجاح</TableHead>
                  <TableHead className="text-right">مكتشف / مؤكد / مراجعة</TableHead>
                  <TableHead className="text-right">تغطية الاستشهادات</TableHead>
                  <TableHead className="text-right">المصادر</TableHead>
                  <TableHead className="text-right">مهام</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.userId}>
                    <TableCell>
                      <p className="text-sm font-medium text-slate-900">{r.name}</p>
                      <p className="text-[11px] text-slate-500" dir="ltr">
                        {r.email}
                      </p>
                      {r.entity ? (
                        <p className="text-[11px] text-slate-400">{r.entity}</p>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-[10px]">
                        {STATUS_AR[r.syncStatus] ?? r.syncStatus}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs tabular-nums" dir="ltr">
                      {fmtDate(r.lastSuccessAt)}
                    </TableCell>
                    <TableCell className="text-xs tabular-nums" dir="ltr">
                      {r.discovered} / {r.confirmed} / {r.needsReview}
                    </TableCell>
                    <TableCell className="text-xs tabular-nums" dir="ltr">
                      {r.citationCoveragePercent == null
                        ? "—"
                        : `${r.citationCoveragePercent.toFixed(1)}%`}
                    </TableCell>
                    <TableCell>
                      <div className="flex max-w-[220px] flex-wrap gap-1">
                        {r.sources.length ? (
                          r.sources.map((s) => (
                            <Badge
                              key={s.source}
                              variant="outline"
                              className="text-[10px]"
                              title={s.completeness ?? undefined}
                            >
                              <span dir="ltr">
                                {s.source}: {s.availability}
                              </span>
                            </Badge>
                          ))
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs">
                      معلّق {r.pendingJobs} · فاشل {r.failedJobs}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 sm:px-3 sm:py-2.5">
      <p className="text-[11px] leading-snug text-slate-500">{label}</p>
      <p className="mt-0.5 text-lg font-semibold tabular-nums text-slate-900 sm:mt-1 sm:text-xl" dir="ltr">
        {value}
      </p>
    </div>
  );
}
