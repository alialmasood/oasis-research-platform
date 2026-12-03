"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Loader2,
  RefreshCw,
  ExternalLink,
  AlertTriangle,
  Link as LinkIcon,
  ChevronDown,
  ChevronUp,
  Search,
} from "lucide-react";
import type {
  ClarivatePayload,
  IndependentSource,
  NullableMetric,
  OrcidPayload,
  ScopusPayload,
  SourceProfileView,
} from "@/lib/research/sourceProfiles/types";

type ApiResponse = {
  researcherId: string;
  sources: SourceProfileView[];
  links: {
    orcid: string | null;
    scopus: string | null;
    webOfScience: string | null;
  };
};

const cardShell =
  "rounded-xl border border-slate-200/70 bg-white shadow-sm";

function formatMetric(m: NullableMetric | null | undefined): string {
  if (!m || !m.available || m.value == null) return "—";
  return String(m.value);
}

function statusLabel(view: SourceProfileView): string {
  if (view.syncing || view.status === "SYNCING") return "جاري التحديث";
  if (view.status === "READY") return "متصل";
  if (view.status === "MISSING_LINK") return "رابط غير مضاف";
  if (view.status === "STALE") return "يحتاج تحديثاً";
  if (view.status === "UNAVAILABLE") return "غير متاح";
  if (view.status === "ERROR") return "خطأ";
  return view.status;
}

function MetricCard({
  label,
  metric,
}: {
  label: string;
  metric: NullableMetric;
}) {
  return (
    <div className={`${cardShell} px-3.5 py-3 h-full`}>
      <p className="text-xs font-medium text-slate-500" dir="ltr">
        {label}
      </p>
      <p className="mt-1.5 text-2xl font-semibold tabular-nums text-slate-900">
        {formatMetric(metric)}
      </p>
      {!metric.available ? (
        <p className="mt-1.5 text-[11px] text-amber-700/90 leading-snug">
          غير متاح
          {metric.reason ? ` — ${metric.reason}` : ""}
        </p>
      ) : null}
    </div>
  );
}

function SourceToolbar({
  view,
  refreshing,
  onRefresh,
}: {
  view: SourceProfileView;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
      <div className="space-y-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs text-slate-700">
            {statusLabel(view)}
          </span>
          {view.externalId ? (
            <span className="text-xs text-slate-500 font-mono" dir="ltr">
              {view.externalId}
            </span>
          ) : null}
        </div>
        <p className="text-xs text-slate-500">
          آخر تحديث ناجح:{" "}
          {view.fetchedAt && view.status === "READY"
            ? new Date(view.fetchedAt).toLocaleString("ar-IQ")
            : "—"}
        </p>
        {view.errorMessage ? (
          <p className="text-xs text-amber-800 flex items-start gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
            <span>{view.errorMessage}</span>
          </p>
        ) : null}
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {view.profileUrl || (view.payload && "profileUrl" in view.payload) ? (
          <Button asChild variant="outline" size="sm" className="gap-1.5">
            <a
              href={
                view.profileUrl ||
                (view.payload && "profileUrl" in view.payload
                  ? view.payload.profileUrl
                  : "#")
              }
              target="_blank"
              rel="noreferrer"
            >
              الملف الأصلي
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </Button>
        ) : null}
        <Button
          size="sm"
          onClick={onRefresh}
          disabled={refreshing || view.syncing}
          className="gap-1.5"
        >
          {refreshing || view.syncing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          تحديث
        </Button>
      </div>
    </div>
  );
}

function MissingLinkNotice({ sourceLabel }: { sourceLabel: string }) {
  return (
    <div className={`${cardShell} p-5 text-sm text-slate-600 space-y-3`}>
      <p>لم تتم إضافة رابط {sourceLabel} في الروابط البحثية.</p>
      <Button asChild variant="outline" size="sm" className="gap-1.5">
        <Link href="/researcher/links">
          <LinkIcon className="h-3.5 w-3.5" />
          إدارة الروابط
        </Link>
      </Button>
    </div>
  );
}

export function SourceProfilesClient() {
  const [data, setData] = useState<ApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState<IndependentSource | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [yearSort, setYearSort] = useState<"desc" | "asc">("desc");
  const [yearFilter, setYearFilter] = useState<string>("all");
  const [wosExtraOpen, setWosExtraOpen] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    const res = await fetch("/api/researcher/source-profiles", {
      credentials: "include",
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(body.error || "تعذر تحميل البيانات");
    }
    const json = (await res.json()) as ApiResponse;
    setData(json);
  }, []);

  useEffect(() => {
    setLoading(true);
    void load()
      .catch((e) =>
        setError(e instanceof Error ? e.message : "تعذر تحميل البيانات")
      )
      .finally(() => setLoading(false));
  }, [load]);

  const bySource = useMemo(() => {
    const map = new Map<IndependentSource, SourceProfileView>();
    for (const s of data?.sources ?? []) map.set(s.source, s);
    return map;
  }, [data]);

  const orcidView = bySource.get("ORCID");
  const scopusView = bySource.get("SCOPUS");
  const wosView = bySource.get("WEB_OF_SCIENCE");

  const orcidPayload =
    orcidView?.payload?.source === "ORCID"
      ? (orcidView.payload as OrcidPayload)
      : null;
  const scopusPayload =
    scopusView?.payload?.source === "SCOPUS"
      ? (scopusView.payload as ScopusPayload)
      : null;
  const wosPayload =
    wosView?.payload?.source === "WEB_OF_SCIENCE"
      ? (wosView.payload as ClarivatePayload)
      : null;

  const years = useMemo(() => {
    const set = new Set<number>();
    for (const w of orcidPayload?.works ?? []) {
      if (w.year != null) set.add(w.year);
    }
    return Array.from(set).sort((a, b) => b - a);
  }, [orcidPayload]);

  const filteredWorks = useMemo(() => {
    let works = [...(orcidPayload?.works ?? [])];
    const query = q.trim().toLowerCase();
    if (query) {
      works = works.filter((w) => {
        const hay = [
          w.title,
          w.journal,
          w.doi,
          w.type,
          w.contributors.join(" "),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return hay.includes(query);
      });
    }
    if (yearFilter !== "all") {
      const y = Number(yearFilter);
      works = works.filter((w) => w.year === y);
    }
    works.sort((a, b) => {
      const ay = a.year ?? -Infinity;
      const by = b.year ?? -Infinity;
      return yearSort === "desc" ? by - ay : ay - by;
    });
    return works;
  }, [orcidPayload, q, yearFilter, yearSort]);

  const onRefresh = async (source: IndependentSource) => {
    setRefreshing(source);
    setNotice(null);
    try {
      const res = await fetch("/api/researcher/source-profiles/sync", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        source?: SourceProfileView;
      };
      if (res.status === 429 || res.status === 409) {
        setNotice(json.error || "تعذر التحديث الآن");
        if (json.source) {
          setData((prev) =>
            prev
              ? {
                  ...prev,
                  sources: prev.sources.map((s) =>
                    s.source === source ? json.source! : s
                  ),
                }
              : prev
          );
        }
        return;
      }
      if (!res.ok) throw new Error(json.error || "فشل التحديث");
      await load();
      setNotice("تم تحديث المصدر بنجاح.");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "فشل التحديث");
    } finally {
      setRefreshing(null);
    }
  };

  const exportExcel = () => {
    const rows = filteredWorks.map((w) => ({
      Title: w.title,
      Year: w.year,
      PublicationDate: w.publicationDate,
      Journal: w.journal,
      Type: w.type,
      DOI: w.doi,
      EID: w.eid,
      ISSN: w.issn,
      Contributors: w.contributors.join("; "),
      URL: w.url,
    }));
    const sheet = XLSX.utils.json_to_sheet(rows);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "ORCID");
    XLSX.writeFile(
      book,
      `orcid-publications-${new Date().toISOString().slice(0, 10)}.xlsx`
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[40vh] text-slate-500 gap-2">
        <Loader2 className="h-5 w-5 animate-spin" />
        جاري التحميل…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className={`${cardShell} p-6 text-sm text-rose-700`}>
        {error || "تعذر تحميل الصفحة"}
      </div>
    );
  }

  return (
    <div className="space-y-5" dir="rtl">
      <div className="space-y-1">
        <h1 className="text-xl sm:text-2xl font-semibold text-slate-900">
          البيانات البحثية
        </h1>
        <p className="text-sm text-slate-500">
          ثلاثة مصادر مستقلة: ORCID وScopus وWeb of Science — دون دمج أو مؤشرات
          موحّدة.
        </p>
      </div>

      {notice ? (
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
          {notice}
        </div>
      ) : null}

      <Tabs defaultValue="orcid" className="w-full">
        <TabsList className="w-full justify-start overflow-x-auto h-auto flex-wrap gap-1 bg-slate-100/80 p-1">
          <TabsTrigger value="orcid">ORCID</TabsTrigger>
          <TabsTrigger value="scopus">Scopus</TabsTrigger>
          <TabsTrigger value="wos">Web of Science</TabsTrigger>
        </TabsList>

        <TabsContent value="orcid" className="mt-4 space-y-4">
          {orcidView ? (
            <>
              <SourceToolbar
                view={orcidView}
                refreshing={refreshing === "ORCID"}
                onRefresh={() => void onRefresh("ORCID")}
              />
              {orcidView.status === "MISSING_LINK" ? (
                <MissingLinkNotice sourceLabel="ORCID" />
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className={`${cardShell} px-3.5 py-3`}>
                      <p className="text-xs text-slate-500">إجمالي المنشورات</p>
                      <p className="mt-1.5 text-2xl font-semibold tabular-nums">
                        {orcidPayload ? orcidPayload.totalWorks : "—"}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                    <div className="relative flex-1">
                      <Search className="absolute right-2.5 top-2.5 h-4 w-4 text-slate-400" />
                      <Input
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        placeholder="بحث في العنوان أو DOI أو المؤلفين…"
                        className="pr-9"
                      />
                    </div>
                    <select
                      className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm"
                      value={yearFilter}
                      onChange={(e) => setYearFilter(e.target.value)}
                    >
                      <option value="all">كل السنوات</option>
                      {years.map((y) => (
                        <option key={y} value={String(y)}>
                          {y}
                        </option>
                      ))}
                    </select>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setYearSort((s) => (s === "desc" ? "asc" : "desc"))
                      }
                    >
                      سنة النشر ({yearSort === "desc" ? "الأحدث" : "الأقدم"})
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={exportExcel}
                      disabled={!filteredWorks.length}
                    >
                      تصدير Excel
                    </Button>
                  </div>

                  <div className="space-y-3">
                    {filteredWorks.map((w, idx) => (
                      <article
                        key={`${w.putCode ?? w.doi ?? w.title}-${idx}`}
                        className={`${cardShell} p-4 space-y-2`}
                      >
                        <h3 className="font-medium text-slate-900 leading-snug">
                          {w.url ? (
                            <a
                              href={w.url}
                              target="_blank"
                              rel="noreferrer"
                              className="hover:underline"
                            >
                              {w.title}
                            </a>
                          ) : (
                            w.title
                          )}
                        </h3>
                        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500">
                          {w.year != null ? <span>{w.year}</span> : null}
                          {w.journal ? <span>{w.journal}</span> : null}
                          {w.type ? <span dir="ltr">{w.type}</span> : null}
                          {w.doi ? (
                            <span dir="ltr">DOI: {w.doi}</span>
                          ) : null}
                          {w.eid ? <span dir="ltr">EID: {w.eid}</span> : null}
                          {w.issn ? (
                            <span dir="ltr">ISSN: {w.issn}</span>
                          ) : null}
                        </div>
                        {w.contributors.length ? (
                          <p className="text-xs text-slate-600">
                            {w.contributors.join(" · ")}
                          </p>
                        ) : null}
                      </article>
                    ))}
                    {!filteredWorks.length ? (
                      <p className="text-sm text-slate-500 py-6 text-center">
                        لا توجد منشورات للعرض
                        {orcidView.status !== "READY"
                          ? " — حدّث المصدر أو تحقق من الرابط."
                          : "."}
                      </p>
                    ) : null}
                  </div>
                </>
              )}
            </>
          ) : null}
        </TabsContent>

        <TabsContent value="scopus" className="mt-4 space-y-4">
          {scopusView ? (
            <>
              <SourceToolbar
                view={scopusView}
                refreshing={refreshing === "SCOPUS"}
                onRefresh={() => void onRefresh("SCOPUS")}
              />
              {scopusView.status === "MISSING_LINK" ? (
                <MissingLinkNotice sourceLabel="Scopus" />
              ) : scopusPayload ? (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <MetricCard
                    label="Citations Count"
                    metric={scopusPayload.citationsCount}
                  />
                  <MetricCard
                    label="Citing Documents Count"
                    metric={scopusPayload.citingDocumentsCount}
                  />
                  <MetricCard
                    label="Documents Count"
                    metric={scopusPayload.documentsCount}
                  />
                  <MetricCard label="H-Index" metric={scopusPayload.hIndex} />
                </div>
              ) : (
                <div className={`${cardShell} p-5 text-sm text-slate-600`}>
                  لا توجد مؤشرات Scopus مخزّنة. اضغط تحديث بعد التأكد من الرابط
                  والصلاحيات.
                </div>
              )}
            </>
          ) : null}
        </TabsContent>

        <TabsContent value="wos" className="mt-4 space-y-4">
          {wosView ? (
            <>
              <SourceToolbar
                view={wosView}
                refreshing={refreshing === "WEB_OF_SCIENCE"}
                onRefresh={() => void onRefresh("WEB_OF_SCIENCE")}
              />
              {wosView.status === "MISSING_LINK" ? (
                <MissingLinkNotice sourceLabel="Web of Science" />
              ) : wosPayload ? (
                <>
                  <div>
                    <h2 className="text-sm font-semibold text-slate-800 mb-2">
                      Core Collection Metrics
                    </h2>
                    <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
                      <MetricCard label="H-Index" metric={wosPayload.core.hIndex} />
                      <MetricCard
                        label="Publications"
                        metric={wosPayload.core.publications}
                      />
                      <MetricCard
                        label="Sum of Times Cited"
                        metric={wosPayload.core.sumTimesCited}
                      />
                      <MetricCard
                        label="Citing Articles"
                        metric={wosPayload.core.citingArticles}
                      />
                      <MetricCard
                        label="Times Cited (no self)"
                        metric={wosPayload.core.sumTimesCitedWithoutSelf}
                      />
                      <MetricCard
                        label="Citing Articles (no self)"
                        metric={wosPayload.core.citingArticlesWithoutSelf}
                      />
                    </div>
                  </div>

                  <div>
                    <button
                      type="button"
                      className="flex items-center gap-1.5 text-sm font-semibold text-slate-800 mb-2"
                      onClick={() => setWosExtraOpen((v) => !v)}
                    >
                      مؤشرات إضافية
                      {wosExtraOpen ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>
                    {wosExtraOpen ? (
                      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
                        <MetricCard
                          label="Cited by Patents"
                          metric={wosPayload.core.sumTimesCitedByPatents}
                        />
                        <MetricCard
                          label="Citing Patents"
                          metric={wosPayload.core.citingPatents}
                        />
                        <MetricCard
                          label="Cited by Policy"
                          metric={wosPayload.core.sumTimesCitedByPolicy}
                        />
                        <MetricCard
                          label="Citing Policy Documents"
                          metric={wosPayload.core.citingPolicyDocuments}
                        />
                      </div>
                    ) : null}
                  </div>

                  <div>
                    <h2 className="text-sm font-semibold text-slate-800 mb-2">
                      Profile Summary
                    </h2>
                    <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
                      <MetricCard
                        label="Total Documents"
                        metric={wosPayload.profileSummary.totalDocuments}
                      />
                      <MetricCard
                        label="Publications in WoS"
                        metric={
                          wosPayload.profileSummary.publicationsIndexedInWos
                        }
                      />
                      <MetricCard
                        label="Core Collection Publications"
                        metric={
                          wosPayload.profileSummary.coreCollectionPublications
                        }
                      />
                      <MetricCard
                        label="Preprints"
                        metric={wosPayload.profileSummary.preprints}
                      />
                      <MetricCard
                        label="Dissertations / Theses"
                        metric={wosPayload.profileSummary.dissertationsOrTheses}
                      />
                      <MetricCard
                        label="Non-indexed Publications"
                        metric={wosPayload.profileSummary.nonIndexedPublications}
                      />
                      <MetricCard
                        label="Verified Peer Reviews"
                        metric={wosPayload.profileSummary.verifiedPeerReviews}
                      />
                      <MetricCard
                        label="Verified Editor Records"
                        metric={wosPayload.profileSummary.verifiedEditorRecords}
                      />
                      <MetricCard
                        label="Awarded Grants"
                        metric={wosPayload.profileSummary.awardedGrants}
                      />
                    </div>
                  </div>

                  {wosPayload.apiNotes.length ? (
                    <ul className="text-xs text-slate-500 list-disc pr-5 space-y-1">
                      {wosPayload.apiNotes.map((n) => (
                        <li key={n}>{n}</li>
                      ))}
                    </ul>
                  ) : null}
                </>
              ) : (
                <div className={`${cardShell} p-5 text-sm text-slate-600`}>
                  لا توجد بيانات Web of Science مخزّنة. تحقق من الرابط ومفتاح
                  Clarivate ثم اضغط تحديث.
                </div>
              )}
            </>
          ) : null}
        </TabsContent>
      </Tabs>
    </div>
  );
}
