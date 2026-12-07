"use client";

import { useState, useTransition } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Toast } from "@/components/ui/toast";
import { BarChart } from "@/components/charts/bar-chart";
import { PieChart } from "@/components/charts/pie-chart";
import { EmptyChartState } from "@/app/researcher/dashboard/_components/EmptyChartState";
import {
  Award,
  Target,
  Calendar,
  TrendingUp,
  TrendingDown,
  CheckCircle2,
  XCircle,
  Loader2,
  Info,
  FileDown,
} from "lucide-react";
import { getEvaluationData } from "./actions";
import {
  computeOverallScore,
  CATEGORY_LABELS,
  INTERNATIONAL_STANDARDS,
  EVALUATION_WEIGHTS,
  EVALUATION_CAPS,
} from "./types";
import { achievementPercentSingle, buildEvaluationSuggestions } from "@/lib/evaluationSuggestions";
import type { EvaluationAggregates } from "./types";
import type { GoalsInput } from "@/lib/researcherGoalsRepo";
import type { EvaluationPeriod } from "@/lib/evaluationAggregate";

const MONTHS = [
  { value: "all", label: "كل الأشهر" },
  { value: "1", label: "يناير" },
  { value: "2", label: "فبراير" },
  { value: "3", label: "مارس" },
  { value: "4", label: "أبريل" },
  { value: "5", label: "مايو" },
  { value: "6", label: "يونيو" },
  { value: "7", label: "يوليو" },
  { value: "8", label: "أغسطس" },
  { value: "9", label: "سبتمبر" },
  { value: "10", label: "أكتوبر" },
  { value: "11", label: "نوفمبر" },
  { value: "12", label: "ديسمبر" },
];

function getPerformanceLevel(score: number): { label: string; className: string } {
  if (score >= 90) return { label: "امتياز", className: "bg-green-100 text-green-800 border-green-200" };
  if (score >= 80) return { label: "جيد جداً", className: "bg-blue-100 text-blue-800 border-blue-200" };
  if (score >= 70) return { label: "جيد", className: "bg-slate-100 text-slate-800 border-slate-200" };
  return { label: "يحتاج تحسين", className: "bg-amber-100 text-amber-800 border-amber-200" };
}

function getGradeLetter(score: number): string {
  if (score >= 90) return "A";
  if (score >= 80) return "B";
  if (score >= 70) return "C";
  if (score >= 60) return "D";
  if (score >= 50) return "E";
  return "F";
}

function getPeerIndicator(score: number): { label: string; className: string } {
  if (score >= 80) return { label: "أعلى من المتوسط", className: "text-green-700" };
  if (score >= 60) return { label: "ضمن المتوسط", className: "text-slate-700" };
  return { label: "أقل من المتوسط", className: "text-amber-700" };
}

function getExecutiveSummaryTone(score: number): string {
  if (score >= 85) return "أداء مرتفع";
  if (score >= 70) return "ضمن المستوى المقبول";
  if (score >= 55) return "يحتاج تحسينًا واضحًا";
  return "يتطلب خطة رفع عاجلة";
}

/** لون شريط التقدم حسب النسبة */
function progressBarColor(pct: number): string {
  if (pct < 50) return "bg-red-500";
  if (pct < 80) return "bg-amber-500";
  return "bg-green-500";
}

function getPrimaryReason(aggregates: EvaluationAggregates): string {
  const entries = (Object.keys(CATEGORY_LABELS) as (keyof EvaluationAggregates)[])
    .map((key) => {
      const cap = EVALUATION_CAPS[key];
      if (cap <= 0) return null;
      const value = aggregates[key] ?? 0;
      const ratio = Math.min(1, value / cap);
      return { key, ratio, value, cap };
    })
    .filter(Boolean) as Array<{ key: keyof EvaluationAggregates; ratio: number; value: number; cap: number }>;

  if (entries.length === 0) return "لا توجد بيانات كافية لتحديد سبب رئيسي.";
  const lowest = entries.sort((a, b) => a.ratio - b.ratio)[0];
  return `أقل إنجاز في «${CATEGORY_LABELS[lowest.key]}» (${lowest.value} من ${lowest.cap}).`;
}

interface EvaluationPageClientProps {
  initialAggregates: EvaluationAggregates;
  initialGoals: GoalsInput | null;
  initialAvailableYears: number[];
  initialPeriod: EvaluationPeriod | null;
  initialPreviousAggregates: EvaluationAggregates | null;
}

export function EvaluationPageClient({
  initialAggregates,
  initialGoals,
  initialAvailableYears,
  initialPeriod,
  initialPreviousAggregates,
}: EvaluationPageClientProps) {
  const [aggregates, setAggregates] = useState(initialAggregates);
  const [goals, setGoals] = useState<GoalsInput | null>(initialGoals);
  const [availableYears, setAvailableYears] = useState(initialAvailableYears);
  const [period, setPeriod] = useState<EvaluationPeriod | null>(initialPeriod);
  const [previousAggregates, setPreviousAggregates] = useState<EvaluationAggregates | null>(
    initialPreviousAggregates
  );
  const [filterMode, setFilterMode] = useState<"overall" | "period">(
    initialPeriod ? "period" : "overall"
  );
  const [selectedYear, setSelectedYear] = useState<string>(
    initialPeriod?.year?.toString() ?? ""
  );
  const [selectedMonth, setSelectedMonth] = useState<string>(
    initialPeriod?.month?.toString() ?? "all"
  );
  const [isPending, startTransition] = useTransition();
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);
  const [exportScope, setExportScope] = useState<"current" | "overall">("current");

  const loadData = (newPeriod: EvaluationPeriod | null) => {
    startTransition(async () => {
      const result = await getEvaluationData(newPeriod ?? undefined);
      if ("error" in result) {
        setToast({ message: result.error, type: "error" });
        return;
      }
      setAggregates(result.aggregates);
      setGoals(result.goals);
      setAvailableYears(result.availableYears);
      setPeriod(result.period);
      setPreviousAggregates(result.previousAggregates ?? null);
    });
  };

  const handleApplyFilter = () => {
    if (filterMode === "overall") {
      loadData(null);
      return;
    }
    const year = selectedYear ? parseInt(selectedYear, 10) : undefined;
    const month = selectedMonth && selectedMonth !== "all" ? parseInt(selectedMonth, 10) : undefined;
    if (year == null) {
      setToast({ message: "اختر السنة", type: "error" });
      return;
    }
    loadData({ year, month });
  };

  const totalScore = computeOverallScore(aggregates);
  const previousScore = previousAggregates != null ? computeOverallScore(previousAggregates) : null;
  const scoreDelta = previousScore != null ? totalScore - previousScore : null;
  const categories = (Object.keys(CATEGORY_LABELS) as (keyof EvaluationAggregates)[]).filter(
    (k) => k in aggregates
  );

  const goalsKeysWithTarget = goals != null
    ? categories.filter((key) => ((goals as Record<string, number>)[key] ?? 0) > 0)
    : [];
  const achievementPercent =
    goalsKeysWithTarget.length > 0
      ? Math.round(
          goalsKeysWithTarget.reduce((sum, key) => {
            const g = (goals as Record<string, number>)[key] ?? 0;
            const a = aggregates[key] ?? 0;
            return sum + (achievementPercentSingle(a, g) ?? 0);
          }, 0) / goalsKeysWithTarget.length
        )
      : null;

  const categoriesMet =
    goals != null
      ? categories.filter((key) => {
          const g = (goals as Record<string, number>)[key] ?? 0;
          const a = aggregates[key] ?? 0;
          if (g <= 0) return false;
          return (achievementPercentSingle(a, g) ?? 0) >= 100;
        }).length
      : 0;

  const standardsCheck = [
    {
      label: INTERNATIONAL_STANDARDS.research.label,
      met: (aggregates.research ?? 0) >= INTERNATIONAL_STANDARDS.research.min,
      value: aggregates.research ?? 0,
    },
    {
      label: INTERNATIONAL_STANDARDS.conferences.label,
      met: (aggregates.conferences ?? 0) >= INTERNATIONAL_STANDARDS.conferences.min,
      value: aggregates.conferences ?? 0,
    },
    {
      label: INTERNATIONAL_STANDARDS.supervision.label,
      met: (aggregates.supervision ?? 0) >= INTERNATIONAL_STANDARDS.supervision.min,
      value: aggregates.supervision ?? 0,
    },
  ];
  const internationalPercent =
    standardsCheck.length > 0
      ? Math.round(
          (standardsCheck.filter((s) => s.met).length / standardsCheck.length) * 100
        )
      : 0;

  const periodLabel =
    period == null
      ? "الإجمالي (كل البيانات)"
      : period.month != null
        ? `${period.year} – ${MONTHS.find((m) => m.value === String(period.month))?.label ?? period.month}`
        : `${period.year}`;
  const printYear = period?.year ?? new Date().getFullYear();
  const printMonth = period?.month ?? undefined;

  const chartData = categories
    .map((key) => ({
      name: CATEGORY_LABELS[key],
      value: aggregates[key] ?? 0,
      color:
        key === "research"
          ? "#2563EB"
          : key === "conferences"
            ? "#10b981"
            : key === "supervision"
              ? "#f59e0b"
              : "#8b5cf6",
    }))
    .filter((d) => d.value > 0);

  const barChartData = categories.map((key) => ({
    name: CATEGORY_LABELS[key],
    "عدد النشاطات": aggregates[key] ?? 0,
  }));

  const goalVsAchievedData =
    goals != null
      ? categories
          .filter((key) => ((goals as Record<string, number>)[key] ?? 0) > 0)
          .map((key) => ({
            name: CATEGORY_LABELS[key],
            "المنجز": aggregates[key] ?? 0,
            "الهدف": (goals as Record<string, number>)[key] ?? 0,
          }))
      : [];

  const performanceLevel = getPerformanceLevel(totalScore);
  const gradeLetter = getGradeLetter(totalScore);
  const peerIndicator = getPeerIndicator(totalScore);
  const executiveSummaryTone = getExecutiveSummaryTone(totalScore);
  const suggestions = buildEvaluationSuggestions({ aggregates, goals, totalScore });

  const tableRows = categories.map((key) => {
    const achieved = aggregates[key] ?? 0;
    const goal = (goals as Record<string, number> | null)?.[key] ?? null;
    const cap = EVALUATION_CAPS[key];
    const weight = EVALUATION_WEIGHTS[key];
    const ratio = cap > 0 ? Math.min(1, achieved / cap) : 0;
    const weightImpact = Math.round(ratio * weight);
    const pct = achievementPercentSingle(achieved, goal ?? 0);
    const below70 = pct != null && pct < 70;
    return {
      key,
      achieved,
      goal,
      pct,
      weightImpact,
      weight,
      below70,
    };
  });

  const yearOptions =
    availableYears.length > 0
      ? availableYears
      : [new Date().getFullYear(), new Date().getFullYear() - 1];

  const kpiMobileItems = [
    {
      key: "score",
      label: "النقاط / 100",
      value: String(totalScore),
      icon: Award,
      softBg: "bg-blue-50",
      softText: "text-blue-600",
    },
    {
      key: "achievement",
      label: "نسبة الإنجاز",
      value: achievementPercent != null ? `${achievementPercent}%` : "—",
      icon: Target,
      softBg: "bg-emerald-50",
      softText: "text-emerald-600",
    },
    {
      key: "categories",
      label: "الفئات المحققة",
      value: goals != null ? `${categoriesMet}/${categories.length}` : "—",
      icon: CheckCircle2,
      softBg: "bg-purple-50",
      softText: "text-purple-600",
    },
    {
      key: "period",
      label: "الفترة",
      value: periodLabel,
      icon: Calendar,
      softBg: "bg-amber-50",
      softText: "text-amber-600",
    },
  ];

  return (
    <div className="space-y-3 md:space-y-6 max-w-6xl mx-auto min-w-0" dir="rtl">
      {toast && (
        <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />
      )}

      {/* رأس الصفحة — موبايل (بدون تغيير جوهري) */}
      <div className="md:hidden flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h1 className="text-base font-semibold text-gray-900 leading-snug truncate">
            التقييم والنقاط
          </h1>
          <p
            className="text-[11px] text-slate-600 leading-snug mt-0.5 line-clamp-2"
            aria-live="polite"
          >
            <span className="font-semibold text-slate-900">{totalScore}</span>
            <span className="text-slate-500"> / 100</span>
            <span className="mx-1.5 text-slate-300">·</span>
            <span className="font-medium text-slate-800">{performanceLevel.label}</span>
            <span className="mx-1.5 text-slate-300">·</span>
            <span className="text-slate-600">{executiveSummaryTone}</span>
            {previousScore != null && scoreDelta != null && (
              <>
                <span className="mx-1.5 text-slate-300">·</span>
                <span className="text-slate-600">
                  السابق {previousScore}
                  <span className={`mr-1 font-medium ${scoreDelta >= 0 ? "text-green-700" : "text-red-700"}`}>
                    ({scoreDelta >= 0 ? "+" : ""}
                    {scoreDelta})
                  </span>
                </span>
              </>
            )}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <Select
            value={exportScope}
            onValueChange={(v) => setExportScope(v as "current" | "overall")}
          >
            <SelectTrigger className="h-8 w-[112px] border-slate-200 text-slate-700 text-[10px] px-1.5">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="current">تصدير الفترة المعروضة</SelectItem>
              <SelectItem value="overall">تصدير الإجمالي (كل البيانات)</SelectItem>
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            size="sm"
            className="border-slate-200 text-slate-700 hover:bg-slate-50 h-8 px-2.5 text-[11px]"
            onClick={() => {
              const url = `/researcher/evaluation/print?year=${printYear}${
                printMonth ? `&month=${printMonth}` : ""
              }`;
              window.open(url, "_blank", "noopener,noreferrer");
            }}
          >
            <FileDown className="h-3.5 w-3.5 ml-1" />
            PDF
          </Button>
        </div>
      </div>

      {/* رأس الصفحة — حاسوب فقط: عنوان + ملخص مضغوط + إجراءات */}
      <div className="hidden md:block">
        <div className="flex items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">
              Evaluation
            </p>
            <h1 className="mt-0.5 text-xl font-semibold text-slate-900 leading-snug">
              التقييم والنقاط
            </h1>
            <p className="mt-1 text-sm text-slate-500 leading-snug">
              مقارنة الأداء بالخطة والمعايير — إجمالي أو لفترة محددة
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2"
              aria-live="polite"
            >
              <div className="min-w-0">
                <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-slate-400 leading-none">
                  النتيجة الحالية
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-800 leading-none">
                  <span className="tabular-nums text-[#1e3a5f]">{totalScore}</span>
                  <span className="text-slate-400"> / 100</span>
                  <span className="mx-1.5 text-slate-300">·</span>
                  <span>{performanceLevel.label}</span>
                  {previousScore != null && scoreDelta != null ? (
                    <span
                      className={`mr-1.5 text-xs font-medium ${
                        scoreDelta >= 0 ? "text-emerald-700" : "text-rose-700"
                      }`}
                    >
                      ({scoreDelta >= 0 ? "+" : ""}
                      {scoreDelta})
                    </span>
                  ) : null}
                </p>
              </div>
            </div>

            <Select
              value={exportScope}
              onValueChange={(v) => setExportScope(v as "current" | "overall")}
            >
              <SelectTrigger className="h-9 w-[11.5rem] border-slate-200 text-slate-700 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="current">تصدير الفترة المعروضة</SelectItem>
                <SelectItem value="overall">تصدير الإجمالي</SelectItem>
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="sm"
              className="h-9 border-slate-200 text-slate-700 hover:bg-slate-50 px-3 text-xs"
              onClick={() => {
                const url = `/researcher/evaluation/print?year=${printYear}${
                  printMonth ? `&month=${printMonth}` : ""
                }`;
                window.open(url, "_blank", "noopener,noreferrer");
              }}
            >
              <FileDown className="h-3.5 w-3.5 ml-1.5" />
              تصدير PDF
            </Button>
          </div>
        </div>
      </div>

      {/* فلترة موبايل: سطر واحد */}
      <div className="md:hidden rounded-xl bg-slate-50 p-1.5">
        <div className="flex items-center gap-1 flex-nowrap min-w-0">
          <Button
            variant={filterMode === "overall" ? "default" : "outline"}
            size="sm"
            onClick={() => setFilterMode("overall")}
            className={`h-8 px-1.5 text-[10px] shrink-0 ${
              filterMode === "overall" ? "bg-[#2563EB] hover:bg-[#1D4ED8]" : "bg-white"
            }`}
          >
            الإجمالي
          </Button>
          <Button
            variant={filterMode === "period" ? "default" : "outline"}
            size="sm"
            onClick={() => setFilterMode("period")}
            className={`h-8 px-1.5 text-[10px] shrink-0 ${
              filterMode === "period" ? "bg-[#2563EB] hover:bg-[#1D4ED8]" : "bg-white"
            }`}
          >
            فترة
          </Button>
          {filterMode === "period" && (
            <>
              <Select
                value={selectedYear || "__none__"}
                onValueChange={(v) => setSelectedYear(v === "__none__" ? "" : v)}
              >
                <SelectTrigger className="h-8 rounded-lg bg-white text-[10px] px-1.5 min-w-0 flex-1">
                  <SelectValue placeholder="السنة" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">السنة</SelectItem>
                  {yearOptions.map((y) => (
                    <SelectItem key={y} value={String(y)}>
                      {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                <SelectTrigger className="h-8 rounded-lg bg-white text-[10px] px-1.5 min-w-0 flex-1">
                  <SelectValue placeholder="الشهر" />
                </SelectTrigger>
                <SelectContent>
                  {MONTHS.map((m) => (
                    <SelectItem key={m.value} value={m.value}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </>
          )}
          <Button
            onClick={handleApplyFilter}
            disabled={isPending || (filterMode === "period" && !selectedYear)}
            size="sm"
            className="h-8 px-2 text-[10px] shrink-0 bg-[#2563EB] hover:bg-[#1D4ED8]"
          >
            {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "تطبيق"}
          </Button>
        </div>
      </div>

      {/* فلترة سطح المكتب فقط — شريط أدوات مضغوط */}
      <div className="hidden md:block overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex items-center justify-between gap-4 px-4 py-3">
          <div className="min-w-0 flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
              <Calendar className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="text-sm font-semibold text-slate-900 leading-none">
                  فترة التقييم
                </p>
                <span
                  className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-slate-100 text-slate-400 cursor-help"
                  title="اختر الإجمالي أو فترة محددة ثم اضغط تطبيق لتحديث النتائج."
                >
                  <Info className="h-2.5 w-2.5" />
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 leading-none truncate">
                {filterMode === "overall"
                  ? "عرض كل البيانات"
                  : selectedYear
                    ? `الفترة: ${selectedYear}${
                        selectedMonth && selectedMonth !== "all"
                          ? ` / ${
                              MONTHS.find((m) => m.value === selectedMonth)?.label ??
                              selectedMonth
                            }`
                          : ""
                      }`
                    : "اختر السنة لتطبيق الفترة"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setFilterMode("overall")}
                className={`h-8 px-3 text-xs rounded-md ${
                  filterMode === "overall"
                    ? "bg-white text-slate-900 shadow-sm hover:bg-white"
                    : "text-slate-600 hover:bg-transparent hover:text-slate-900"
                }`}
              >
                الإجمالي
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setFilterMode("period")}
                className={`h-8 px-3 text-xs rounded-md ${
                  filterMode === "period"
                    ? "bg-white text-slate-900 shadow-sm hover:bg-white"
                    : "text-slate-600 hover:bg-transparent hover:text-slate-900"
                }`}
              >
                فترة محددة
              </Button>
            </div>

            {filterMode === "period" ? (
              <>
                <Select
                  value={selectedYear || "__none__"}
                  onValueChange={(v) => setSelectedYear(v === "__none__" ? "" : v)}
                >
                  <SelectTrigger className="h-8 w-[6.5rem] text-xs border-slate-200">
                    <SelectValue placeholder="السنة" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">السنة</SelectItem>
                    {yearOptions.map((y) => (
                      <SelectItem key={y} value={String(y)}>
                        {y}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                  <SelectTrigger className="h-8 w-[7.5rem] text-xs border-slate-200">
                    <SelectValue placeholder="الشهر" />
                  </SelectTrigger>
                  <SelectContent>
                    {MONTHS.map((m) => (
                      <SelectItem key={m.value} value={m.value}>
                        {m.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </>
            ) : null}

            <Button
              onClick={handleApplyFilter}
              disabled={isPending || (filterMode === "period" && !selectedYear)}
              size="sm"
              className="h-8 px-3 text-xs bg-[#1e3a5f] hover:bg-[#163056]"
            >
              {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "تطبيق"}
            </Button>
          </div>
        </div>
      </div>

      {/* أنواع التقييم — موبايل مضغوط */}
      <div className="md:hidden grid grid-cols-3 gap-1.5">
        <div className="flex flex-col items-center justify-center gap-1 p-2 rounded-xl border border-slate-100 bg-white shadow-sm min-h-[72px] text-center">
          <div className="bg-blue-50 p-1.5 rounded-lg">
            <Award className="h-3.5 w-3.5 text-blue-600" />
          </div>
          <p className="text-[10px] font-medium text-slate-800 leading-tight">التقييم الشامل</p>
        </div>
        <div className="flex flex-col items-center justify-center gap-1 p-2 rounded-xl border border-slate-100 bg-white shadow-sm min-h-[72px] text-center">
          <div className="bg-emerald-50 p-1.5 rounded-lg">
            <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
          </div>
          <p className="text-[10px] font-medium text-slate-800 leading-tight">المعايير الدولية</p>
        </div>
        <div className="flex flex-col items-center justify-center gap-1 p-2 rounded-xl border border-slate-100 bg-white shadow-sm min-h-[72px] text-center">
          <div className="bg-amber-50 p-1.5 rounded-lg">
            <Target className="h-3.5 w-3.5 text-amber-600" />
          </div>
          <p className="text-[10px] font-medium text-slate-800 leading-tight">أهداف الخطة</p>
        </div>
      </div>

      {/* أنواع التقييم — سطح المكتب */}
      <div className="hidden md:grid md:grid-cols-3 gap-3">
        <div className="flex items-center gap-3 p-3 rounded-lg border border-slate-100 bg-white shadow-sm">
          <div className="bg-blue-500/10 p-2 rounded-lg">
            <Award className="h-4 w-4 text-blue-600" />
          </div>
          <div>
            <p className="text-sm font-medium text-slate-800">التقييم الشامل</p>
            <p className="text-xs text-slate-500">النقاط المرجّحة لكل الفئات حتى 100.</p>
          </div>
        </div>
        <div className="flex items-center gap-3 p-3 rounded-lg border border-slate-100 bg-white shadow-sm">
          <div className="bg-emerald-500/10 p-2 rounded-lg">
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <div>
            <p className="text-sm font-medium text-slate-800">المقارنة مع المعايير الدولية</p>
            <p className="text-xs text-slate-500">مطابقة الحدود الدنيا للبحوث والمؤتمرات والإشراف.</p>
          </div>
        </div>
        <div className="flex items-center gap-3 p-3 rounded-lg border border-slate-100 bg-white shadow-sm">
          <div className="bg-amber-500/10 p-2 rounded-lg">
            <Target className="h-4 w-4 text-amber-600" />
          </div>
          <div>
            <p className="text-sm font-medium text-slate-800">مقارنة أهداف الخطة العلمية</p>
            <p className="text-xs text-slate-500">نسبة الإنجاز بناءً على الأهداف المحددة.</p>
          </div>
        </div>
      </div>

      {/* Hero — موبايل مضغوط */}
      <Card className="md:hidden border-slate-100 bg-white shadow-sm border-r-4 border-r-blue-500 gap-0 overflow-hidden rounded-xl">
        <CardContent className="p-2.5">
          <div className="flex items-center gap-2.5">
            <div
              className={`rounded-full px-3 py-2 shrink-0 text-center ${
                totalScore >= 80
                  ? "bg-green-50"
                  : totalScore >= 60
                    ? "bg-blue-50"
                    : "bg-amber-50"
              }`}
            >
              <span
                className={`text-2xl font-black tabular-nums leading-none ${
                  totalScore >= 80
                    ? "text-green-600"
                    : totalScore >= 60
                      ? "text-blue-600"
                      : "text-amber-600"
                }`}
              >
                {totalScore}
              </span>
              <p className="text-[10px] text-slate-500 mt-0.5">/ 100 · {gradeLetter}</p>
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-[10px] text-slate-500">التقييم الكلي</p>
              <Badge className={`${performanceLevel.className} text-[10px]`} variant="outline">
                {performanceLevel.label}
              </Badge>
              {scoreDelta != null && (
                <div className="flex items-center gap-1 text-[10px]">
                  {scoreDelta >= 0 ? (
                    <TrendingUp className="h-3 w-3 text-green-600" />
                  ) : (
                    <TrendingDown className="h-3 w-3 text-red-600" />
                  )}
                  <span className={scoreDelta >= 0 ? "text-green-700" : "text-red-700"}>
                    {scoreDelta >= 0 ? "+" : ""}
                    {scoreDelta} عن السابق
                  </span>
                </div>
              )}
              <p className={`text-[10px] font-medium ${peerIndicator.className}`}>
                {peerIndicator.label}
              </p>
            </div>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            <div className="p-2 rounded-lg bg-slate-50 border border-slate-100 min-h-[56px] flex flex-col justify-center">
              <p className="text-[10px] text-slate-500 mb-0.5">الخطة العلمية</p>
              <p className="text-sm font-bold text-slate-900 tabular-nums">
                {achievementPercent != null ? `${achievementPercent}%` : "—"}
              </p>
            </div>
            <div className="p-2 rounded-lg bg-slate-50 border border-slate-100 min-h-[56px] flex flex-col justify-center">
              <p className="text-[10px] text-slate-500 mb-0.5">المعايير الدولية</p>
              <p className="text-sm font-bold text-slate-900 tabular-nums">{internationalPercent}%</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Hero — حاسوب فقط: بطاقة تقييم كلي مضغوطة ورسمية */}
      <Card className="hidden md:block relative overflow-hidden border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <span
          className="pointer-events-none absolute inset-y-0 start-0 w-[3px] bg-[#1e3a5f]"
          aria-hidden
        />
        <CardContent className="p-4 ps-5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <div
                className={`flex h-[4.75rem] w-[4.75rem] shrink-0 flex-col items-center justify-center rounded-2xl border ${
                  totalScore >= 80
                    ? "border-emerald-100 bg-emerald-50/80"
                    : totalScore >= 60
                      ? "border-blue-100 bg-blue-50/80"
                      : "border-amber-100 bg-amber-50/80"
                }`}
              >
                <span
                  className={`text-2xl font-semibold tabular-nums leading-none ${
                    totalScore >= 80
                      ? "text-emerald-700"
                      : totalScore >= 60
                        ? "text-blue-700"
                        : "text-amber-700"
                  }`}
                >
                  {totalScore}
                </span>
                <span className="mt-1 text-[10px] font-medium text-slate-500 leading-none">
                  / 100
                </span>
              </div>

              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                  Overall Score
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <h2 className="text-[15px] font-semibold text-slate-900 leading-none">
                    التقييم الكلي
                  </h2>
                  <Badge
                    className={`${performanceLevel.className} h-6 px-2 text-[10px]`}
                    variant="outline"
                  >
                    {performanceLevel.label}
                  </Badge>
                  <span
                    className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-600"
                    title="تصنيف حرفي تقريبي مبني على التقييم من 100."
                  >
                    {gradeLetter}
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                  {scoreDelta != null ? (
                    <span className="inline-flex items-center gap-1">
                      {scoreDelta >= 0 ? (
                        <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <TrendingDown className="h-3.5 w-3.5 text-rose-600" />
                      )}
                      <span
                        className={
                          scoreDelta >= 0 ? "text-emerald-700" : "text-rose-700"
                        }
                      >
                        {scoreDelta >= 0 ? "+" : ""}
                        {scoreDelta} عن الفترة السابقة
                      </span>
                    </span>
                  ) : (
                    <span>مجموع النقاط المرجّحة حتى سقف 100</span>
                  )}
                  <span className="text-slate-300">·</span>
                  <span>
                    بين الزملاء:{" "}
                    <span className={`font-medium ${peerIndicator.className}`}>
                      {peerIndicator.label}
                    </span>
                  </span>
                </div>
              </div>
            </div>

            <div className="shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70">
              <div className="grid grid-cols-2 divide-x divide-x-reverse divide-slate-200">
                <div
                  className="min-w-[8.5rem] px-3.5 py-2.5"
                  title={
                    achievementPercent == null
                      ? "لم تُحدد أهداف في الخطة العلمية لهذه الفئات، لذلك لا تُحسب نسبة الإنجاز."
                      : undefined
                  }
                >
                  <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-slate-400 leading-none">
                    الخطة العلمية
                  </p>
                  <p className="mt-1.5 text-lg font-semibold tabular-nums leading-none text-slate-900">
                    {achievementPercent != null ? `${achievementPercent}%` : "—"}
                  </p>
                </div>
                <div
                  className="min-w-[8.5rem] px-3.5 py-2.5"
                  title="المطابقة تعني استيفاء الحد الأدنى لكل معيار دولي (بحوث، مؤتمرات، إشراف)."
                >
                  <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-slate-400 leading-none">
                    المعايير الدولية
                  </p>
                  <p className="mt-1.5 text-lg font-semibold tabular-nums leading-none text-slate-900">
                    {internationalPercent}%
                  </p>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* نسبة الإنجاز — موبايل مضغوط */}
      <Card className="md:hidden border-slate-100 bg-white shadow-sm gap-0 overflow-hidden rounded-xl">
        <CardContent className="p-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <div className="bg-emerald-50 p-1.5 rounded-lg shrink-0">
              <Target className="h-3.5 w-3.5 text-emerald-600" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold text-slate-800">نسبة الإنجاز من أهداف الخطة</p>
              <p className="text-[10px] text-slate-500 truncate">
                {achievementPercent != null
                  ? "متوسط التقدم مقابل الأهداف"
                  : "لا توجد أهداف محددة"}
              </p>
            </div>
          </div>
          <div className="text-xl font-black tabular-nums text-slate-900 shrink-0">
            {achievementPercent != null ? `${achievementPercent}%` : "--"}
          </div>
        </CardContent>
      </Card>

      {/* نسبة الإنجاز — سطح المكتب */}
      <Card className="hidden md:block border-slate-100 bg-white shadow-lg">
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Target className="h-4 w-4 text-emerald-600" />
            نسبة الإنجاز من أهداف الخطة
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between gap-4">
            <div className="text-3xl font-black text-slate-900">
              {achievementPercent != null ? `${achievementPercent}%` : "--"}
            </div>
            <div className="text-sm text-slate-600">
              {achievementPercent != null
                ? "تعكس نسبة الإنجاز متوسط التقدم مقابل الأهداف المحددة."
                : "لا توجد أهداف محددة في الخطة العلمية لهذه الفترة، لذا لا يمكن احتساب نسبة الإنجاز."}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* KPI موبايل 2×2 */}
      <div className="grid grid-cols-2 gap-2 md:hidden">
        {kpiMobileItems.map(({ key, label, value, icon: Icon, softBg, softText }) => (
          <div
            key={key}
            className="h-[64px] rounded-xl border border-slate-100 bg-white px-2.5 py-2 min-w-0 shadow-sm flex items-center"
          >
            <div className="flex items-center gap-2 min-w-0 w-full">
              <div className={`h-8 w-8 rounded-lg ${softBg} flex items-center justify-center shrink-0`}>
                <Icon className={`h-3.5 w-3.5 ${softText}`} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold tabular-nums text-gray-900 leading-none truncate">
                  {value}
                </div>
                <p className="mt-1 text-[10px] text-slate-500 leading-tight truncate">{label}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* KPI سطح المكتب */}
      <div className="hidden md:grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="border border-slate-100 border-r-4 border-r-blue-500 bg-white shadow-lg min-h-[92px]">
          <CardContent className="p-4 h-full flex flex-col justify-between">
            <div className="flex items-center justify-between gap-3 mb-2">
              <div className="bg-blue-500/10 p-2 rounded-lg flex-shrink-0">
                <Award className="h-4 w-4 text-blue-600" />
              </div>
              <div className="text-xl md:text-2xl font-black text-gray-900">{totalScore}</div>
            </div>
            <p className="text-xs text-slate-500 leading-tight">النقاط الإجمالية (من 100)</p>
          </CardContent>
        </Card>
        <Card
          className="border border-slate-100 border-r-4 border-r-emerald-500 bg-white shadow-lg min-h-[92px]"
          title={
            achievementPercent == null
              ? "لم تُحدد أهداف في الخطة العلمية، لذلك لا تُحسب نسبة الإنجاز."
              : undefined
          }
        >
          <CardContent className="p-4 h-full flex flex-col justify-between">
            <div className="flex items-center justify-between gap-3 mb-2">
              <div className="bg-emerald-500/10 p-2 rounded-lg flex-shrink-0">
                <Target className="h-4 w-4 text-emerald-600" />
              </div>
              <div className="text-xl md:text-2xl font-black text-gray-900">
                {achievementPercent != null ? `${achievementPercent}%` : "غير محدد بالخطة"}
              </div>
            </div>
            <p className="text-xs text-slate-500 leading-tight">نسبة الإنجاز من الأهداف</p>
          </CardContent>
        </Card>
        <Card
          className="border border-slate-100 border-r-4 border-r-purple-500 bg-white shadow-lg min-h-[92px]"
          title={
            goals == null
              ? "لم تُحدد أهداف في الخطة العلمية، لذلك لا يُحسب عدد الفئات المحققة."
              : undefined
          }
        >
          <CardContent className="p-4 h-full flex flex-col justify-between">
            <div className="flex items-center justify-between gap-3 mb-2">
              <div className="bg-purple-500/10 p-2 rounded-lg flex-shrink-0">
                <CheckCircle2 className="h-4 w-4 text-purple-600" />
              </div>
              <div className="text-xl md:text-2xl font-black text-gray-900">
                {goals != null ? `${categoriesMet} / ${categories.length}` : "غير محدد بالخطة"}
              </div>
            </div>
            <p className="text-xs text-slate-500 leading-tight">الفئات المحققة</p>
          </CardContent>
        </Card>
        <Card className="border border-slate-100 border-r-4 border-r-amber-500 bg-white shadow-lg min-h-[92px]">
          <CardContent className="p-4 h-full flex flex-col justify-between gap-2">
            <div className="flex items-start justify-between gap-3">
              <div className="bg-amber-500/10 p-2 rounded-lg flex-shrink-0">
                <Calendar className="h-4 w-4 text-amber-600" />
              </div>
              <div className="text-sm font-bold text-gray-900 leading-snug break-words min-w-0 text-end">
                {periodLabel}
              </div>
            </div>
            <p className="text-xs text-slate-500 leading-tight">الفترة المعروضة</p>
          </CardContent>
        </Card>
      </div>

      {/* الرسوم */}
      <div>
        <h3 className="text-sm md:text-lg font-semibold text-gray-900 mb-2.5 md:mb-4">توزيع النشاط</h3>

        {/* موبايل */}
        <div className="md:hidden space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <Card className="border-slate-100 bg-white shadow-sm gap-0 overflow-hidden rounded-xl h-[168px]">
              <CardHeader className="px-2 pt-2 pb-0">
                <CardTitle className="text-[11px] font-semibold text-gray-900 leading-tight">
                  توزيع النشاط
                </CardTitle>
              </CardHeader>
              <CardContent className="p-2 pt-1">
                <div className="h-[130px]">
                  {chartData.length > 0 ? (
                    <PieChart
                      data={chartData}
                      outerRadius={40}
                      innerRadius={14}
                      legendLayout="horizontal"
                      legendVerticalAlign="bottom"
                      legendWrapperStyle={{ fontSize: 10, paddingTop: 0 }}
                      tooltipLabel={(name, value) => `${name}: ${value}`}
                    />
                  ) : (
                    <EmptyChartState type="pie" />
                  )}
                </div>
              </CardContent>
            </Card>
            <Card className="border-slate-100 bg-white shadow-sm gap-0 overflow-hidden rounded-xl h-[168px]">
              <CardHeader className="px-2 pt-2 pb-0">
                <CardTitle className="text-[11px] font-semibold text-gray-900 leading-tight">
                  ملخص التقييم
                </CardTitle>
              </CardHeader>
              <CardContent className="p-2 pt-1 flex items-center justify-center h-[130px]">
                <div className="text-center">
                  <div className="text-2xl font-black tabular-nums text-gray-900 leading-none">
                    {totalScore}
                  </div>
                  <p className="mt-2 text-[10px] text-slate-500">
                    {performanceLevel.label}
                    {achievementPercent != null ? ` · ${achievementPercent}%` : ""}
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card className="border-slate-100 bg-white shadow-sm gap-0 overflow-hidden rounded-xl">
            <CardHeader className="px-2.5 pt-2 pb-0">
              <CardTitle className="text-[11px] font-semibold text-gray-900">حسب الفئة</CardTitle>
            </CardHeader>
            <CardContent className="p-2.5 pt-1">
              <div className="h-[132px]">
                {barChartData.some((d) => d["عدد النشاطات"] > 0) ? (
                  <BarChart
                    data={barChartData}
                    dataKeys={["عدد النشاطات"]}
                    colors={["#2563EB"]}
                    tooltipLabel={(name, count) => `${name}: ${count}`}
                    tickFontSize={10}
                  />
                ) : (
                  <EmptyChartState type="bar" />
                )}
              </div>
            </CardContent>
          </Card>

          {goalVsAchievedData.length > 0 && (
            <Card className="border-slate-100 bg-white shadow-sm gap-0 overflow-hidden rounded-xl">
              <CardHeader className="px-2.5 pt-2 pb-0">
                <CardTitle className="text-[11px] font-semibold text-gray-900">
                  الإنجاز مقابل الهدف
                </CardTitle>
              </CardHeader>
              <CardContent className="p-2.5 pt-1">
                <div className="h-[132px]">
                  <BarChart
                    data={goalVsAchievedData}
                    dataKeys={["المنجز", "الهدف"]}
                    colors={["#10b981", "#f59e0b"]}
                    tooltipLabel={(name, value) => `${name}: ${value}`}
                    tickFontSize={10}
                  />
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* سطح المكتب */}
        <div className="hidden md:block">
          <div className="grid grid-cols-12 gap-4">
            <Card className="border border-slate-100 bg-white shadow-lg col-span-12 lg:col-span-4">
              <CardContent className="pt-4 pb-4 px-4">
                <h4 className="text-base font-semibold text-gray-900 mb-3">توزيع النشاط (دائري)</h4>
                <div className="h-[300px]">
                  {chartData.length > 0 ? (
                    <PieChart
                      data={chartData}
                      tooltipLabel={(name, value) => `${name}: ${value}`}
                      legendLayout="horizontal"
                      legendVerticalAlign="bottom"
                      outerRadius={80}
                      innerRadius={28}
                      legendWrapperStyle={{ fontSize: "11px" }}
                    />
                  ) : (
                    <EmptyChartState type="pie" />
                  )}
                </div>
              </CardContent>
            </Card>
            <Card className="border border-slate-100 bg-white shadow-lg col-span-12 lg:col-span-8">
              <CardContent className="pt-4 pb-4 px-4">
                <h4 className="text-base font-semibold text-gray-900 mb-3">توزيع النشاط حسب الفئة</h4>
                <div className="h-[300px]">
                  {barChartData.some((d) => d["عدد النشاطات"] > 0) ? (
                    <BarChart
                      data={barChartData}
                      dataKeys={["عدد النشاطات"]}
                      colors={["#2563EB"]}
                      tooltipLabel={(name, count) => `${name}: ${count}`}
                      legendLayout="horizontal"
                      legendVerticalAlign="bottom"
                      tickFontSize={11}
                    />
                  ) : (
                    <EmptyChartState type="bar" />
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
          {goalVsAchievedData.length > 0 && (
            <Card className="border border-slate-100 bg-white shadow-lg mt-4">
              <CardContent className="pt-4 pb-4 px-4">
                <h4 className="text-base font-semibold text-gray-900 mb-3">الإنجاز مقابل الهدف</h4>
                <div className="h-[280px]">
                  <BarChart
                    data={goalVsAchievedData}
                    dataKeys={["المنجز", "الهدف"]}
                    colors={["#10b981", "#f59e0b"]}
                    tooltipLabel={(name, value) => `${name}: ${value}`}
                    legendLayout="horizontal"
                    legendVerticalAlign="bottom"
                    tickFontSize={11}
                  />
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* تفصيل الفئات */}
      <Card className="border-slate-100 bg-white shadow-sm md:shadow-lg gap-0 overflow-hidden rounded-xl">
        <CardHeader className="px-3 pt-3 pb-2 md:px-6 md:pt-6 md:pb-3">
          <CardTitle className="text-sm md:text-base">
            <span className="md:hidden">تفصيل الفئات</span>
            <span className="hidden md:inline">
              تفصيل الفئات (المنجز، الهدف، نسبة الإنجاز، تأثير الوزن)
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="px-3 pb-3 md:px-6 md:pb-6">
          {tableRows.every((r) => r.pct == null) && (
            <p className="text-[11px] md:text-sm text-slate-600 mb-2 md:mb-3">
              حدّث أهداف الخطة العلمية لرؤية نسبة الإنجاز وشريط التقدم لكل فئة.
            </p>
          )}

          {/* موبايل: بطاقات */}
          <div className="md:hidden space-y-2">
            {tableRows.map((row) => (
              <div
                key={row.key}
                className={`rounded-xl border border-slate-200 bg-white px-2.5 py-2.5 shadow-sm min-h-[96px] ${
                  row.below70 ? "bg-amber-50/40" : ""
                }`}
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <p className="text-xs font-semibold text-slate-900 truncate">
                    {CATEGORY_LABELS[row.key]}
                  </p>
                  <span className="text-[10px] text-slate-500 shrink-0">
                    وزن {row.weight} · تأثير {row.weightImpact}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <p className="text-[10px] text-slate-400">المنجز</p>
                    <p className="text-xs font-medium text-slate-800 tabular-nums">{row.achieved}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400">الهدف</p>
                    <p className="text-xs font-medium text-slate-800 tabular-nums">
                      {row.goal != null ? row.goal : "—"}
                    </p>
                  </div>
                </div>
                <div className="mt-2">
                  <p className="text-[10px] text-slate-400 mb-1">نسبة الإنجاز</p>
                  {row.pct != null ? (
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${progressBarColor(row.pct)}`}
                          style={{ width: `${Math.min(100, row.pct)}%` }}
                        />
                      </div>
                      <span
                        className={`text-[10px] font-medium shrink-0 ${
                          row.pct < 50
                            ? "text-red-700"
                            : row.pct < 80
                              ? "text-amber-700"
                              : "text-green-700"
                        }`}
                      >
                        {row.pct}%
                      </span>
                    </div>
                  ) : (
                    <span className="text-[10px] text-slate-500">غير محدد بالخطة</span>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* سطح المكتب: جدول */}
          <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-100">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50">
                  <TableHead className="text-right font-medium text-slate-600">الفئة</TableHead>
                  <TableHead className="text-right font-medium text-slate-600">المنجز</TableHead>
                  <TableHead className="text-right font-medium text-slate-600">الهدف</TableHead>
                  <TableHead className="text-right font-medium text-slate-600">نسبة الإنجاز</TableHead>
                  <TableHead className="text-right font-medium text-slate-600">الوزن</TableHead>
                  <TableHead className="text-right font-medium text-slate-600">تأثير الوزن</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tableRows.map((row) => (
                  <TableRow
                    key={row.key}
                    className={
                      row.below70
                        ? "hover:bg-slate-50/50 bg-amber-50/50"
                        : "hover:bg-slate-50/50"
                    }
                  >
                    <TableCell className="font-medium text-slate-900">
                      {CATEGORY_LABELS[row.key]}
                    </TableCell>
                    <TableCell>{row.achieved}</TableCell>
                    <TableCell>{row.goal != null ? row.goal : "غير محدد بالخطة"}</TableCell>
                    <TableCell
                      title={
                        row.pct == null
                          ? "لم يُحدد هدف لهذه الفئة في الخطة العلمية، لذلك لا تُحسب نسبة الإنجاز."
                          : undefined
                      }
                    >
                      {row.pct != null ? (
                        <div className="flex items-center gap-2 min-w-[100px]">
                          <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden min-w-[48px]">
                            <div
                              className={`h-full rounded-full ${progressBarColor(row.pct)}`}
                              style={{ width: `${Math.min(100, row.pct)}%` }}
                            />
                          </div>
                          <span
                            className={`text-sm font-medium shrink-0 ${
                              row.pct < 50
                                ? "text-red-700"
                                : row.pct < 80
                                  ? "text-amber-700"
                                  : "text-green-700"
                            }`}
                          >
                            {row.pct}%
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-500">غير محدد بالخطة</span>
                      )}
                    </TableCell>
                    <TableCell className="text-slate-500">{row.weight}</TableCell>
                    <TableCell className="text-slate-700 font-medium">{row.weightImpact}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* المعايير الدولية */}
      <Card className="border-slate-100 bg-white shadow-sm md:shadow-lg gap-0 overflow-hidden rounded-xl">
        <CardHeader className="px-3 pt-3 pb-2 md:px-6 md:pt-6 md:pb-3">
          <CardTitle className="text-sm md:text-base flex items-center gap-2">
            <TrendingUp className="h-3.5 w-3.5 md:h-4 md:w-4 text-[#2563EB]" />
            مقارنة مع المعايير الدولية
            {internationalPercent === 100 && (
              <Badge className="bg-green-100 text-green-800 border-green-200 text-[10px] md:text-xs" variant="outline">
                مستوفٍ
              </Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="px-3 pb-3 md:px-6 md:pb-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 md:gap-4">
            {standardsCheck.map((s) => (
              <div
                key={s.label}
                className="flex items-center justify-between p-2 md:p-3 rounded-lg border border-slate-100 bg-slate-50/50 min-h-[48px] md:min-h-0"
              >
                <span className="text-[10px] md:text-sm text-slate-700 leading-tight pl-2" dir="rtl">
                  {s.label}
                </span>
                <div className="flex items-center gap-1.5 md:gap-2 shrink-0">
                  <span className="text-xs md:text-sm font-medium tabular-nums">{s.value}</span>
                  {s.met ? (
                    <CheckCircle2 className="h-4 w-4 md:h-5 md:w-5 text-green-600" />
                  ) : (
                    <XCircle className="h-4 w-4 md:h-5 md:w-5 text-amber-600" />
                  )}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
