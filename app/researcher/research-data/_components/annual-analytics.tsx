"use client";

import type { ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Info } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  EmptyState,
  fmtNum,
  fmtPercent,
  typeLabel,
  yearLabel,
  type AnnualBucket,
  type AnnualSummary,
} from "./analytics-shared";
import { cn } from "@/lib/utils";

export type TopCitedWork = {
  id: string;
  title: string;
  year: number | null;
  citations: number;
  url?: string | null;
};

export type VenueStat = {
  venue: string;
  count: number;
  /** Sum of known citations only; null when none known. */
  citations: number | null;
};

export type CitationDistributionBucket = { label: string; count: number };

export type AnnualAnalyticsProps = {
  annual: AnnualSummary;
  topCited: TopCitedWork[];
  venues: VenueStat[];
  typeBreakdown: Record<string, number>;
  citationDistribution?: CitationDistributionBucket[];
  onSelectYear: (year: number) => void;
};

const CHART = {
  blue: "#2563eb",
  sky: "#0284c7",
  emerald: "#059669",
  violet: "#7c3aed",
  grid: "#e2e8f0",
  tick: "#64748b",
} as const;

const PIE_COLORS = [
  CHART.blue,
  CHART.sky,
  CHART.emerald,
  "#d97706",
  CHART.violet,
  "#dc2626",
  "#0d9488",
  "#475569",
  "#db2777",
  "#65a30d",
];

/** Bucketize known citations; unknown (null) is its own bucket, never 0. */
export function buildCitationDistribution(
  citations: Array<number | null>
): CitationDistributionBucket[] {
  const defs: Array<[string, (n: number) => boolean]> = [
    ["0", (n) => n === 0],
    ["1–5", (n) => n >= 1 && n <= 5],
    ["6–10", (n) => n >= 6 && n <= 10],
    ["11–50", (n) => n >= 11 && n <= 50],
    ["51–100", (n) => n >= 51 && n <= 100],
    ["+100", (n) => n > 100],
  ];
  const counts = defs.map(([label]) => ({ label, count: 0 }));
  let unknown = 0;
  for (const c of citations) {
    if (c == null) {
      unknown += 1;
      continue;
    }
    const i = defs.findIndex(([, test]) => test(c));
    if (i >= 0) counts[i].count += 1;
  }
  return [...counts, { label: "غير معروف", count: unknown }];
}

function ChartCard({
  title,
  caption,
  children,
}: {
  title: string;
  caption?: string;
  children: ReactNode;
}) {
  return (
    <Card className="gap-2 rounded-xl border-slate-200/80 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <CardHeader className="px-3 pb-0 sm:px-4">
        <CardTitle className="text-sm font-semibold text-slate-800">{title}</CardTitle>
        {caption ? (
          <p className="flex items-start gap-1 text-[11px] leading-snug text-slate-500">
            <Info className="mt-0.5 h-3 w-3 shrink-0" />
            {caption}
          </p>
        ) : null}
      </CardHeader>
      <CardContent className="min-w-0 overflow-hidden px-2 sm:px-4">{children}</CardContent>
    </Card>
  );
}

function ChartFrame({ children }: { children: ReactNode }) {
  return <div className="h-52 w-full min-w-0 touch-pan-y sm:h-64" dir="ltr">{children}</div>;
}

const axisProps = {
  fontSize: 11,
  stroke: CHART.tick,
  tickLine: false,
} as const;
const tooltipStyle = {
  borderRadius: 8,
  border: "1px solid #e2e8f0",
  fontSize: 12,
  direction: "rtl" as const,
  boxShadow: "0 4px 12px rgba(15,23,42,0.06)",
};

export function AnnualAnalytics({
  annual,
  topCited,
  venues,
  typeBreakdown,
  citationDistribution,
  onSelectYear,
}: AnnualAnalyticsProps) {
  const numericAsc = annual.buckets.filter(
    (b): b is AnnualBucket & { year: number } => typeof b.year === "number"
  );
  const unknownBucket = annual.buckets.find((b) => b.year === "UNKNOWN");
  const tableRows: AnnualBucket[] = [
    ...[...numericAsc].sort((a, b) => b.year - a.year),
    ...(unknownBucket ? [unknownBucket] : []),
  ];

  const chartData = numericAsc.map((b) => ({
    year: String(b.year),
    publications: b.publicationsCount,
    citations: b.currentCitationsOfPublications, // null stays null (gap)
    avg: b.averageCitationsKnownOnly,
  }));

  const typeData = Object.entries(typeBreakdown)
    .map(([k, v]) => ({ name: typeLabel(k), value: v }))
    .filter((d) => d.value > 0)
    .sort((a, b) => b.value - a.value);

  const hasYears = chartData.length > 0;

  return (
    <div className="min-w-0 max-w-full space-y-5 overflow-x-hidden">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard title="المنشورات حسب سنة النشر">
          {hasYears ? (
            <ChartFrame>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="year" {...axisProps} tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} width={28} {...axisProps} tick={{ fontSize: 10 }} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v) => [fmtNum(Number(v)), "منشورات"]} />
                  <Bar
                    dataKey="publications"
                    fill={CHART.blue}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={40}
                    cursor="pointer"
                    onClick={(d: unknown) => {
                      const y = Number((d as { year?: string })?.year);
                      if (Number.isFinite(y)) onSelectYear(y);
                    }}
                  >
                    {chartData.length <= 12 ? (
                      <LabelList
                        dataKey="publications"
                        position="top"
                        style={{ fill: "#475569", fontSize: 10 }}
                      />
                    ) : null}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartFrame>
          ) : (
            <EmptyState>لا توجد بيانات سنوية</EmptyState>
          )}
        </ChartCard>

        <ChartCard
          title="الاقتباسات الحالية للمنشورات حسب سنة النشر"
          caption="هذه ليست سنوات حدوث الاقتباس؛ هي مجموع الاقتباسات الحالية للأعمال المنشورة في كل سنة. الأعمال ذات الاقتباسات غير المعروفة غير محتسبة."
        >
          {hasYears ? (
            <ChartFrame>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="year" {...axisProps} tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} width={28} {...axisProps} tick={{ fontSize: 10 }} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(v) => [v == null ? "—" : fmtNum(Number(v)), "اقتباسات حالية"]}
                  />
                  <Bar dataKey="citations" fill={CHART.sky} radius={[4, 4, 0, 0]} maxBarSize={40}>
                    {chartData.length <= 12 ? (
                      <LabelList
                        dataKey="citations"
                        position="top"
                        formatter={(v: unknown) => (v == null ? "" : String(v))}
                        style={{ fill: "#475569", fontSize: 10 }}
                      />
                    ) : null}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartFrame>
          ) : (
            <EmptyState>لا توجد بيانات</EmptyState>
          )}
        </ChartCard>

        <ChartCard
          title="متوسط الاقتباسات لكل منشور حسب السنة"
          caption="يُحسب على الأعمال ذات الاقتباسات المعروفة فقط؛ السنوات دون بيانات تظهر كفجوة."
        >
          {hasYears ? (
            <ChartFrame>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="year" {...axisProps} tick={{ fontSize: 10 }} />
                  <YAxis width={28} {...axisProps} tick={{ fontSize: 10 }} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(v) => [v == null ? "—" : fmtNum(Number(v), 2), "المتوسط"]}
                  />
                  <Line
                    type="monotone"
                    dataKey="avg"
                    stroke={CHART.emerald}
                    strokeWidth={2.25}
                    dot={{ r: 3, fill: CHART.emerald }}
                    connectNulls={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </ChartFrame>
          ) : (
            <EmptyState>لا توجد بيانات</EmptyState>
          )}
        </ChartCard>

        <ChartCard title="توزيع أنواع المنشورات">
          {typeData.length ? (
            <ChartFrame>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={typeData} dataKey="value" nameKey="name" outerRadius={78} innerRadius={38}>
                    {typeData.map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </ChartFrame>
          ) : (
            <EmptyState>لا توجد بيانات</EmptyState>
          )}
        </ChartCard>

        <ChartCard
          title="توزيع الاقتباسات"
          caption="عدد الأعمال في كل فئة اقتباس حالية؛ «غير معروف» لا يُعدّ صفراً."
        >
          {citationDistribution && citationDistribution.some((b) => b.count > 0) ? (
            <ChartFrame>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={citationDistribution} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" {...axisProps} tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} width={28} {...axisProps} tick={{ fontSize: 10 }} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v) => [fmtNum(Number(v)), "أعمال"]} />
                  <Bar dataKey="count" fill={CHART.violet} radius={[4, 4, 0, 0]} maxBarSize={40}>
                    <LabelList dataKey="count" position="top" style={{ fill: "#475569", fontSize: 10 }} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartFrame>
          ) : (
            <EmptyState>لا توجد بيانات</EmptyState>
          )}
        </ChartCard>

        <ChartCard title="أبرز المجلات / منافذ النشر">
          {venues.length ? (
            <ul className="divide-y divide-slate-100">
              {venues.map((v) => (
                <li key={v.venue} className="flex items-start justify-between gap-3 py-2 text-sm">
                  <span className="min-w-0 break-words text-slate-700" title={v.venue} dir="auto">
                    {v.venue}
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-slate-500">
                    {fmtNum(v.count)} منشور · {fmtNum(v.citations)} اقتباس
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState>لا توجد بيانات</EmptyState>
          )}
        </ChartCard>
      </div>

      <ChartCard title="الأعمال الأكثر استشهاداً" caption="مرجع OpenAlex الحالي · القيم غير المعروفة مستبعدة.">
        {topCited.length ? (
          <ol className="divide-y divide-slate-100">
            {topCited.map((w, i) => (
              <li key={w.id} className="flex items-start gap-3 py-2.5">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 text-xs font-semibold tabular-nums text-slate-700">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  {w.url ? (
                    <a
                      href={w.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm font-medium text-slate-800 line-clamp-2 hover:text-blue-700"
                      dir="auto"
                    >
                      {w.title}
                    </a>
                  ) : (
                    <p className="text-sm font-medium text-slate-800 line-clamp-2" dir="auto">
                      {w.title}
                    </p>
                  )}
                  <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">{yearLabel(w.year)}</p>
                </div>
                <span className="shrink-0 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-sm font-semibold tabular-nums text-slate-900" dir="ltr">
                  {fmtNum(w.citations)}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <EmptyState>لا توجد أعمال ذات استشهادات معروفة</EmptyState>
        )}
      </ChartCard>

      <Card className="gap-2 rounded-xl border-slate-200/70 py-4 shadow-sm">
        <CardHeader className="px-3 pb-0 sm:px-4">
          <CardTitle className="text-sm font-semibold text-slate-800">الجدول السنوي</CardTitle>
          <p className="text-[11px] text-slate-500">انقر على سنة لعرض منشوراتها.</p>
        </CardHeader>
        <CardContent className="px-2 sm:px-4">
          {tableRows.length ? (
            <>
              {/* Mobile year cards */}
              <div className="space-y-2 md:hidden">
                {tableRows.map((b) => {
                  const clickable = typeof b.year === "number";
                  return (
                    <button
                      key={`m-${String(b.year)}`}
                      type="button"
                      disabled={!clickable}
                      onClick={clickable ? () => onSelectYear(b.year as number) : undefined}
                      className={cn(
                        "w-full rounded-xl border border-slate-200 bg-white p-3 text-start touch-manipulation",
                        clickable ? "active:bg-blue-50/70" : "opacity-90"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-blue-700">
                          {yearLabel(b.year)}
                        </span>
                        <span className="text-xs tabular-nums text-slate-500">
                          تغطية {fmtPercent(b.citationCoveragePercent)}
                        </span>
                      </div>
                      <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                        <dt className="text-slate-500">المنشورات</dt>
                        <dd className="tabular-nums text-slate-800" dir="ltr">
                          {fmtNum(b.publicationsCount)}
                        </dd>
                        <dt className="text-slate-500">اقتباسات حالية</dt>
                        <dd className="tabular-nums text-slate-800" dir="ltr">
                          {fmtNum(b.currentCitationsOfPublications)}
                        </dd>
                        <dt className="text-slate-500">المتوسط</dt>
                        <dd className="tabular-nums text-slate-800" dir="ltr">
                          {fmtNum(b.averageCitationsKnownOnly, 2)}
                        </dd>
                        <dt className="text-slate-500">معروفة / غير معروفة</dt>
                        <dd className="tabular-nums text-slate-800" dir="ltr">
                          {fmtNum(b.knownCitationWorks)} / {fmtNum(b.unknownCitationWorks)}
                        </dd>
                      </dl>
                    </button>
                  );
                })}
              </div>

              {/* Desktop table */}
              <div className="hidden overflow-x-auto rounded-lg border border-slate-100 md:block">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50/70">
                      <TableHead className="text-right">السنة</TableHead>
                      <TableHead className="text-right">المنشورات</TableHead>
                      <TableHead className="text-right">اقتباسات حالية</TableHead>
                      <TableHead className="text-right">المتوسط</TableHead>
                      <TableHead className="text-right">معروفة / غير معروفة</TableHead>
                      <TableHead className="text-right">التغطية</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {tableRows.map((b) => {
                      const clickable = typeof b.year === "number";
                      return (
                        <TableRow
                          key={String(b.year)}
                          className={clickable ? "cursor-pointer hover:bg-blue-50/50" : undefined}
                          onClick={clickable ? () => onSelectYear(b.year as number) : undefined}
                          tabIndex={clickable ? 0 : undefined}
                          onKeyDown={
                            clickable
                              ? (e) => {
                                  if (e.key === "Enter") onSelectYear(b.year as number);
                                }
                              : undefined
                          }
                        >
                          <TableCell className="font-medium text-blue-700">{yearLabel(b.year)}</TableCell>
                          <TableCell className="tabular-nums">{fmtNum(b.publicationsCount)}</TableCell>
                          <TableCell className="tabular-nums">
                            {fmtNum(b.currentCitationsOfPublications)}
                          </TableCell>
                          <TableCell className="tabular-nums">
                            {fmtNum(b.averageCitationsKnownOnly, 2)}
                          </TableCell>
                          <TableCell className="tabular-nums text-slate-600">
                            {fmtNum(b.knownCitationWorks)} / {fmtNum(b.unknownCitationWorks)}
                          </TableCell>
                          <TableCell className="tabular-nums">
                            {fmtPercent(b.citationCoveragePercent)}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </>
          ) : (
            <EmptyState>لا توجد بيانات سنوية</EmptyState>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
