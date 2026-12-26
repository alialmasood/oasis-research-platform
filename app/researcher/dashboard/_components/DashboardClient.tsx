"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSilentRefresh } from "@/lib/useSilentRefresh";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { KpiStrip } from "./KpiStrip";
import { AcademicActivitiesGrid } from "./AcademicActivitiesGrid";
import { FiltersBar } from "./FiltersBar";
import { ChartsPanel } from "./ChartsPanel";
import { EvaluationCard } from "./EvaluationCard";
import { KpiRow } from "./KpiRow";
import { InsightsCard } from "./InsightsCard";
import { RankStatInline } from "./RankStatInline";
import { Trophy, Award, Medal, Download, Printer } from "lucide-react";
import { ActivityTimeline } from "./ActivityTimeline";
import { AnnualProgressCard } from "./AnnualProgressCard";
import { statsToKpis, activitiesToKpis } from "../_data/mockData";
import type { ResearchSummaryStats } from "@/lib/research/researchDashboardStats";
import type { AcademicActivityStats } from "@/lib/researcherAcademicStats";
import { onDashboardUpdate } from "@/lib/dashboardSync";
import type { DashboardChartsData } from "@/lib/dashboardCharts";
import type { AnnualProgressData } from "@/lib/annualProgress";
import type { TimelineActivity } from "@/lib/recentActivities";
import type { WeeklyTask } from "@/lib/weeklyPlan";
import { getAcademicYearLabel } from "@/lib/academicYear";
import type { IntelligenceDashboardSummary } from "@/lib/research/intelligence/read/approvedExtracted";
import { ResearchIntelligenceSummaryCard } from "./ResearchIntelligenceSummaryCard";
import {
  EMPTY_SOURCE_METRICS,
  SourceMetricsStrip,
  type DashboardSourceMetrics,
  type SourceMetricTriplet,
} from "./SourceMetricsStrip";
import {
  DashboardAdsCarousel,
  type DashboardAdSlide,
} from "./DashboardAdsCarousel";

type NullableMetricLike = {
  available?: boolean;
  value?: number | null;
} | null;

function metricNum(m: NullableMetricLike | undefined): number | null {
  if (!m || !m.available || m.value == null || !Number.isFinite(m.value)) {
    return null;
  }
  return m.value;
}

function asMetric(value: unknown): NullableMetricLike {
  if (!value || typeof value !== "object") return null;
  return value as NullableMetricLike;
}

function statusLabelOf(status: unknown): string | null {
  switch (status) {
    case "READY":
      return "جاهز";
    case "MISSING_LINK":
      return "بلا رابط";
    case "SYNCING":
      return "تحديث";
    case "STALE":
      return "يحتاج تحديثاً";
    case "UNAVAILABLE":
      return "غير متاح";
    case "ERROR":
      return "خطأ";
    default:
      return null;
  }
}

function extractSourceMetrics(sources: unknown[]): DashboardSourceMetrics {
  const next: DashboardSourceMetrics = {
    orcid: { ...EMPTY_SOURCE_METRICS.orcid },
    scopus: { ...EMPTY_SOURCE_METRICS.scopus },
    scholar: { ...EMPTY_SOURCE_METRICS.scholar },
  };

  for (const raw of sources) {
    if (!raw || typeof raw !== "object") continue;
    const view = raw as {
      source?: string;
      status?: string;
      payload?: Record<string, unknown> | null;
    };
    const statusLabel = statusLabelOf(view.status);
    const payload = view.payload;

    if (view.source === "ORCID") {
      next.orcid.statusLabel = statusLabel;
      if (payload && typeof payload === "object" && payload.source === "ORCID") {
        const works = Array.isArray(payload.works) ? payload.works : [];
        const totalWorks =
          typeof payload.totalWorks === "number" &&
          Number.isFinite(payload.totalWorks)
            ? payload.totalWorks
            : works.length;
        const withDoi = works.filter((w) => {
          if (!w || typeof w !== "object") return false;
          const doi = (w as { doi?: unknown }).doi;
          return typeof doi === "string" && doi.trim().length > 0;
        }).length;
        next.orcid = {
          works: totalWorks > 0 ? totalWorks : works.length || null,
          withDoi: withDoi > 0 ? withDoi : works.length ? 0 : null,
          statusLabel,
        };
      }
      continue;
    }

    if (view.source === "GOOGLE_SCHOLAR") {
      next.scholar.statusLabel = statusLabel;
      if (!payload || typeof payload !== "object" || payload.source !== "GOOGLE_SCHOLAR") {
        continue;
      }
      let publications =
        typeof payload.publicationsRetrieved === "number" &&
        Number.isFinite(payload.publicationsRetrieved)
          ? payload.publicationsRetrieved
          : null;
      if (publications == null && Array.isArray(payload.publications)) {
        publications = payload.publications.length;
      }
      next.scholar = {
        hIndex: metricNum(asMetric(payload.hIndexAll)),
        citations: metricNum(asMetric(payload.citationsAll)),
        publications,
        i10: metricNum(asMetric(payload.i10IndexAll)),
        statusLabel,
      };
      continue;
    }

    if (!payload || typeof payload !== "object") continue;

    if (view.source === "SCOPUS" && payload.source === "SCOPUS") {
      let publications = metricNum(asMetric(payload.documentsCount));
      if (publications == null) {
        const retrieved = payload.documentsRetrieved;
        publications =
          typeof retrieved === "number" && Number.isFinite(retrieved)
            ? retrieved
            : null;
      }
      next.scopus = {
        hIndex: metricNum(asMetric(payload.hIndex)),
        citations: metricNum(asMetric(payload.citationsCount)),
        publications,
        citingDocuments: metricNum(asMetric(payload.citingDocumentsCount)),
        statusLabel,
      };
    }
  }

  return next;
}

type DashboardClientProps = {
  welcomeName: string;
  welcomeHonorific?: string | null;
  initialIntelligenceSummary?: IntelligenceDashboardSummary | null;
  initialYear: string;
  initialMonth: string;
  initialType: string;
  initialAvailableYears: string[];
  initialAvailableMonths: string[];
  initialResearchStats: {
    filtered: ResearchSummaryStats;
  };
  initialAcademicStats: {
    filtered: AcademicActivityStats;
  };
  initialCharts: DashboardChartsData;
  initialAnnualProgress: AnnualProgressData;
  initialRecentActivities: TimelineActivity[];
  initialEvaluation: { score: number; suggestions: string[] };
  initialWeeklyPlan: WeeklyTask[];
  initialPointsScore: number;
  initialRanks: { universityRank: number; collegeRank: number; departmentRank: number };
  initialKpiData: {
    currentScore: number;
    previousScore: number;
    topIndexing: string;
    topActivity: string;
    lastUpdate: string;
  };
  initialExtractedCount?: number;
  initialAds?: DashboardAdSlide[];
};

export function DashboardClient({
  welcomeName,
  welcomeHonorific,
  initialIntelligenceSummary = null,
  initialYear,
  initialMonth,
  initialType,
  initialAvailableYears,
  initialAvailableMonths,
  initialResearchStats,
  initialAcademicStats,
  initialCharts,
  initialAnnualProgress,
  initialRecentActivities,
  initialEvaluation,
  initialWeeklyPlan,
  initialPointsScore,
  initialRanks,
  initialKpiData,
  initialExtractedCount = 0,
  initialAds,
}: DashboardClientProps) {
  const router = useRouter();
  const [selectedYear, setSelectedYear] = useState(initialYear);
  const [extractedCount, setExtractedCount] = useState(initialExtractedCount);
  const [selectedMonth, setSelectedMonth] = useState(initialMonth);
  const [selectedType, setSelectedType] = useState(initialType);
  const [availableYears, setAvailableYears] = useState(initialAvailableYears);
  const [availableMonths, setAvailableMonths] = useState(initialAvailableMonths);
  const [filteredResearchStats, setFilteredResearchStats] = useState(
    initialResearchStats.filtered
  );
  const [filteredAcademicStats, setFilteredAcademicStats] = useState(
    initialAcademicStats.filtered
  );
  const [chartsData, setChartsData] = useState(initialCharts);
  const [annualProgress, setAnnualProgress] = useState(initialAnnualProgress);
  const [evaluation, setEvaluation] = useState(initialEvaluation);
  const [weeklyPlan, setWeeklyPlan] = useState(initialWeeklyPlan);
  const [pointsScore, setPointsScore] = useState(initialPointsScore);
  const [pointsScoreFromServer, setPointsScoreFromServer] =
    useState(initialPointsScore);
  if (initialPointsScore !== pointsScoreFromServer) {
    setPointsScoreFromServer(initialPointsScore);
    setPointsScore(initialPointsScore);
  }
  const [sourceMetrics, setSourceMetrics] = useState<DashboardSourceMetrics>(
    EMPTY_SOURCE_METRICS
  );

  const refreshSourceMetrics = useCallback(async () => {
    let fromProfiles: DashboardSourceMetrics | null = null;
    try {
      const res = await fetch("/api/researcher/source-profiles", {
        credentials: "include",
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json?.sources)) {
          fromProfiles = extractSourceMetrics(json.sources);
        }
      }
    } catch {
      // تجاهل — نجرّب المسار الاحتياطي
    }

    let fallbackScopus: SourceMetricTriplet | null = null;
    const needFallback =
      !fromProfiles ||
      (fromProfiles.scopus.hIndex == null &&
        fromProfiles.scopus.citations == null &&
        fromProfiles.scopus.publications == null);

    if (needFallback) {
      try {
        const res = await fetch("/api/researcher/external-metrics", {
          credentials: "include",
          cache: "no-store",
        });
        if (res.ok) {
          const json = await res.json();
          const metrics = json?.metrics;
          if (metrics?.ok) {
            fallbackScopus = {
              hIndex:
                typeof metrics.hIndex === "number" ? metrics.hIndex : null,
              citations:
                typeof metrics.citedByCount === "number"
                  ? metrics.citedByCount
                  : null,
              publications:
                typeof metrics.publications === "number"
                  ? metrics.publications
                  : null,
            };
          }
        }
      } catch {
        // تجاهل فشل الاستخراج في لوحة التحكم
      }
    }

    if (fromProfiles) {
      setSourceMetrics({
        ...fromProfiles,
        scopus: fallbackScopus
          ? {
              ...fromProfiles.scopus,
              ...fallbackScopus,
              citingDocuments: fromProfiles.scopus.citingDocuments,
              statusLabel: fromProfiles.scopus.statusLabel,
            }
          : fromProfiles.scopus,
      });
    } else if (fallbackScopus) {
      setSourceMetrics({
        ...EMPTY_SOURCE_METRICS,
        scopus: {
          ...EMPTY_SOURCE_METRICS.scopus,
          ...fallbackScopus,
        },
      });
    }
  }, []);

  useEffect(() => {
    void refreshSourceMetrics().catch(() => undefined);
  }, [refreshSourceMetrics]);

  const handleExportReport = () => {
    const year =
      selectedYear && selectedYear !== "all"
        ? selectedYear
        : availableYears[0] || new Date().getFullYear().toString();
    window.open(`/researcher/evaluation/print?year=${year}`, "_blank", "noopener,noreferrer");
  };

  const handlePrint = () => {
    const year =
      selectedYear && selectedYear !== "all"
        ? selectedYear
        : availableYears[0] || new Date().getFullYear().toString();
    const month = selectedMonth && selectedMonth !== "all" ? `&month=${selectedMonth}` : "";
    window.open(`/researcher/evaluation/print?year=${year}${month}`, "_blank", "noopener,noreferrer");
  };

  const refreshAvailableYears = async (signal?: AbortSignal) => {
    const response = await fetch("/api/researcher/dashboard/available-periods", {
      signal,
      cache: "no-store",
    });
    if (!response.ok) return;
    const data = (await response.json()) as { years?: number[] };
    if (data.years) {
      setAvailableYears(data.years.map((y) => String(y)));
    }
  };

  const refreshAvailableMonths = async (signal?: AbortSignal) => {
    if (!selectedYear || selectedYear === "all") {
      setAvailableMonths([]);
      return;
    }
    const response = await fetch(
      `/api/researcher/dashboard/available-periods?year=${selectedYear}`,
      { signal, cache: "no-store" }
    );
    if (!response.ok) return;
    const data = (await response.json()) as { months?: number[] };
    if (data.months) {
      setAvailableMonths(data.months.map((m) => String(m)));
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    refreshAvailableYears(controller.signal).catch(() => undefined);
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    refreshAvailableMonths(controller.signal).catch(() => undefined);
    return () => controller.abort();
  }, [selectedYear]);

  useEffect(() => {
    if (availableYears.length === 0) {
      if (selectedYear !== "all" && selectedYear !== "") setSelectedYear("all");
      return;
    }
    // Allow "all" (كل السنوات). Only reset when a specific year is invalid.
    if (selectedYear === "all" || selectedYear === "") return;
    if (!availableYears.includes(selectedYear)) {
      setSelectedYear("all");
    }
  }, [availableYears, selectedYear]);

  useEffect(() => {
    // Month filter requires a specific year
    if (selectedYear === "all" || selectedYear === "") {
      if (selectedMonth !== "all") setSelectedMonth("all");
      return;
    }
    if (selectedMonth === "all") return;
    if (!availableMonths.includes(selectedMonth)) {
      setSelectedMonth("all");
    }
  }, [availableMonths, selectedMonth, selectedYear]);

  const handleYearChange = (year: string) => {
    setSelectedYear(year);
    if (year === "all") setSelectedMonth("all");
  };

  const refreshFilteredResearch = async (signal?: AbortSignal) => {
    const query = new URLSearchParams({
      year: selectedYear || "all",
      month: selectedMonth,
      type: selectedType,
    });
    const response = await fetch(`/api/researcher/dashboard/research-stats?${query}`, {
      signal,
      cache: "no-store",
    });
    if (!response.ok) return;
    const data = (await response.json()) as { filtered?: ResearchSummaryStats };
    if (data.filtered) setFilteredResearchStats(data.filtered);
  };

  const refreshFilteredAcademic = async (signal?: AbortSignal) => {
    const query = new URLSearchParams({
      year: selectedYear || "all",
      month: selectedMonth,
      type: selectedType,
    });
    const response = await fetch(`/api/researcher/dashboard/academic-stats?${query}`, {
      signal,
      cache: "no-store",
    });
    if (!response.ok) return;
    const data = (await response.json()) as { filtered?: AcademicActivityStats };
    if (data.filtered) setFilteredAcademicStats(data.filtered);
  };

  const refreshCharts = async (signal?: AbortSignal) => {
    const query = new URLSearchParams({
      year: selectedYear || "all",
      month: selectedMonth,
      type: selectedType,
    });
    const response = await fetch(`/api/researcher/dashboard/charts?${query}`, {
      signal,
      cache: "no-store",
    });
    if (!response.ok) return;
    const data = (await response.json()) as { charts?: DashboardChartsData };
    if (data.charts) setChartsData(data.charts);
  };

  const refreshAnnualProgress = async (signal?: AbortSignal) => {
    const year =
      selectedYear && selectedYear !== "all"
        ? selectedYear
        : availableYears[0] || new Date().getFullYear().toString();
    const response = await fetch(`/api/researcher/dashboard/annual-progress?year=${year}`, {
      signal,
      cache: "no-store",
    });
    if (!response.ok) return;
    const data = (await response.json()) as { progress?: AnnualProgressData };
    if (data.progress) setAnnualProgress(data.progress);
  };

  const refreshEvaluation = async (signal?: AbortSignal) => {
    const year = selectedYear || "all";
    const response = await fetch(`/api/researcher/dashboard/evaluation?year=${year}`, {
      signal,
      cache: "no-store",
    });
    if (!response.ok) return;
    const data = (await response.json()) as { score?: number; suggestions?: string[] };
    if (typeof data.score === "number" && Array.isArray(data.suggestions)) {
      setEvaluation({ score: data.score, suggestions: data.suggestions });
      setPointsScore(data.score);
    }
  };

  const refreshWeeklyPlan = async (signal?: AbortSignal) => {
    const year = selectedYear || "all";
    const response = await fetch(`/api/researcher/dashboard/weekly-plan?year=${year}`, {
      signal,
      cache: "no-store",
    });
    if (!response.ok) return;
    const data = (await response.json()) as { tasks?: WeeklyTask[] };
    if (Array.isArray(data.tasks)) setWeeklyPlan(data.tasks);
  };

  useEffect(() => {
    const controller = new AbortController();
    refreshFilteredResearch(controller.signal).catch(() => undefined);
    return () => controller.abort();
  }, [selectedYear, selectedMonth, selectedType]);

  useEffect(() => {
    const controller = new AbortController();
    refreshFilteredAcademic(controller.signal).catch(() => undefined);
    return () => controller.abort();
  }, [selectedYear, selectedMonth, selectedType]);

  useEffect(() => {
    const controller = new AbortController();
    refreshCharts(controller.signal).catch(() => undefined);
    return () => controller.abort();
  }, [selectedYear, selectedMonth, selectedType]);

  useEffect(() => {
    const controller = new AbortController();
    refreshAnnualProgress(controller.signal).catch(() => undefined);
    return () => controller.abort();
  }, [selectedYear]);

  useEffect(() => {
    const controller = new AbortController();
    refreshEvaluation(controller.signal).catch(() => undefined);
    return () => controller.abort();
  }, [selectedYear]);

  useEffect(() => {
    const controller = new AbortController();
    refreshWeeklyPlan(controller.signal).catch(() => undefined);
    return () => controller.abort();
  }, [selectedYear]);

  const refreshExtractedCount = useCallback(async () => {
    const res = await fetch("/api/researcher/extracted-publications", {
      credentials: "include",
      cache: "no-store",
    });
    if (!res.ok) return;
    const data = (await res.json()) as { items?: unknown[] };
    if (Array.isArray(data.items)) {
      setExtractedCount(data.items.length);
    }
  }, []);

  const silentRefreshDashboard = useCallback(async () => {
    await Promise.allSettled([
      refreshFilteredResearch(),
      refreshFilteredAcademic(),
      refreshCharts(),
      refreshAnnualProgress(),
      refreshEvaluation(),
      refreshWeeklyPlan(),
      refreshAvailableYears(),
      refreshAvailableMonths(),
      refreshSourceMetrics(),
      refreshExtractedCount(),
    ]);
    router.refresh();
  }, [
    selectedYear,
    selectedMonth,
    selectedType,
    availableYears,
    refreshSourceMetrics,
    refreshExtractedCount,
    router,
  ]);

  useEffect(() => {
    return onDashboardUpdate(() => {
      void silentRefreshDashboard();
    });
  }, [silentRefreshDashboard]);

  useSilentRefresh(silentRefreshDashboard, { intervalMs: 20_000 });

  // Filtered stats (تتغير حسب الفلتر)
  const filteredKpis = statsToKpis(filteredResearchStats);
  const filteredActivitiesKpis = activitiesToKpis(filteredAcademicStats);

  /** هاتف: أقسام بعرض كامل من الجهتين. حاسوب: كما هو */
  const flushBand =
    "w-full px-3 py-4 md:px-0 md:py-0 border-b border-slate-200/70 md:border-0";
  const flushBandEdge =
    "w-full px-0 py-0 md:px-0 md:py-0 border-b border-slate-200/70 md:border-0";
  const flushCard =
    "rounded-none border-0 shadow-none md:rounded-xl md:border md:border-slate-100 md:shadow-sm overflow-hidden";

  return (
    <div className="w-full max-w-full px-0 md:px-8 space-y-0 md:space-y-6 bg-slate-50/80 md:bg-transparent dashboard-print-container">
      {/* Welcome + metrics — شريط ترحيب بعرض كامل */}
      <section className="w-full py-4 md:py-0 border-b border-slate-200/70 md:border-0 bg-gradient-to-l from-blue-50 via-white to-slate-50 md:bg-none">
        <div className="flex flex-col gap-3 md:gap-4">
          {/* الهاتف: ترحيب + نقاط بنفس السطر؛ الاسم + العام الدراسي بسطر واحد بلا كبسولة */}
          <div className="min-w-0 px-3 md:hidden space-y-1">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-slate-900 leading-snug break-words min-w-0">
                مرحبًا بك
                {welcomeHonorific ? (
                  <>
                    {" "}
                    <span className="font-bold text-navy">
                      {welcomeHonorific}
                    </span>
                  </>
                ) : null}
              </p>
              <p className="shrink-0 inline-flex items-baseline gap-1.5 leading-none">
                <span className="text-xs font-medium text-slate-500">
                  نقاطك
                </span>
                <span className="text-base font-bold tabular-nums text-navy">
                  {pointsScore}
                </span>
              </p>
            </div>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 min-w-0">
              <h1 className="text-lg md:text-2xl font-bold text-navy leading-snug break-words min-w-0">
                {welcomeName}
              </h1>
              <span className="text-xs text-slate-500 leading-snug whitespace-nowrap ms-auto">
                {getAcademicYearLabel()}
              </span>
            </div>
            <div className="flex w-full min-w-0 items-center gap-1 overflow-hidden rounded-xl border border-slate-100 bg-gradient-to-l from-amber-50/80 via-blue-50/50 to-violet-50/80 px-1.5 py-1.5">
              <span className="shrink-0 text-[11px] font-medium leading-tight text-slate-700 whitespace-nowrap">
                ترتيبك في:
              </span>
              <div className="flex min-w-0 flex-1 items-center gap-0.5">
                <RankStatInline
                  label="ترتيبك في الجامعة"
                  shortLabel="الجامعة"
                  value={initialRanks.universityRank}
                  icon={<Trophy className="h-3 w-3" />}
                  tone="amber"
                />
                <span className="h-4 w-px shrink-0 bg-slate-200/80" aria-hidden />
                <RankStatInline
                  label="ترتيبك في الكلية"
                  shortLabel="الكلية"
                  value={initialRanks.collegeRank}
                  icon={<Award className="h-3 w-3" />}
                  tone="blue"
                />
                <span className="h-4 w-px shrink-0 bg-slate-200/80" aria-hidden />
                <RankStatInline
                  label="ترتيبك في القسم"
                  shortLabel="القسم"
                  value={initialRanks.departmentRank}
                  icon={<Medal className="h-3 w-3" />}
                  tone="purple"
                />
              </div>
            </div>
          </div>

          {/* حاسوب: كما كان */}
          <div className="hidden md:block min-w-0">
            <p className="text-lg font-semibold text-slate-900 leading-snug break-words">
              مرحبًا بك
              {welcomeHonorific ? (
                <>
                  {" "}
                  <span className="font-bold text-navy">{welcomeHonorific}</span>
                </>
              ) : null}
            </p>
            <h1 className="text-lg md:text-2xl font-bold text-navy mt-0.5 leading-snug break-words">
              {welcomeName}
            </h1>
            <p className="text-base text-muted-foreground mt-0.5 leading-snug">
              {`العام الدراسي ${getAcademicYearLabel()}`}
            </p>
          </div>
          <div className="w-full min-w-0">
            <SourceMetricsStrip metrics={sourceMetrics} />
            <DashboardAdsCarousel initialSlides={initialAds} />
          </div>
        </div>
      </section>

      {/* SECTION A: Lifetime Stats */}
      <section className={`${flushBand} bg-white overflow-hidden`}>
        <Card className={`${flushCard} gap-2 md:gap-6 bg-transparent md:bg-white border-r-0 border-t-0 p-0 md:p-6`}>
          <CardHeader className="pb-0 md:pb-3 px-0 pt-0 gap-1.5 md:gap-2">
            <div className="flex-1 min-w-0 space-y-1.5 md:space-y-2">
              {/* موبايل: عنوان القسم فقط — شريط الترتيب نُقل أسفل الاسم */}
              <div className="md:hidden space-y-1">
                <div className="flex items-center gap-2">
                  <span className="h-4 w-1 rounded-full bg-blue-500 shrink-0" aria-hidden />
                  <CardTitle className="text-sm font-semibold text-slate-900 min-w-0">
                    البحوث والنشاطات
                  </CardTitle>
                </div>
                <CardDescription className="text-xs text-slate-500 leading-snug">
                  بحوثك ونشاطاتك، كلها أو حسب السنة والشهر
                </CardDescription>
              </div>

              {/* حاسوب فقط: رأس رسمي مضغوط — العنوان + النقاط + الترتيب */}
              <div className="hidden md:block space-y-3">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <CardTitle className="mt-0.5 text-xl font-semibold text-slate-900">
                      البحوث والنشاطات
                    </CardTitle>
                    <CardDescription className="mt-1 max-w-2xl text-sm leading-snug text-slate-500">
                      بحوثك ونشاطاتك منذ بداية مسيرتك، أو لسنة وشهر تختارهما
                    </CardDescription>
                  </div>

                  <div className="shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-50/80">
                    <div className="flex items-stretch">
                      <div className="flex items-center gap-2.5 border-e border-slate-200 bg-white px-3.5 py-2.5">
                        <div className="min-w-0">
                          <p className="text-xs font-medium uppercase tracking-[0.06em] text-slate-500">
                            النقاط
                          </p>
                          <p className="mt-0.5 text-xl font-semibold tabular-nums leading-none text-navy">
                            {pointsScore}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-0 px-1.5 py-1.5">
                        {(
                          [
                            {
                              key: "university",
                              label: "الجامعة",
                              value: initialRanks.universityRank,
                              icon: <Trophy className="h-3.5 w-3.5" />,
                              tone: "text-amber-700 bg-amber-50",
                            },
                            {
                              key: "college",
                              label: "الكلية",
                              value: initialRanks.collegeRank,
                              icon: <Award className="h-3.5 w-3.5" />,
                              tone: "text-blue-700 bg-blue-50",
                            },
                            {
                              key: "department",
                              label: "القسم",
                              value: initialRanks.departmentRank,
                              icon: <Medal className="h-3.5 w-3.5" />,
                              tone: "text-violet-700 bg-violet-50",
                            },
                          ] as const
                        ).map((item, index) => (
                          <div
                            key={item.key}
                            className={`flex items-center gap-2 px-2.5 py-1 ${
                              index > 0 ? "border-s border-slate-200/80" : ""
                            }`}
                          >
                            <span
                              className={`inline-flex h-7 w-7 items-center justify-center rounded-lg ${item.tone}`}
                            >
                              {item.icon}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-slate-500 leading-none">
                                {item.label}
                              </p>
                              <p className="mt-0.5 text-sm font-semibold tabular-nums leading-none text-slate-800">
                                {item.value > 0 ? `#${item.value}` : "—"}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 md:space-y-4 px-0 pb-0 pt-0 gap-0">
            <KpiRow
              topIndexing={initialKpiData.topIndexing}
              topActivity={initialKpiData.topActivity}
              lastUpdate={initialKpiData.lastUpdate}
              extractedCount={extractedCount}
            />
            <div className="flex flex-col gap-2 md:flex-row md:items-center md:gap-3">
              <div className="min-w-0 flex-1">
                <FiltersBar
                  selectedYear={selectedYear}
                  selectedMonth={selectedMonth}
                  availableYears={availableYears}
                  availableMonths={availableMonths}
                  selectedType={selectedType}
                  onYearChange={handleYearChange}
                  onMonthChange={setSelectedMonth}
                  onTypeChange={setSelectedType}
                />
              </div>
              <div className="flex shrink-0 items-center gap-2 print:hidden">
                <Button onClick={handleExportReport} size="sm">
                  <Download className="h-4 w-4" />
                  تصدير تقرير السنة
                </Button>
                <Button onClick={handlePrint} variant="outline" size="sm">
                  <Printer className="h-4 w-4" />
                  طباعة
                </Button>
              </div>
            </div>

            {selectedType !== "activities" && (
              <div>
                <h3 className="text-sm md:text-base font-semibold text-slate-800 mb-2 md:mb-3">
                  ملخص البحوث
                </h3>
                <KpiStrip kpis={filteredKpis} />
              </div>
            )}

            {selectedType !== "research" && (
              <div>
                <h3 className="text-sm md:text-base font-semibold text-slate-800 mb-2 md:mb-3">
                  ملخص النشاطات الأكاديمية
                </h3>
                <AcademicActivitiesGrid activities={filteredActivitiesKpis} />
              </div>
            )}
          </CardContent>
        </Card>
      </section>

      {/* Charts — موبايل: امتداد حافة لحافة بدون حشو جانبي */}
      <section className={`${flushBandEdge} bg-slate-50/90 md:bg-transparent`}>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-0 md:gap-6">
          <ChartsPanel
            indexingData={chartsData.indexingData}
            yearlyData={chartsData.yearlyData}
            monthlyData={chartsData.monthlyData}
            activitiesDistributionData={chartsData.activitiesDistributionData}
            yearlyActivitiesData={chartsData.yearlyActivitiesData}
            selectedType={selectedType}
          />
        </div>
      </section>

      {initialIntelligenceSummary?.enabled ? (
        <section className={`${flushBand} bg-white`}>
          <ResearchIntelligenceSummaryCard summary={initialIntelligenceSummary} />
        </section>
      ) : null}

      {/* Annual Progress */}
      <section className={`${flushBand} bg-white`}>
        <AnnualProgressCard
          year={annualProgress.year}
          progress={annualProgress.progress}
          targets={annualProgress.targets}
          onTargetsUpdate={(nextTargets) => {
            const active = nextTargets.filter((t) => t.goal > 0);
            setAnnualProgress((prev) => ({
              ...prev,
              targets: nextTargets,
              progress:
                active.length > 0
                  ? Math.round(
                      (active.reduce(
                        (sum, t) => sum + Math.min(1, t.current / t.goal),
                        0
                      ) /
                        active.length) *
                        100
                    )
                  : 0,
            }));
          }}
        />
      </section>

      {/* Timeline & Insights */}
      <section className={`${flushBand} bg-white md:bg-transparent border-b-0`}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-6">
          <div className="min-w-0">
            <ActivityTimeline initialActivities={initialRecentActivities} />
          </div>
          <div className="min-w-0 space-y-3 md:space-y-4">
            <EvaluationCard score={evaluation.score} />
            <InsightsCard
              suggestions={evaluation.suggestions}
              weeklyTasks={weeklyPlan}
            />
          </div>
        </div>
      </section>

    </div>
  );
}
