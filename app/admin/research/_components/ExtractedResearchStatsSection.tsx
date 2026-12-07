"use client";

import { useMemo, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { UniversityExtractedResearchStats } from "@/lib/admin/extractedResearchUniversityStats";
import { cn, formatNumber } from "@/lib/utils";

type ExtractedResearchStatsSectionProps = {
  stats: UniversityExtractedResearchStats;
};

const SOURCE_ROW_STYLE: Record<
  string,
  { bar: string; badge: string }
> = {
  ORCID: {
    bar: "bg-emerald-500",
    badge: "bg-emerald-50 text-emerald-800 ring-emerald-100",
  },
  SCOPUS: {
    bar: "bg-orange-500",
    badge: "bg-orange-50 text-orange-900 ring-orange-100",
  },
  GOOGLE_SCHOLAR: {
    bar: "bg-sky-500",
    badge: "bg-sky-50 text-sky-900 ring-sky-100",
  },
};

export function ExtractedResearchStatsSection({
  stats,
}: ExtractedResearchStatsSectionProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const selectedKey =
    stats.selectedYear == null ? "all" : String(stats.selectedYear);

  const yearOptions = useMemo(() => {
    return [
      { key: "all", label: "كل السنوات" },
      ...stats.availableYears.map((y) => ({
        key: String(y),
        label: String(y),
      })),
    ];
  }, [stats.availableYears]);

  const setYear = (key: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (key === "all") params.delete("extractedYear");
    else params.set("extractedYear", key);
    const qs = params.toString();
    startTransition(() => {
      router.push(qs ? `${pathname}?${qs}` : pathname);
    });
  };

  const periodLabel =
    stats.selectedYear == null
      ? "كل السنوات المتاحة"
      : `السنة ${formatNumber(stats.selectedYear)}`;

  const maxSource = Math.max(1, ...stats.bySource.map((s) => s.count));
  const maxType = Math.max(1, ...stats.byType.map((t) => t.count));

  return (
    <section
      className={cn(
        "overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm",
        isPending && "opacity-70 pointer-events-none"
      )}
    >
      {/* رأس التقرير */}
      <div className="border-b border-slate-200 bg-slate-50/90 px-4 py-3.5 sm:px-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400">
              تقرير إحصائي
            </p>
            <h2 className="mt-0.5 text-[15px] font-semibold text-slate-900">
              البحوث المستخرجة من البيانات البحثية
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              دمج ORCID وScopus وGoogle Scholar بعد إزالة التكرار التقريبي —
              العدد حسب المصدر والنوع
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-end">
            <p className="text-[10px] font-medium text-slate-400">فترة التقرير</p>
            <p className="mt-0.5 text-sm font-semibold tabular-nums text-slate-900">
              {periodLabel}
            </p>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {yearOptions.map((opt) => {
            const active = opt.key === selectedKey;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setYear(opt.key)}
                className={cn(
                  "h-8 rounded-md px-3 text-xs font-medium tabular-nums transition-colors",
                  active
                    ? "bg-slate-900 text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900"
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-6 px-4 py-4 sm:px-5 sm:py-5">
        {/* ملخص تنفيذي كجدول تقرير */}
        <div className="overflow-hidden rounded-xl border border-slate-200">
          <div className="border-b border-slate-200 bg-slate-50 px-3.5 py-2">
            <h3 className="text-[12px] font-semibold text-slate-700">
              الملخص التنفيذي
            </h3>
          </div>
          <table className="w-full text-sm">
            <tbody className="divide-y divide-slate-100">
              <tr className="bg-white">
                <th className="px-3.5 py-2.5 text-start text-[12px] font-medium text-slate-500 w-[55%]">
                  إجمالي البحوث الموحّدة
                </th>
                <td className="px-3.5 py-2.5 text-end text-[15px] font-semibold tabular-nums text-slate-900">
                  {formatNumber(stats.total)}
                </td>
              </tr>
              <tr className="bg-slate-50/40">
                <th className="px-3.5 py-2.5 text-start text-[12px] font-medium text-slate-500">
                  باحثون لديهم مستخرجات
                </th>
                <td className="px-3.5 py-2.5 text-end text-[15px] font-semibold tabular-nums text-slate-900">
                  {formatNumber(stats.researchersWithExtracted)}
                </td>
              </tr>
              <tr className="bg-white">
                <th className="px-3.5 py-2.5 text-start text-[12px] font-medium text-slate-500">
                  بحوث ظهرت في أكثر من مصدر
                </th>
                <td className="px-3.5 py-2.5 text-end text-[15px] font-semibold tabular-nums text-slate-900">
                  {formatNumber(stats.multiSourceCount)}
                </td>
              </tr>
              {stats.selectedYear == null ? (
                <tr className="bg-slate-50/40">
                  <th className="px-3.5 py-2.5 text-start text-[12px] font-medium text-slate-500">
                    بلا سنة محددة
                  </th>
                  <td className="px-3.5 py-2.5 text-end text-[15px] font-semibold tabular-nums text-slate-900">
                    {formatNumber(stats.unknownYearCount)}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>

        {/* تفصيل المصادر */}
        <div className="overflow-hidden rounded-xl border border-slate-200">
          <div className="border-b border-slate-200 bg-slate-50 px-3.5 py-2 flex items-center justify-between gap-2">
            <h3 className="text-[12px] font-semibold text-slate-700">
              العدد حسب المصدر
            </h3>
            <p className="text-[10px] text-slate-400">
              للمنشورات الموحّدة خلال {periodLabel}
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[32rem] text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-white text-[11px] text-slate-500">
                  <th className="px-3.5 py-2.5 text-start font-medium">المصدر</th>
                  <th className="px-3.5 py-2.5 text-end font-medium">العدد</th>
                  <th className="px-3.5 py-2.5 text-end font-medium">النسبة</th>
                  <th className="px-3.5 py-2.5 text-end font-medium">حصري لهذا المصدر</th>
                  <th className="px-3.5 py-2.5 text-start font-medium min-w-[9rem]">
                    التوزيع
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stats.bySource.map((row) => {
                  const style = SOURCE_ROW_STYLE[row.source] ?? {
                    bar: "bg-slate-400",
                    badge: "bg-slate-50 text-slate-700 ring-slate-100",
                  };
                  const pct =
                    stats.total > 0
                      ? Math.round((row.count / stats.total) * 100)
                      : 0;
                  const widthPct = Math.round((row.count / maxSource) * 100);
                  return (
                    <tr key={row.source} className="bg-white">
                      <td className="px-3.5 py-3">
                        <span
                          className={cn(
                            "inline-flex rounded-md px-2 py-0.5 text-[11px] font-semibold ring-1",
                            style.badge
                          )}
                        >
                          {row.label}
                        </span>
                      </td>
                      <td className="px-3.5 py-3 text-end text-[14px] font-semibold tabular-nums text-slate-900">
                        {formatNumber(row.count)}
                      </td>
                      <td className="px-3.5 py-3 text-end text-[12px] tabular-nums text-slate-600">
                        {formatNumber(pct)}%
                      </td>
                      <td className="px-3.5 py-3 text-end text-[12px] tabular-nums text-slate-600">
                        {formatNumber(row.exclusiveCount)}
                      </td>
                      <td className="px-3.5 py-3">
                        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={cn("h-full rounded-full", style.bar)}
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="border-t border-slate-100 px-3.5 py-2 text-[10px] leading-relaxed text-slate-400">
            العدد حسب المصدر يعني عدد البحوث الموحّدة التي ظهرت في ذلك المصدر
            (قد يُحسب البحث الواحد في أكثر من مصدر إذا وُجد في عدة قواعد).
          </p>
        </div>

        {/* تفصيل الأنواع */}
        <div className="overflow-hidden rounded-xl border border-slate-200">
          <div className="border-b border-slate-200 bg-slate-50 px-3.5 py-2 flex items-center justify-between gap-2">
            <h3 className="text-[12px] font-semibold text-slate-700">
              التوزيع حسب نوع المنشور
            </h3>
            <p className="text-[10px] tabular-nums text-slate-400">
              {formatNumber(stats.byType.length)} نوع
            </p>
          </div>

          {stats.byType.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-slate-500">
              لا توجد بحوث مستخرجة لـ{periodLabel}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[28rem] text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-white text-[11px] text-slate-500">
                    <th className="px-3.5 py-2.5 text-start font-medium w-10">#</th>
                    <th className="px-3.5 py-2.5 text-start font-medium">النوع</th>
                    <th className="px-3.5 py-2.5 text-end font-medium">العدد</th>
                    <th className="px-3.5 py-2.5 text-end font-medium">النسبة</th>
                    <th className="px-3.5 py-2.5 text-start font-medium min-w-[8rem]">
                      التوزيع
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stats.byType.map((row, index) => {
                    const pct =
                      stats.total > 0
                        ? Math.round((row.count / stats.total) * 100)
                        : 0;
                    const widthPct = Math.round((row.count / maxType) * 100);
                    return (
                      <tr key={row.type} className="bg-white">
                        <td className="px-3.5 py-2.5 text-[11px] tabular-nums text-slate-400">
                          {formatNumber(index + 1)}
                        </td>
                        <td className="px-3.5 py-2.5 text-[13px] font-medium text-slate-800">
                          {row.label}
                        </td>
                        <td className="px-3.5 py-2.5 text-end text-[13px] font-semibold tabular-nums text-slate-900">
                          {formatNumber(row.count)}
                        </td>
                        <td className="px-3.5 py-2.5 text-end text-[12px] tabular-nums text-slate-600">
                          {formatNumber(pct)}%
                        </td>
                        <td className="px-3.5 py-2.5">
                          <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-slate-700/80"
                              style={{ width: `${widthPct}%` }}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
