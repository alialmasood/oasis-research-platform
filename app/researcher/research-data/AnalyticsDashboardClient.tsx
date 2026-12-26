"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSilentRefresh } from "@/lib/useSilentRefresh";
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  CalendarRange,
  Database,
  LayoutDashboard,
  Loader2,
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { OverviewCards } from "./_components/overview-cards";
import { SourcesPanel } from "./_components/sources-panel";
import {
  AnnualAnalytics,
  buildCitationDistribution,
  type TopCitedWork,
  type VenueStat,
} from "./_components/annual-analytics";
import { PublicationsTable } from "./_components/publications-table";
import { NearDuplicatesPanel } from "./_components/near-duplicates";
import { SyncPanel } from "./_components/sync-panel";
import {
  cardShell,
  normalizeVenueKey,
  preferVenueDisplay,
  type AnalyticsPayload,
  type AnalyticsResponse,
  type WorkDecisionKind,
  type WorkItem,
  type WorksResponse,
} from "./_components/analytics-shared";
import { cn } from "@/lib/utils";

const API_BASE = "/api/researcher/research-analytics";
const WORKS_PAGE_SIZE = 100;
const MAX_WORK_PAGES = 50;
const POLL_INTERVAL_MS = 5000;
const POLL_MAX_MS = 5 * 60 * 1000;
const REFERENCE_SOURCE = "OPENALEX";

async function readError(res: Response, fallback: string): Promise<string> {
  const body = await res.json().catch(() => ({}));
  return body?.message || body?.error || body?.reason || fallback;
}

function openAlexCitations(w: WorkItem): number | null {
  const s = w.sources.find((x) => x.source === REFERENCE_SOURCE);
  return s && typeof s.citations === "number" ? s.citations : null;
}

export function AnalyticsDashboardClient() {
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [works, setWorks] = useState<WorkItem[]>([]);
  const [worksLoading, setWorksLoading] = useState(true);
  const [worksError, setWorksError] = useState<string | null>(null);

  const [tab, setTab] = useState("overview");
  const [yearFilter, setYearFilter] = useState("ALL");

  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [decisionError, setDecisionError] = useState<string | null>(null);

  const pollStartedAt = useRef<number | null>(null);
  const prevSyncStatus = useRef<string | null>(null);

  const loadAnalytics = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch(API_BASE, { credentials: "include", cache: "no-store" });
      if (!res.ok) throw new Error(await readError(res, "تعذر جلب التحليلات"));
      const json = (await res.json()) as AnalyticsResponse;
      setAnalytics(json.analytics);
      setError(null);
    } catch (e) {
      if (!silent) setError(e instanceof Error ? e.message : "تعذر جلب التحليلات");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const loadWorks = useCallback(async (silent = false) => {
    if (!silent) {
      setWorksLoading(true);
      setWorksError(null);
    }
    try {
      const all: WorkItem[] = [];
      let total = Infinity;
      for (let page = 1; page <= MAX_WORK_PAGES && all.length < total; page++) {
        const qs = new URLSearchParams({ page: String(page), pageSize: String(WORKS_PAGE_SIZE) });
        const res = await fetch(`${API_BASE}/works?${qs}`, {
          credentials: "include",
          cache: "no-store",
        });
        if (!res.ok) throw new Error(await readError(res, "تعذر جلب المنشورات"));
        const json = (await res.json()) as WorksResponse;
        total = json.total;
        all.push(...json.items);
        if (!json.items.length) break;
      }
      setWorks(all);
      setWorksError(null);
    } catch (e) {
      if (!silent) {
        setWorksError(e instanceof Error ? e.message : "تعذر جلب المنشورات");
      }
    } finally {
      if (!silent) setWorksLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAnalytics();
    void loadWorks();
  }, [loadAnalytics, loadWorks]);

  useSilentRefresh(async () => {
    await Promise.allSettled([loadAnalytics(true), loadWorks(true)]);
  }, { intervalMs: 20_000 });

  const syncStatus = analytics?.profile.syncStatus ?? "IDLE";
  const syncActive = Boolean(
    analytics?.profile.syncActive ??
      (syncStatus === "PENDING" || syncStatus === "RUNNING")
  );

  useEffect(() => {
    if (prevSyncStatus.current && prevSyncStatus.current !== syncStatus) {
      const wasActive =
        prevSyncStatus.current === "PENDING" || prevSyncStatus.current === "RUNNING";
      if (wasActive && !syncActive) {
        void loadAnalytics(true);
        void loadWorks();
      }
    }
    prevSyncStatus.current = syncStatus;
  }, [syncStatus, syncActive, loadWorks, loadAnalytics]);

  useEffect(() => {
    // Poll only while a real active job exists — never on stuck PENDING without a job.
    if (!syncActive) {
      pollStartedAt.current = null;
      return;
    }
    if (pollStartedAt.current == null) pollStartedAt.current = Date.now();
    const id = window.setInterval(() => {
      if (Date.now() - (pollStartedAt.current ?? Date.now()) > POLL_MAX_MS) {
        window.clearInterval(id);
        return;
      }
      void loadAnalytics(true);
    }, POLL_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [syncActive, loadAnalytics]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    setNotice(null);
    try {
      const res = await fetch(`${API_BASE}/sync`, { method: "POST", credentials: "include" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        const reason = body?.reason || body?.message || body?.error || "تعذر بدء التحديث";
        const text =
          res.status === 429 || reason === "manual_cooldown"
            ? body?.message ||
              "تم طلب تحديث يدوياً مؤخراً لنفس الهوية. انتظر التهدئة أو غيّر ORCID/Scopus."
            : res.status === 409
              ? body?.message ||
                (reason === "duplicate_active_job"
                  ? "توجد مزامنة نشطة بالفعل."
                  : "التحديث غير مفعّل حالياً أو هناك مزامنة جارية.")
              : String(reason);
        setNotice({ kind: "error", text });
        return;
      }
      setNotice({
        kind: "success",
        text:
          body?.trigger === "IDENTITY_CHANGED"
            ? "تم اكتشاف تغيير هوية وجدولة مزامنة للهوية الجديدة."
            : "تمت جدولة التحديث. ستُحدَّث المؤشرات والمنشورات تلقائياً عند اكتمال المهمة.",
      });
      await loadAnalytics(true);
    } catch (e) {
      setNotice({ kind: "error", text: e instanceof Error ? e.message : "تعذر بدء التحديث" });
    } finally {
      setRefreshing(false);
    }
  }, [loadAnalytics]);

  const onDecision = useCallback(
    async (workId: string, decision: WorkDecisionKind) => {
      setDecisionError(null);
      try {
        const res = await fetch(`${API_BASE}/works/${encodeURIComponent(workId)}/decision`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ decision }),
        });
        if (!res.ok) throw new Error(await readError(res, "تعذر حفظ القرار"));
        setWorks((prev) =>
          prev.map((w) => {
            if (w.id !== workId) return w;
            if (decision === "REVOKE") {
              return { ...w, reviewStatus: "NEEDS_REVIEW", decision: null };
            }
            return {
              ...w,
              reviewStatus: decision === "CONFIRMED" ? "CONFIRMED_BY_USER" : "REJECTED_BY_USER",
              decision: { decision, decidedAt: new Date().toISOString() },
            };
          })
        );
        void loadAnalytics(true);
      } catch (e) {
        setDecisionError(e instanceof Error ? e.message : "تعذر حفظ القرار");
      }
    },
    [loadAnalytics]
  );

  const derived = useMemo(() => {
    const withCites = works
      .map((w) => ({ w, c: openAlexCitations(w) }))
      .filter((x): x is { w: WorkItem; c: number } => x.c != null);

    const topCited: TopCitedWork[] = [...withCites]
      .sort((a, b) => b.c - a.c)
      .slice(0, 10)
      .map(({ w, c }) => ({
        id: w.id,
        title: w.title,
        year: w.year,
        citations: c,
        url: w.sources.find((s) => s.url)?.url ?? null,
      }));

    const venueMap = new Map<
      string,
      { display: string; count: number; citations: number | null }
    >();
    for (const w of works) {
      const raw = w.venue?.trim();
      if (!raw) continue;
      const key = normalizeVenueKey(raw);
      if (!key) continue;
      const entry = venueMap.get(key) ?? { display: raw, count: 0, citations: null };
      entry.display = preferVenueDisplay(entry.display, raw);
      entry.count += 1;
      const c = openAlexCitations(w);
      if (c != null) entry.citations = (entry.citations ?? 0) + c;
      venueMap.set(key, entry);
    }
    const venues: VenueStat[] = [...venueMap.values()]
      .map((s) => ({ venue: s.display, count: s.count, citations: s.citations }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    const distribution = buildCitationDistribution(works.map(openAlexCitations));
    return { topCited, venues, distribution };
  }, [works]);

  const header = (
    <div className="flex items-center gap-3">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-700">
        <BarChart3 className="h-5 w-5" />
      </div>
      <div className="min-w-0">
        <h1 className="text-lg md:text-2xl font-bold text-navy">
          تحليلات البحث العلمية
        </h1>
      </div>
    </div>
  );

  if (loading) {
    return (
      <div dir="rtl" className="min-w-0 space-y-4">
        {header}
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" />
          جارٍ تحميل التحليلات…
        </div>
      </div>
    );
  }

  if (error || !analytics) {
    return (
      <div dir="rtl" className="min-w-0 space-y-4">
        {header}
        <div className={`${cardShell} flex flex-col items-center gap-3 p-8 text-center`}>
          <AlertTriangle className="h-6 w-6 text-red-500" />
          <p className="text-sm text-slate-700">{error ?? "تعذر جلب التحليلات"}</p>
          <Button
            className="bg-blue-600 text-white hover:bg-blue-700"
            onClick={() => void loadAnalytics()}
          >
            إعادة المحاولة
          </Button>
        </div>
      </div>
    );
  }

  const { publicationCounts, oasisPreview, oasisApproved, annual, profile, sources, sourceStates } =
    analytics;
  const knownTotal = annual.buckets.reduce((n, b) => n + b.knownCitationWorks, 0);
  const avgCitations =
    oasisPreview.citations != null && knownTotal > 0 ? oasisPreview.citations / knownTotal : null;

  const tabTriggerClass = cn(
    "min-h-11 flex-1 flex-col gap-0.5 rounded-lg px-1.5 py-2 text-xs font-medium touch-manipulation",
    "sm:min-h-0 sm:flex-none sm:flex-row sm:gap-1.5 sm:px-3 sm:text-sm",
    "data-[state=active]:bg-white data-[state=active]:text-blue-700 data-[state=active]:shadow-sm"
  );

  return (
    <div
      dir="rtl"
      className="min-w-0 max-w-full space-y-3 overflow-x-hidden pb-[max(1.5rem,env(safe-area-inset-bottom))]"
    >
      {header}

      <SyncPanel
        syncStatus={syncStatus}
        lastSuccessAt={profile.lastSuccessAt}
        sourceStates={sourceStates}
        refreshing={refreshing}
        onRefresh={() => void onRefresh()}
        notice={notice}
        syncActive={syncActive}
        displayIsStale={Boolean(profile.displayIsStale)}
        waitReason={profile.waitReason ?? null}
      />

      {decisionError ? (
        <p
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
          role="alert"
        >
          {decisionError}
        </p>
      ) : null}

      <Tabs value={tab} onValueChange={setTab} dir="rtl" className="gap-3">
        <div className="sticky top-0 z-20 -mx-1 bg-[#F5F7FB]/95 px-1 py-1 backdrop-blur-md supports-[backdrop-filter]:bg-[#F5F7FB]/80 sm:static sm:mx-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
          <TabsList className="grid h-auto w-full grid-cols-4 gap-1 rounded-xl border border-slate-200/80 bg-slate-100/80 p-1 sm:inline-flex sm:w-auto sm:justify-start">
            <TabsTrigger value="overview" className={tabTriggerClass}>
              <LayoutDashboard className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              <span className="sm:hidden">نظرة</span>
              <span className="hidden sm:inline">نظرة عامة</span>
            </TabsTrigger>
            <TabsTrigger value="sources" className={tabTriggerClass}>
              <Database className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              <span className="sm:hidden">مصادر</span>
              <span className="hidden sm:inline">المصادر البحثية</span>
            </TabsTrigger>
            <TabsTrigger value="annual" className={tabTriggerClass}>
              <CalendarRange className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              <span className="sm:hidden">سنوي</span>
              <span className="hidden sm:inline">التحليل السنوي</span>
            </TabsTrigger>
            <TabsTrigger value="publications" className={tabTriggerClass}>
              <BookOpen className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              <span className="sm:hidden">منشورات</span>
              <span className="hidden sm:inline">المنشورات العلمية</span>
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="overview" className="outline-none">
          <OverviewCards
            discovered={publicationCounts.discovered}
            accepted={publicationCounts.accepted}
            needsReview={publicationCounts.needsReview}
            rejected={publicationCounts.rejected}
            citations={oasisPreview.citations}
            hIndex={oasisPreview.hIndex}
            i10Index={oasisPreview.i10Index}
            avgCitations={avgCitations}
            firstYear={annual.firstPublicationYear}
            latestYear={annual.latestPublicationYear}
            citationCoveragePercent={profile.completeness.citationCoveragePercent}
            annual={annual}
            approved={{
              publications: oasisApproved.publicationsCount.value,
              citations: oasisApproved.citationsCount.value,
              hIndex: oasisApproved.hIndex.value,
              i10Index: oasisApproved.i10Index.value,
            }}
          />
        </TabsContent>

        <TabsContent value="sources" className="outline-none">
          <SourcesPanel sources={sources} sourceStates={sourceStates} />
        </TabsContent>

        <TabsContent value="annual" className="outline-none">
          <AnnualAnalytics
            annual={annual}
            topCited={derived.topCited}
            venues={derived.venues}
            typeBreakdown={publicationCounts.byUnifiedType}
            citationDistribution={derived.distribution}
            onSelectYear={(year) => {
              setYearFilter(String(year));
              setTab("publications");
            }}
          />
        </TabsContent>

        <TabsContent value="publications" className="space-y-3 outline-none">
          {worksError ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              <span>{worksError}</span>
              <Button size="sm" variant="outline" onClick={() => void loadWorks()}>
                إعادة المحاولة
              </Button>
            </div>
          ) : null}
          <NearDuplicatesPanel works={works} />
          <PublicationsTable
            works={works}
            loading={worksLoading}
            yearFilter={yearFilter}
            onYearFilterChange={setYearFilter}
            onDecision={onDecision}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
