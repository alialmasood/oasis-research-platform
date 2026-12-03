"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  BookOpen,
  CalendarRange,
  CheckCircle2,
  FileSearch,
  Hash,
  Info,
  Quote,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { Progress } from "@/components/ui/progress";
import {
  ApprovedBadge,
  MetricTile,
  PreviewBadge,
  cardShell,
  fmtNum,
  fmtPercent,
  type AnnualSummary,
} from "./analytics-shared";
import { cn } from "@/lib/utils";

export type OverviewCardsProps = {
  discovered: number;
  accepted: number;
  needsReview: number;
  rejected: number;
  citations: number | null;
  hIndex: number | null;
  i10Index: number | null;
  avgCitations: number | null;
  firstYear: number | null;
  latestYear: number | null;
  citationCoveragePercent: number | null;
  annual: AnnualSummary;
  approved: {
    publications: number | null;
    citations: number | null;
    hIndex: number | null;
    i10Index: number | null;
  };
};

export function OverviewCards(props: OverviewCardsProps) {
  const {
    discovered,
    accepted,
    needsReview,
    rejected,
    citations,
    hIndex,
    i10Index,
    avgCitations,
    firstYear,
    latestYear,
    citationCoveragePercent,
    annual,
    approved,
  } = props;

  const yearRange =
    firstYear == null && latestYear == null
      ? null
      : firstYear === latestYear
        ? String(firstYear)
        : `${firstYear ?? "—"} – ${latestYear ?? "—"}`;

  const approvedIncomplete =
    approved.publications == null &&
    approved.citations == null &&
    approved.hIndex == null &&
    approved.i10Index == null;

  const chartData = annual.buckets
    .filter((b): b is typeof b & { year: number } => typeof b.year === "number")
    .sort((a, b) => a.year - b.year)
    .map((b) => ({ year: String(b.year), publications: b.publicationsCount }));

  return (
    <div className="min-w-0 max-w-full space-y-5 overflow-x-hidden pb-2">
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-800">الأعمال المكتشفة</h3>
            <PreviewBadge />
          </div>
          <p className="text-[11px] text-slate-500">مؤشرات تجريبية من البيانات المخزّنة</p>
        </div>

        <div className="grid grid-cols-1 gap-2.5 min-[360px]:grid-cols-2 lg:grid-cols-4 lg:gap-3">
          <MetricTile
            label="إجمالي المكتشف"
            value={fmtNum(discovered)}
            icon={FileSearch}
            tone="blue"
            hint="كل الأعمال الفريدة المستخرجة"
          />
          <MetricTile
            label="الاستشهادات"
            value={fmtNum(citations)}
            icon={Quote}
            tone="amber"
            hint="OpenAlex · المعروفة فقط"
          />
          <MetricTile label="H-Index" value={fmtNum(hIndex)} icon={TrendingUp} tone="blue" />
          <MetricTile label="i10-Index" value={fmtNum(i10Index)} icon={Hash} tone="slate" />
          <MetricTile
            label="متوسط الاستشهادات"
            value={fmtNum(avgCitations, 2)}
            icon={BookOpen}
            tone="slate"
            hint="على الأعمال ذات الاستشهادات المعروفة"
          />
          <MetricTile
            label="نطاق النشر"
            value={yearRange}
            icon={CalendarRange}
            tone="slate"
            hint="أول سنة → أحدث سنة"
          />
          <div className={cn(cardShell, "col-span-1 h-full px-3.5 py-3.5 min-[360px]:col-span-2")}>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-medium text-slate-500">تغطية الاستشهادات</p>
              <p className="text-lg font-semibold tabular-nums text-slate-900" dir="ltr">
                {fmtPercent(citationCoveragePercent)}
              </p>
            </div>
            <Progress
              value={citationCoveragePercent ?? undefined}
              className="mt-3 h-2"
              aria-label="تغطية الاستشهادات"
            />
            <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
              النسبة من الأعمال ذات استشهادات OpenAlex المعروفة — القيم غير المتوفرة ليست صفراً
            </p>
          </div>
        </div>
      </section>

      <section className="grid gap-3 lg:grid-cols-3">
        <div className={cn(cardShell, "min-w-0 overflow-hidden px-3 py-3.5 sm:px-3.5 lg:col-span-2")}>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-slate-800">الإنتاج العلمي حسب السنة</h4>
            <span className="text-[10px] text-slate-400">عدد المنشورات</span>
          </div>
          {chartData.length ? (
            <div className="h-40 w-full min-w-0 sm:h-44" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="year" tick={{ fill: "#64748b", fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis
                    allowDecimals={false}
                    width={24}
                    tick={{ fill: "#94a3b8", fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(37,99,235,0.06)" }}
                    contentStyle={{
                      borderRadius: 8,
                      border: "1px solid #e2e8f0",
                      fontSize: 12,
                      direction: "rtl",
                    }}
                    formatter={(v) => [fmtNum(Number(v)), "منشورات"]}
                  />
                  <Bar dataKey="publications" fill="#2563eb" radius={[4, 4, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="py-10 text-center text-sm text-slate-400">لا بيانات سنوية بعد</p>
          )}
        </div>

        <div className={cn(cardShell, "space-y-3 px-3.5 py-3.5")}>
          <h4 className="text-sm font-semibold text-slate-800">حالة المراجعة</h4>
          <div className="space-y-2">
            <StatusRow
              icon={CheckCircle2}
              label="مؤكد من الباحث"
              value={accepted}
              className="text-emerald-700 bg-emerald-50"
            />
            <StatusRow
              icon={Info}
              label="يحتاج مراجعة"
              value={needsReview}
              className="text-amber-800 bg-amber-50"
            />
            <StatusRow
              icon={XCircle}
              label="مرفوض"
              value={rejected}
              className="text-slate-600 bg-slate-100"
            />
          </div>
          <p className="text-[11px] leading-relaxed text-slate-500">
            التأكيد هنا يعني تأكيد ملكية الباحث للعمل فقط، وليس اعتماداً مؤسسياً للتقييم.
          </p>
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-800">الأعمال المؤكدة من الباحث</h3>
            <ApprovedBadge />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-2.5 min-[360px]:grid-cols-2 lg:grid-cols-4 lg:gap-3">
          <MetricTile
            label="المنشورات المؤكدة"
            value={fmtNum(approved.publications)}
            icon={CheckCircle2}
            tone="emerald"
          />
          <MetricTile
            label="الاستشهادات"
            value={fmtNum(approved.citations)}
            icon={Quote}
            tone="emerald"
          />
          <MetricTile label="H-Index" value={fmtNum(approved.hIndex)} icon={TrendingUp} tone="emerald" />
          <MetricTile label="i10-Index" value={fmtNum(approved.i10Index)} icon={Hash} tone="emerald" />
        </div>
        {approvedIncomplete ? (
          <p className="flex items-start gap-1.5 text-xs text-slate-500">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            لا مؤشرات معتمدة بعد — أكّد ملكية عمل واحد على الأقل من تبويب المنشورات.
          </p>
        ) : null}
      </section>
    </div>
  );
}

function StatusRow({
  icon: Icon,
  label,
  value,
  className,
}: {
  icon: typeof CheckCircle2;
  label: string;
  value: number;
  className: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 px-2.5 py-2">
      <div className="flex items-center gap-2 text-xs text-slate-600">
        <span className={cn("flex h-7 w-7 items-center justify-center rounded-md", className)}>
          <Icon className="h-3.5 w-3.5" />
        </span>
        {label}
      </div>
      <span className="text-sm font-semibold tabular-nums text-slate-900" dir="ltr">
        {fmtNum(value)}
      </span>
    </div>
  );
}
