"use client";

import { formatNumber } from "@/lib/utils";

export type DeanDashboardChartData = {
  profileComplete: number;
  profileIncomplete: number;
  facultyByDepartment: Array<{ name: string; value: number }>;
  researchPublished: number;
  researchUnpublished: number;
  researchCompleted: number;
  researchInProgress: number;
  researchByYear: Array<{ year: number; count: number }>;
  linksResearchers: number;
  linksCoverage: Array<{ name: string; value: number }>;
  indicatorsResearchers: number;
  indicatorsCoverage: Array<{ name: string; value: number }>;
};

function ChartShell({
  title,
  hint,
  accent,
  children,
}: {
  title: string;
  hint?: string;
  accent: string;
  children: React.ReactNode;
}) {
  return (
    <section className="relative flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200/70 bg-white p-3.5 shadow-sm sm:p-5">
      <span className={`absolute inset-x-0 top-0 h-1 ${accent}`} />
      <div className="mb-3 pt-1 sm:mb-4">
        <h3 className="text-sm font-semibold text-navy">{title}</h3>
        {hint ? <p className="mt-0.5 text-xs text-slate-500">{hint}</p> : null}
      </div>
      <div className="flex flex-1 flex-col justify-start">{children}</div>
    </section>
  );
}

function DonutChart({
  slices,
  centerLabel,
}: {
  slices: Array<{ name: string; value: number; color: string }>;
  centerLabel: string;
}) {
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const arcs = slices.reduce<Array<{ name: string; color: string; length: number; offset: number }>>(
    (list, slice) => {
      const length = total > 0 ? (slice.value / total) * circumference : 0;
      const offset = list.reduce((sum, item) => sum + item.length, 0);
      list.push({ name: slice.name, color: slice.color, length, offset });
      return list;
    },
    []
  );

  return (
    <div className="flex flex-row items-center gap-3 sm:justify-between sm:gap-4">
      <div className="relative h-24 w-24 shrink-0 sm:h-36 sm:w-36">
        <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
          <circle cx="70" cy="70" r={radius} fill="none" stroke="#e2e8f0" strokeWidth="16" />
          {total > 0
            ? arcs.map((slice) => (
                <circle
                  key={slice.name}
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke={slice.color}
                  strokeWidth="16"
                  strokeDasharray={`${slice.length} ${circumference - slice.length}`}
                  strokeDashoffset={-slice.offset}
                  strokeLinecap="butt"
                />
              ))
            : null}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <p className="text-lg font-bold tabular-nums text-navy sm:text-2xl">{formatNumber(total)}</p>
          <p className="text-[10px] text-slate-500 sm:text-[11px]">{centerLabel}</p>
        </div>
      </div>
      <ul className="w-full min-w-0 space-y-2">
        {slices.map((slice) => {
          const pct = total > 0 ? Math.round((slice.value / total) * 100) : 0;
          return (
            <li
              key={slice.name}
              className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-2.5 py-1.5 text-xs sm:gap-3 sm:px-3 sm:py-2 sm:text-sm"
            >
              <span className="flex min-w-0 items-center gap-2 text-slate-600">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: slice.color }}
                />
                <span className="truncate">{slice.name}</span>
              </span>
              <span className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-slate-900">
                {formatNumber(slice.value)}
                <span className="ms-1.5 text-xs font-medium text-slate-400">{formatNumber(pct)}%</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function HorizontalBars({
  rows,
  color,
  maxValue,
}: {
  rows: Array<{ name: string; value: number }>;
  color: string;
  maxValue?: number;
}) {
  const max = Math.max(maxValue ?? 0, ...rows.map((row) => row.value), 1);
  if (rows.length === 0) {
    return (
      <div className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
        لا توجد بيانات لعرضها
      </div>
    );
  }

  return (
    <ul className="space-y-3">
      {rows.map((row) => {
        const width = Math.max(row.value > 0 ? 8 : 0, Math.round((row.value / max) * 100));
        return (
          <li key={row.name} className="rounded-xl bg-slate-50 px-2.5 py-2 sm:px-3 sm:py-2.5">
            <div className="mb-1.5 flex items-center justify-between gap-2 text-xs sm:gap-3 sm:text-sm">
              <span className="min-w-0 truncate text-slate-600">{row.name}</span>
              <span className="shrink-0 font-semibold tabular-nums text-slate-900">
                {formatNumber(row.value)}
              </span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-white">
              <div className="h-full rounded-full" style={{ width: `${width}%`, backgroundColor: color }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function CoverageMeters({
  rows,
  total,
  color,
}: {
  rows: Array<{ name: string; value: number }>;
  total: number;
  color: string;
}) {
  return (
    <ul className="space-y-2.5">
      {rows.map((row) => {
        const pct = total > 0 ? Math.round((row.value / total) * 100) : 0;
        return (
          <li key={row.name} className="rounded-xl bg-slate-50 px-2.5 py-2 sm:px-3 sm:py-2.5">
            <div className="mb-1.5 flex items-center justify-between gap-2 text-xs sm:gap-3 sm:text-sm">
              <span className="min-w-0 truncate text-slate-600">{row.name}</span>
              <span className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-slate-900">
                {formatNumber(row.value)}
                <span className="mr-1 text-[11px] font-medium text-slate-400 sm:text-xs">
                  / {formatNumber(total)} · {formatNumber(pct)}%
                </span>
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-white">
              <div
                className="h-full rounded-full"
                style={{ width: `${Math.max(pct, row.value > 0 ? 6 : 0)}%`, backgroundColor: color }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function YearBars({ rows }: { rows: Array<{ year: number; count: number }> }) {
  if (rows.length === 0) {
    return (
      <div className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
        لا توجد بحوث مسجّلة بعد
      </div>
    );
  }
  const max = Math.max(...rows.map((row) => row.count), 1);

  return (
    <div className="flex h-44 items-end gap-2 rounded-xl bg-slate-50 px-3 pb-3 pt-4 sm:gap-3">
      {rows.map((row) => {
        const height = Math.max(row.count > 0 ? 12 : 4, Math.round((row.count / max) * 100));
        return (
          <div key={row.year} className="flex min-w-0 flex-1 flex-col items-center gap-2">
            <span className="text-xs font-semibold tabular-nums text-slate-700">
              {formatNumber(row.count)}
            </span>
            <div className="flex h-28 w-full items-end justify-center">
              <div
                className="w-full max-w-10 rounded-t-lg bg-gradient-to-t from-indigo-700 to-indigo-400"
                style={{ height: `${height}%` }}
              />
            </div>
            <span className="text-[11px] tabular-nums text-slate-500">{row.year}</span>
          </div>
        );
      })}
    </div>
  );
}

export function DeanDashboardCharts({ data }: { data: DeanDashboardChartData }) {
  return (
    <div className="space-y-3">
      <div className="flex items-end justify-between gap-3 px-0.5">
        <div>
          <h2 className="text-base font-semibold text-navy">النظرة البيانية</h2>
          <p className="mt-0.5 text-xs text-slate-500">ملخص مرئي لإحصاءات التشكيل</p>
        </div>
      </div>

      <div className="grid gap-2.5 sm:gap-3 lg:grid-cols-2">
        <ChartShell
          title="اكتمال ملفات التدريسيين"
          hint="نسبة الملفات المكتملة داخل التشكيل"
          accent="bg-teal-500"
        >
          <DonutChart
            centerLabel="تدريسي"
            slices={[
              { name: "مكتمل", value: data.profileComplete, color: "#0d9488" },
              { name: "غير مكتمل", value: data.profileIncomplete, color: "#f59e0b" },
            ]}
          />
        </ChartShell>

        <ChartShell
          title="التدريسيون حسب القسم أو الفرع"
          hint="توزيع المنتسبين على وحدات التشكيل"
          accent="bg-navy"
        >
          <HorizontalBars rows={data.facultyByDepartment} color="#1e3a5f" />
        </ChartShell>

        <ChartShell title="حالة البحوث" hint="النشر والإنجاز للبحوث المسجّلة" accent="bg-indigo-500">
          <DonutChart
            centerLabel="بحث"
            slices={[
              { name: "منشور", value: data.researchPublished, color: "#4f46e5" },
              { name: "غير منشور", value: data.researchUnpublished, color: "#94a3b8" },
            ]}
          />
          <div className="mt-3 grid grid-cols-2 gap-2 sm:mt-4">
            <div className="rounded-xl bg-indigo-50 px-3 py-2">
              <p className="text-xs text-indigo-700">منجز</p>
              <p className="text-lg font-bold tabular-nums text-navy">
                {formatNumber(data.researchCompleted)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 px-3 py-2">
              <p className="text-xs text-slate-500">غير منجز</p>
              <p className="text-lg font-bold tabular-nums text-navy">
                {formatNumber(data.researchInProgress)}
              </p>
            </div>
          </div>
        </ChartShell>

        <ChartShell title="البحوث حسب السنة" hint="الإنتاج البحثي السنوي للتشكيل" accent="bg-blue-500">
          <YearBars rows={data.researchByYear} />
        </ChartShell>

        <ChartShell
          title="تغطية الروابط الأساسية"
          hint="عدد التدريسيين الذين أضافوا كل رابط"
          accent="bg-emerald-500"
        >
          <CoverageMeters
            rows={data.linksCoverage}
            total={data.linksResearchers}
            color="#059669"
          />
        </ChartShell>

        <ChartShell
          title="تغطية المؤشرات البحثية"
          hint="التدريسيون الذين لديهم مؤشرات ظاهرة"
          accent="bg-violet-500"
        >
          <CoverageMeters
            rows={data.indicatorsCoverage}
            total={data.indicatorsResearchers}
            color="#7c3aed"
          />
        </ChartShell>
      </div>
    </div>
  );
}
