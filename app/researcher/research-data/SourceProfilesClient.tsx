"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSilentRefresh } from "@/lib/useSilentRefresh";
import { ScholarResearcherVerify } from "./_components/ScholarResearcherVerify";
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
  Search,
  BookOpen,
  CalendarDays,
  FileText,
  Hash,
  ArrowDownUp,
  Download,
  Quote,
  TrendingUp,
  BarChart3,
  Layers,
  Award,
  Newspaper,
  Eye,
  Sparkles,
  GraduationCap,
  LayoutDashboard,
  Network,
} from "lucide-react";
import type {
  GoogleScholarPayload,
  GoogleScholarPublication,
  IndependentSource,
  OrcidPayload,
  OrcidWorkRecord,
  ScopusDocumentRecord,
  ScopusPayload,
  SourceProfileView,
} from "@/lib/research/sourceProfiles/types";
import { groupPublications } from "@/lib/research/publicationDedupe";
import { cn } from "@/lib/utils";

type UnifiedSourceLabel =
  | "ORCID"
  | "SCOPUS"
  | "GOOGLE_SCHOLAR";

type UnifiedPublication = {
  key: string;
  title: string;
  year: number | null;
  authors: string | null;
  venue: string | null;
  citedBy: number | null;
  url: string | null;
  type: string | null;
  doi: string | null;
  sources: UnifiedSourceLabel[];
};

const SOURCE_BADGE: Record<
  UnifiedSourceLabel,
  { label: string; className: string }
> = {
  ORCID: {
    label: "ORCID",
    className: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
  SCOPUS: {
    label: "Scopus",
    className: "border-orange-200 bg-orange-50 text-orange-900",
  },
  GOOGLE_SCHOLAR: {
    label: "Scholar",
    className: "border-sky-200 bg-sky-50 text-sky-900",
  },
};

function metricValue(
  m: { available?: boolean; value?: number | null } | null | undefined
): number | null {
  if (!m || !m.available || m.value == null || !Number.isFinite(m.value)) {
    return null;
  }
  return m.value;
}

type ApiResponse = {
  researcherId: string;
  sources: SourceProfileView[];
  links: {
    orcid: string | null;
    scopus: string | null;
    researchGate: string | null;
    googleScholar: string | null;
  };
};

const cardShell =
  "rounded-xl border border-slate-200/70 bg-white shadow-sm";

const mobileSelectClass =
  "h-11 w-full sm:h-10 sm:w-auto rounded-md border border-slate-200 bg-white px-3 text-sm touch-manipulation";

const mobileFilterRowClass =
  "flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center";

const yearChipScrollClass =
  "flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 [scrollbar-width:thin]";

const mobileBtnClass =
  "h-11 w-full sm:h-9 sm:w-auto touch-manipulation";

function statusLabel(view: SourceProfileView): string {
  if (view.syncing || view.status === "SYNCING") return "جاري التحديث";
  if (view.status === "READY") return "متصل";
  if (view.status === "MISSING_LINK") return "رابط غير مضاف";
  if (view.status === "STALE") return "يحتاج تحديثاً";
  if (view.status === "UNAVAILABLE") return "غير متاح";
  if (view.status === "ERROR") return "خطأ";
  return view.status;
}

function SourceToolbar({
  view,
  refreshing,
  onRefresh,
  hideRefresh = false,
}: {
  view: SourceProfileView;
  refreshing: boolean;
  onRefresh: () => void;
  hideRefresh?: boolean;
}) {
  const lastOk =
    view.fetchedAt && view.payload
      ? new Date(view.fetchedAt)
      : null;
  const lastOkMobile = lastOk
    ? lastOk.toLocaleDateString("ar-IQ")
    : "—";
  const lastOkDesktop = lastOk
    ? lastOk.toLocaleString("ar-IQ")
    : "—";
  const profileHref =
    view.profileUrl ||
    (view.payload && "profileUrl" in view.payload
      ? view.payload.profileUrl
      : null);

  return (
    <div className="flex flex-col gap-2.5 sm:gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
      <div className="space-y-1.5 min-w-0 flex-1">
        {/* هاتف: حالة + آخر تحديث + المعرف في سطر واحد */}
        <div className="flex sm:hidden items-center gap-1.5 min-w-0 text-xs">
          <span className="inline-flex shrink-0 items-center rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700">
            {statusLabel(view)}
          </span>
          <span className="text-slate-300 shrink-0" aria-hidden>
            ·
          </span>
          <span className="text-slate-500 shrink-0 whitespace-nowrap">
            {lastOkMobile}
          </span>
          {view.externalId ? (
            <>
              <span className="text-slate-300 shrink-0" aria-hidden>
                ·
              </span>
              <span
                className="min-w-0 truncate font-mono text-xs text-slate-500"
                dir="ltr"
                title={view.externalId}
              >
                {view.externalId}
              </span>
            </>
          ) : null}
        </div>

        {/* حاسوب: التخطيط السابق */}
        <div className="hidden sm:block space-y-1 min-w-0">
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
            آخر تحديث ناجح: {lastOkDesktop}
          </p>
        </div>

        {view.errorMessage ? (
          <p className="text-xs text-amber-800 flex items-start gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
            <span>{view.errorMessage}</span>
          </p>
        ) : null}
      </div>

      {/* هاتف: تحديث + الملف الأصلي في سطر واحد | حاسوب: كما كان */}
      <div
        className={cn(
          "gap-2 sm:flex sm:flex-row sm:items-center sm:shrink-0 sm:w-auto w-full",
          hideRefresh ? "flex" : "grid grid-cols-2"
        )}
      >
        {profileHref ? (
          <Button
            asChild
            variant="outline"
            size="sm"
            className={cn(
              "gap-1.5 h-10 touch-manipulation sm:h-9",
              "w-full sm:w-auto"
            )}
          >
            <a href={profileHref} target="_blank" rel="noreferrer">
              الملف الأصلي
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </Button>
        ) : (
          <span className="sm:hidden" />
        )}
        {hideRefresh ? null : (
        <Button
          size="sm"
          onClick={onRefresh}
          disabled={refreshing || view.syncing}
          className={cn(
            "gap-1.5 h-10 touch-manipulation sm:h-9",
            "w-full sm:w-auto",
            !profileHref && "col-span-2 sm:col-span-1"
          )}
        >
          {refreshing || view.syncing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          تحديث
        </Button>
        )}
      </div>
    </div>
  );
}

function MissingLinkNotice({
  sourceLabel,
  invalid,
}: {
  sourceLabel: string;
  invalid?: boolean;
}) {
  return (
    <div className={`${cardShell} p-5 text-sm text-slate-600 space-y-3`}>
      <p>
        {invalid
          ? `رابط ${sourceLabel} محفوظ لكنه غير صالح، صحّحه من صفحة الروابط.`
          : `لم تتم إضافة رابط ${sourceLabel} في الروابط البحثية.`}
      </p>
      <Button asChild variant="outline" size="sm" className="gap-1.5">
        <Link href="/researcher/links">
          <LinkIcon className="h-3.5 w-3.5" />
          إدارة الروابط
        </Link>
      </Button>
    </div>
  );
}

const STAT_TONES = {
  slate: {
    card: "border-slate-200/70 bg-white",
    icon: "bg-slate-50 text-slate-500",
    value: "text-slate-900",
  },
  emerald: {
    card: "border-emerald-200/80 bg-gradient-to-br from-emerald-50/90 via-white to-white",
    icon: "bg-emerald-100/80 text-emerald-700",
    value: "text-emerald-950",
  },
  teal: {
    card: "border-teal-200/80 bg-gradient-to-br from-teal-50/80 via-white to-white",
    icon: "bg-teal-100/80 text-teal-700",
    value: "text-teal-950",
  },
  lime: {
    card: "border-lime-200/80 bg-gradient-to-br from-lime-50/90 via-white to-white",
    icon: "bg-lime-100/80 text-lime-700",
    value: "text-lime-950",
  },
  cyan: {
    card: "border-cyan-200/80 bg-gradient-to-br from-cyan-50/70 via-white to-white",
    icon: "bg-cyan-100/80 text-cyan-700",
    value: "text-cyan-950",
  },
  orange: {
    card: "border-orange-200/80 bg-gradient-to-br from-orange-50/90 via-white to-white",
    icon: "bg-orange-100/80 text-orange-700",
    value: "text-orange-950",
  },
  amber: {
    card: "border-amber-200/80 bg-gradient-to-br from-amber-50/90 via-white to-white",
    icon: "bg-amber-100/80 text-amber-800",
    value: "text-amber-950",
  },
} as const;

function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "slate",
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon: typeof BookOpen;
  tone?: keyof typeof STAT_TONES;
}) {
  const t = STAT_TONES[tone];
  return (
    <div
      className={cn(
        "rounded-xl border shadow-sm px-3 py-2.5 sm:px-3.5 sm:py-3 h-full min-w-0",
        t.card
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-slate-500 leading-snug break-words min-w-0">
          {label}
        </p>
        <span className={cn("rounded-lg p-1.5 shrink-0", t.icon)}>
          <Icon className="h-3.5 w-3.5" />
        </span>
      </div>
      <p
        className={cn(
          "mt-1.5 text-xl sm:text-2xl font-semibold tabular-nums leading-none",
          t.value
        )}
      >
        {value}
      </p>
      {hint ? (
        <p className="mt-1.5 text-xs text-slate-500 leading-snug line-clamp-2 break-words">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function formatOrcidType(type: string | null): string {
  if (!type) return "—";
  return type.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function cellText(value: string | number | null | undefined): string {
  if (value == null || value === "") return "—";
  return String(value);
}

function GsPubMobileCard({
  pub,
  index,
}: {
  pub: GoogleScholarPublication;
  index: number;
}) {
  const cites = pub.citedBy ?? 0;
  return (
    <article className="rounded-xl border border-sky-100 bg-gradient-to-l from-white to-sky-50/40 p-3.5 space-y-2.5 shadow-sm min-w-0 overflow-hidden">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs tabular-nums text-sky-600/70">#{index}</span>
        <span
          className="rounded-md bg-sky-100/80 px-2 py-0.5 text-xs font-semibold tabular-nums text-sky-900"
          dir="ltr"
        >
          {cellText(pub.year)}
        </span>
      </div>
      <h3 className="font-medium text-slate-900 leading-snug text-[15px] break-words min-w-0" dir="ltr">
        {pub.url ? (
          <a
            href={pub.url}
            target="_blank"
            rel="noreferrer"
            className="hover:text-sky-800 hover:underline"
          >
            {pub.title}
          </a>
        ) : (
          pub.title
        )}
      </h3>
      {pub.authors ? (
        <p className="text-xs text-slate-600 leading-relaxed break-words min-w-0" dir="ltr">
          {pub.authors}
        </p>
      ) : null}
      {pub.venue ? (
        <p className="text-xs text-slate-500 leading-relaxed break-words min-w-0" dir="ltr">
          {pub.venue}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-1.5 text-xs">
        <span
          className={cn(
            "rounded-md border px-1.5 py-0.5",
            cites > 0
              ? "border-sky-200/70 bg-sky-50 text-sky-900"
              : "border-slate-200 bg-slate-50 text-slate-500"
          )}
          dir="ltr"
        >
          الاستشهادات: {cites}
        </span>
      </div>
    </article>
  );
}


function ScopusDocMobileCard({
  doc,
  index,
}: {
  doc: ScopusDocumentRecord;
  index: number;
}) {
  return (
    <article className="rounded-xl border border-orange-100 bg-gradient-to-l from-white to-orange-50/40 p-3.5 space-y-2 shadow-sm min-w-0 overflow-hidden">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs tabular-nums text-orange-600/70">#{index}</span>
        <span className="rounded-md bg-orange-100/80 px-2 py-0.5 text-xs font-semibold tabular-nums text-orange-900" dir="ltr">
          {cellText(doc.year)}
        </span>
      </div>
      <h3 className="font-medium text-slate-900 leading-snug text-[15px] break-words min-w-0" dir="ltr">
        {doc.url ? (
          <a
            href={doc.url}
            target="_blank"
            rel="noreferrer"
            className="hover:text-orange-900 hover:underline"
          >
            {doc.title}
          </a>
        ) : (
          doc.title
        )}
      </h3>
      {doc.publicationName ? (
        <p className="text-xs text-slate-600 leading-relaxed break-words min-w-0" dir="ltr">
          {doc.publicationName}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-1.5 text-xs">
        {doc.aggregationType ? (
          <span className="rounded-md border border-amber-200/70 bg-amber-50 px-1.5 py-0.5 text-amber-900" dir="ltr">
            {doc.aggregationType}
          </span>
        ) : null}
        <span
          className={cn(
            "rounded-md border px-1.5 py-0.5",
            (doc.citedByCount ?? 0) > 0
              ? "border-orange-200/70 bg-orange-50 text-orange-900"
              : "border-slate-200 bg-slate-50 text-slate-500"
          )}
          dir="ltr"
        >
          الاستشهادات: {doc.citedByCount ?? 0}
        </span>
        {doc.doi ? (
          <span className="rounded-md border border-orange-200/70 bg-orange-50 px-1.5 py-0.5 text-orange-900" dir="ltr">
            DOI: {doc.doi}
          </span>
        ) : null}
        {doc.eid ? (
          <span className="rounded-md border border-amber-200/70 bg-amber-50 px-1.5 py-0.5 text-amber-900" dir="ltr">
            EID: {doc.eid}
          </span>
        ) : null}
      </div>
    </article>
  );
}

function OrcidWorkMobileCard({
  work,
  index,
}: {
  work: OrcidWorkRecord;
  index: number;
}) {
  return (
    <article className="rounded-xl border border-emerald-100 bg-gradient-to-l from-white to-emerald-50/40 p-3.5 space-y-2 shadow-sm min-w-0 overflow-hidden">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs tabular-nums text-emerald-600/70">#{index}</span>
        <span className="rounded-md bg-emerald-100/80 px-2 py-0.5 text-xs font-semibold tabular-nums text-emerald-800" dir="ltr">
          {cellText(work.year)}
        </span>
      </div>
      <h3 className="font-medium text-slate-900 leading-snug text-[15px] break-words min-w-0" dir="ltr">
        {work.url ? (
          <a
            href={work.url}
            target="_blank"
            rel="noreferrer"
            className="hover:text-emerald-800 hover:underline"
          >
            {work.title}
          </a>
        ) : (
          work.title
        )}
      </h3>
      {work.journal ? (
        <p className="text-xs text-slate-600 leading-relaxed break-words min-w-0" dir="ltr">
          {work.journal}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-1.5 text-xs">
        {work.type ? (
          <span className="rounded-md border border-teal-200/70 bg-teal-50 px-1.5 py-0.5 text-teal-800" dir="ltr">
            {formatOrcidType(work.type)}
          </span>
        ) : null}
        {work.doi ? (
          <span className="rounded-md border border-emerald-200/70 bg-emerald-50 px-1.5 py-0.5 text-emerald-800" dir="ltr">
            DOI: {work.doi}
          </span>
        ) : null}
        {work.eid ? (
          <span className="rounded-md border border-lime-200/70 bg-lime-50 px-1.5 py-0.5 text-lime-800" dir="ltr">
            EID: {work.eid}
          </span>
        ) : null}
        {work.issn ? (
          <span className="rounded-md border border-cyan-200/70 bg-cyan-50 px-1.5 py-0.5 text-cyan-800" dir="ltr">
            ISSN: {work.issn}
          </span>
        ) : null}
      </div>
      {work.contributors.length ? (
        <p className="text-xs text-slate-500 leading-relaxed break-words min-w-0" dir="ltr">
          {work.contributors.join(" · ")}
        </p>
      ) : null}
    </article>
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
  const [scopusQ, setScopusQ] = useState("");
  const [scopusYearSort, setScopusYearSort] = useState<"desc" | "asc">("desc");
  const [scopusYearFilter, setScopusYearFilter] = useState<string>("all");
  const [scopusSortKey, setScopusSortKey] = useState<"year" | "citedBy">(
    "citedBy"
  );
  const [gsQ, setGsQ] = useState("");
  const [gsYearSort, setGsYearSort] = useState<"desc" | "asc">("desc");
  const [gsYearFilter, setGsYearFilter] = useState<string>("all");
  const [gsSortKey, setGsSortKey] = useState<"year" | "citedBy">("citedBy");
  const [ovQ, setOvQ] = useState("");
  const [ovYearFilter, setOvYearFilter] = useState<string>("all");
  const [ovSourceFilter, setOvSourceFilter] = useState<string>("all");
  const [ovSortKey, setOvSortKey] = useState<"year" | "citedBy" | "title">(
    "year"
  );
  const [ovSortDir, setOvSortDir] = useState<"desc" | "asc">("desc");

  const load = useCallback(async () => {
    const res = await fetch("/api/researcher/source-profiles", {
      credentials: "include",
      cache: "no-store",
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(body.error || "تعذر تحميل البيانات");
    }
    const json = (await res.json()) as ApiResponse;
    setData(json);
    setError(null);
  }, []);

  useEffect(() => {
    setLoading(true);
    void load()
      .catch((e) =>
        setError(e instanceof Error ? e.message : "تعذر تحميل البيانات")
      )
      .finally(() => setLoading(false));
  }, [load]);

  // تابع التحديث الجاري في الخلفية حتى يكتمل (أقصى مدة للقفل على الخادم 3 دقائق).
  const anySyncing = Boolean(data?.sources.some((s) => s.syncing));
  useEffect(() => {
    if (!anySyncing) return;
    const startedAt = Date.now();
    const timer = setInterval(() => {
      if (Date.now() - startedAt > 4 * 60 * 1000) {
        clearInterval(timer);
        return;
      }
      void load().catch(() => undefined);
    }, 5000);
    return () => clearInterval(timer);
  }, [anySyncing, load]);

  useSilentRefresh(() => load(), { intervalMs: 20_000 });

  const bySource = useMemo(() => {
    const map = new Map<IndependentSource, SourceProfileView>();
    for (const s of data?.sources ?? []) map.set(s.source, s);
    return map;
  }, [data]);

  const orcidView = bySource.get("ORCID");
  const scopusView = bySource.get("SCOPUS");
  const gsView = bySource.get("GOOGLE_SCHOLAR");

  const orcidPayload =
    orcidView?.payload?.source === "ORCID"
      ? (orcidView.payload as OrcidPayload)
      : null;
  const scopusPayload = useMemo(() => {
    if (scopusView?.payload?.source !== "SCOPUS") return null;
    const raw = scopusView.payload as ScopusPayload;
    return {
      ...raw,
      metricsSource: raw.metricsSource ?? "unavailable",
      documents: Array.isArray(raw.documents) ? raw.documents : [],
      documentsTotalReported: raw.documentsTotalReported ?? null,
      documentsRetrieved: raw.documentsRetrieved ?? 0,
      documentsTruncated: Boolean(raw.documentsTruncated),
      documentsError: raw.documentsError ?? null,
      notes: Array.isArray(raw.notes) ? raw.notes : [],
    } satisfies ScopusPayload;
  }, [scopusView]);

  const gsPayload = useMemo(() => {
    if (gsView?.payload?.source !== "GOOGLE_SCHOLAR") return null;
    const raw = gsView.payload as GoogleScholarPayload;
    return {
      ...raw,
      interests: Array.isArray(raw.interests) ? raw.interests : [],
      citationsByYear:
        raw.citationsByYear && typeof raw.citationsByYear === "object"
          ? raw.citationsByYear
          : {},
      publications: Array.isArray(raw.publications) ? raw.publications : [],
      publicationsRetrieved:
        raw.publicationsRetrieved ??
        (Array.isArray(raw.publications) ? raw.publications.length : 0),
      publicationsTruncated: Boolean(raw.publicationsTruncated),
      notes: Array.isArray(raw.notes) ? raw.notes : [],
    } satisfies GoogleScholarPayload;
  }, [gsView]);

  const gsYearChart = useMemo(() => {
    const entries = Object.entries(gsPayload?.citationsByYear ?? {})
      .map(([year, count]) => ({ year, count: Number(count) || 0 }))
      .filter((e) => /^(19|20)\d{2}$/.test(e.year))
      .sort((a, b) => a.year.localeCompare(b.year));
    const max = Math.max(1, ...entries.map((e) => e.count));
    return { entries, max };
  }, [gsPayload]);

  const gsYearStats = useMemo(() => {
    const map = new Map<number, number>();
    for (const p of gsPayload?.publications ?? []) {
      if (p.year != null) map.set(p.year, (map.get(p.year) ?? 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[0] - a[0]);
  }, [gsPayload]);

  const gsInsights = useMemo(() => {
    const pubs = gsPayload?.publications ?? [];
    const withCites = pubs.filter((p) => (p.citedBy ?? 0) > 0).length;
    const withoutCites = pubs.length - withCites;
    const citesSum = pubs.reduce((sum, p) => sum + (p.citedBy ?? 0), 0);
    const years = pubs
      .map((p) => p.year)
      .filter((y): y is number => typeof y === "number");
    const minYear = years.length ? Math.min(...years) : null;
    const maxYear = years.length ? Math.max(...years) : null;
    const withUrl = pubs.filter((p) => Boolean(p.url)).length;
    const topCited = [...pubs]
      .filter((p) => (p.citedBy ?? 0) > 0)
      .sort((a, b) => (b.citedBy ?? 0) - (a.citedBy ?? 0))
      .slice(0, 3);
    const avgCites =
      pubs.length > 0 ? Math.round((citesSum / pubs.length) * 10) / 10 : null;
    return {
      total: pubs.length,
      withCites,
      withoutCites,
      citesSum,
      withUrl,
      yearCount: gsYearStats.length,
      minYear,
      maxYear,
      topCited,
      avgCites,
      citedPct: pubs.length ? Math.round((withCites / pubs.length) * 100) : 0,
    };
  }, [gsPayload, gsYearStats]);

  const filteredGsPubs = useMemo(() => {
    let pubs = [...(gsPayload?.publications ?? [])];
    const query = gsQ.trim().toLowerCase();
    if (query) {
      pubs = pubs.filter((p) => {
        const hay = [p.title, p.authors, p.venue]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return hay.includes(query);
      });
    }
    if (gsYearFilter === "unknown") {
      pubs = pubs.filter((p) => p.year == null);
    } else if (gsYearFilter !== "all") {
      const y = Number(gsYearFilter);
      pubs = pubs.filter((p) => p.year === y);
    }
    const dir = gsYearSort === "desc" ? -1 : 1;
    pubs.sort((a, b) => {
      if (gsSortKey === "citedBy") {
        const ca = a.citedBy ?? -1;
        const cb = b.citedBy ?? -1;
        if (ca !== cb) return (ca - cb) * dir;
      }
      const ya = a.year ?? 0;
      const yb = b.year ?? 0;
      if (ya !== yb) return (ya - yb) * dir;
      return a.title.localeCompare(b.title, "en");
    });
    return pubs;
  }, [gsPayload, gsQ, gsYearFilter, gsYearSort, gsSortKey]);


  const orcidStats = useMemo(() => {
    const works = orcidPayload?.works ?? [];
    const byYear = new Map<number, number>();
    const byType = new Map<string, number>();
    let withDoi = 0;
    let withJournal = 0;
    let withEid = 0;
    let withIssn = 0;
    let withUrl = 0;
    let withContributors = 0;
    let unknownYear = 0;
    for (const w of works) {
      if (w.year != null) byYear.set(w.year, (byYear.get(w.year) ?? 0) + 1);
      else unknownYear += 1;
      if (w.doi) withDoi += 1;
      if (w.journal) withJournal += 1;
      if (w.eid) withEid += 1;
      if (w.issn) withIssn += 1;
      if (w.url) withUrl += 1;
      if (w.contributors.length) withContributors += 1;
      const typeKey = (w.type || "unknown").trim() || "unknown";
      byType.set(typeKey, (byType.get(typeKey) ?? 0) + 1);
    }
    const yearEntries = Array.from(byYear.entries()).sort((a, b) => b[0] - a[0]);
    const years = yearEntries.map(([y]) => y);
    const typeEntries = Array.from(byType.entries()).sort((a, b) => b[1] - a[1]);
    const reported = orcidPayload?.totalWorks ?? works.length;
    return {
      total: works.length,
      reported,
      incomplete: reported > works.length,
      yearCount: byYear.size,
      withDoi,
      withJournal,
      withEid,
      withIssn,
      withUrl,
      withContributors,
      unknownYear,
      yearEntries,
      years,
      minYear: years.length ? Math.min(...years) : null,
      maxYear: years.length ? Math.max(...years) : null,
      doiPct: works.length ? Math.round((withDoi / works.length) * 100) : 0,
      journalPct: works.length
        ? Math.round((withJournal / works.length) * 100)
        : 0,
      typeCount: byType.size,
      typeEntries,
    };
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
          w.eid,
          w.issn,
          w.contributors.join(" "),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return hay.includes(query);
      });
    }
    if (yearFilter === "unknown") {
      works = works.filter((w) => w.year == null);
    } else if (yearFilter !== "all") {
      const y = Number(yearFilter);
      works = works.filter((w) => w.year === y);
    }
    works.sort((a, b) => {
      const ay = a.year ?? (yearSort === "desc" ? -Infinity : Infinity);
      const by = b.year ?? (yearSort === "desc" ? -Infinity : Infinity);
      if (ay !== by) return yearSort === "desc" ? by - ay : ay - by;
      return a.title.localeCompare(b.title, "en");
    });
    return works;
  }, [orcidPayload, q, yearFilter, yearSort]);

  const scopusYearStats = useMemo(() => {
    const docs = scopusPayload?.documents ?? [];
    const byYear = new Map<number, number>();
    for (const d of docs) {
      if (d.year != null) byYear.set(d.year, (byYear.get(d.year) ?? 0) + 1);
    }
    return Array.from(byYear.entries()).sort((a, b) => b[0] - a[0]);
  }, [scopusPayload]);

  const scopusInsights = useMemo(() => {
    const docs = scopusPayload?.documents ?? [];
    const withDoi = docs.filter((d) => Boolean(d.doi)).length;
    const withEid = docs.filter((d) => Boolean(d.eid)).length;
    const withUrl = docs.filter((d) => Boolean(d.url)).length;
    const withCites = docs.filter((d) => (d.citedByCount ?? 0) > 0).length;
    const withoutCites = docs.length - withCites;
    const citedSum = docs.reduce((sum, d) => sum + (d.citedByCount ?? 0), 0);
    const journals = new Set(
      docs
        .map((d) => d.publicationName?.trim())
        .filter((n): n is string => Boolean(n))
    );
    const types = new Set(
      docs
        .map((d) => d.aggregationType?.trim())
        .filter((n): n is string => Boolean(n))
    );
    const years = docs
      .map((d) => d.year)
      .filter((y): y is number => typeof y === "number");
    const minYear = years.length ? Math.min(...years) : null;
    const maxYear = years.length ? Math.max(...years) : null;
    const topCited = [...docs]
      .filter((d) => (d.citedByCount ?? 0) > 0)
      .sort((a, b) => (b.citedByCount ?? 0) - (a.citedByCount ?? 0))
      .slice(0, 3);
    const avgCites =
      docs.length > 0 ? Math.round((citedSum / docs.length) * 10) / 10 : null;
    const reported = scopusPayload?.documentsTotalReported ?? null;
    return {
      total: docs.length,
      withDoi,
      withEid,
      withUrl,
      withCites,
      withoutCites,
      doiPct: docs.length ? Math.round((withDoi / docs.length) * 100) : 0,
      citedPct: docs.length ? Math.round((withCites / docs.length) * 100) : 0,
      citedSum,
      avgCites,
      journalCount: journals.size,
      typeCount: types.size,
      yearCount: scopusYearStats.length,
      minYear,
      maxYear,
      topCited,
      reported,
    };
  }, [scopusPayload, scopusYearStats]);

  const filteredScopusDocs = useMemo(() => {
    let docs = [...(scopusPayload?.documents ?? [])];
    const query = scopusQ.trim().toLowerCase();
    if (query) {
      docs = docs.filter((d) => {
        const hay = [d.title, d.publicationName, d.doi, d.eid, d.aggregationType]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return hay.includes(query);
      });
    }
    if (scopusYearFilter !== "all") {
      const y = Number(scopusYearFilter);
      docs = docs.filter((d) => d.year === y);
    }
    const dir = scopusYearSort === "desc" ? -1 : 1;
    docs.sort((a, b) => {
      if (scopusSortKey === "citedBy") {
        const ca = a.citedByCount ?? -1;
        const cb = b.citedByCount ?? -1;
        if (ca !== cb) return (ca - cb) * dir;
      }
      const ay = a.year ?? 0;
      const by = b.year ?? 0;
      if (ay !== by) return (ay - by) * dir;
      return a.title.localeCompare(b.title, "en");
    });
    return docs;
  }, [
    scopusPayload,
    scopusQ,
    scopusYearFilter,
    scopusYearSort,
    scopusSortKey,
  ]);

  const overviewSummary = useMemo(() => {
    const hScopus = metricValue(scopusPayload?.hIndex);
    const hGs = metricValue(gsPayload?.hIndexAll);
    const hValues = [hScopus, hGs].filter((v): v is number => v != null);
    const hBest = hValues.length ? Math.max(...hValues) : null;

    const cScopus = metricValue(scopusPayload?.citationsCount);
    const cGs = metricValue(gsPayload?.citationsAll);
    const cValues = [cScopus, cGs].filter((v): v is number => v != null);
    const cBest = cValues.length ? Math.max(...cValues) : null;

    const i10Gs = metricValue(gsPayload?.i10IndexAll);
    const citingScopus = metricValue(scopusPayload?.citingDocumentsCount);

    const nOrcid = orcidPayload?.works.length ?? 0;
    const nScopus =
      metricValue(scopusPayload?.documentsCount) ??
      scopusPayload?.documentsRetrieved ??
      scopusPayload?.documents.length ??
      0;
    const nGs =
      gsPayload?.publicationsRetrieved ??
      gsPayload?.publications.length ??
      0;

    const statusOf = (v: SourceProfileView | undefined) =>
      v?.status === "READY"
        ? "جاهز"
        : v?.status === "MISSING_LINK"
          ? "بلا رابط"
          : v?.status === "SYNCING"
            ? "تحديث"
            : v?.status === "STALE"
              ? "يحتاج تحديثاً"
              : v?.status === "UNAVAILABLE"
                ? "غير متاح"
                : v?.status === "ERROR"
                  ? "خطأ"
                  : "—";

    const shown = [orcidView, scopusView, gsView];
    const readyCount = shown.filter((v) => v?.status === "READY").length;

    return {
      hScopus,
      hGs,
      hBest,
      cScopus,
      cGs,
      cBest,
      shownCount: shown.length,
      i10Gs,
      citingScopus,
      nOrcid,
      nScopus,
      nGs,
      nTotalListed: nOrcid + nScopus + nGs,
      readyCount,
      orcidStatus: statusOf(orcidView),
      scopusStatus: statusOf(scopusView),
      gsStatus: statusOf(gsView),
    };
  }, [
    orcidPayload,
    scopusPayload,
    gsPayload,
    orcidView,
    scopusView,
    gsView,
  ]);

  const unifiedPublications = useMemo(() => {
    const items: Array<
      Omit<UnifiedPublication, "sources"> & { source: UnifiedSourceLabel }
    > = [];

    for (const w of orcidPayload?.works ?? []) {
      items.push({
        source: "ORCID",
        title: w.title,
        year: w.year,
        authors: w.contributors.length ? w.contributors.join(", ") : null,
        venue: w.journal,
        citedBy: null,
        url: w.url,
        type: w.type,
        doi: w.doi,
        key: "",
      });
    }
    for (const d of scopusPayload?.documents ?? []) {
      items.push({
        source: "SCOPUS",
        title: d.title,
        year: d.year,
        authors: null,
        venue: d.publicationName,
        citedBy: d.citedByCount,
        url: d.url,
        type: d.aggregationType,
        doi: d.doi,
        key: "",
      });
    }
    for (const p of gsPayload?.publications ?? []) {
      items.push({
        source: "GOOGLE_SCHOLAR",
        title: p.title,
        year: p.year,
        authors: p.authors,
        venue: p.venue,
        citedBy: p.citedBy,
        url: p.url,
        type: null,
        doi: null,
        key: "",
      });
    }

    return groupPublications(items, (item) => item).map((group, index) => {
      const pick = <K extends keyof UnifiedPublication & keyof (typeof group)[0]>(
        field: K
      ) => group.find((item) => item[field])?.[field] ?? null;
      const cites = group
        .map((item) => item.citedBy)
        .filter((n): n is number => n != null);
      return {
        key: `${index}:${group[0]!.title}`,
        title: group[0]!.title,
        year: pick("year"),
        authors: pick("authors"),
        venue: pick("venue"),
        citedBy: cites.length ? Math.max(...cites) : null,
        url: pick("url"),
        type: pick("type"),
        doi: pick("doi"),
        sources: Array.from(new Set(group.map((item) => item.source))),
      };
    });
  }, [orcidPayload, scopusPayload, gsPayload]);

  const overviewCharts = useMemo(() => {
    const byYear = new Map<number, number>();
    const bySourceYear: Record<UnifiedSourceLabel, Map<number, number>> = {
      ORCID: new Map(),
      SCOPUS: new Map(),
      GOOGLE_SCHOLAR: new Map(),
    };
    const venues = new Map<string, number>();
    const sourceCounts: Record<UnifiedSourceLabel, number> = {
      ORCID: 0,
      SCOPUS: 0,
      GOOGLE_SCHOLAR: 0,
    };
    let multiSource = 0;
    let withDoi = 0;
    let withCites = 0;
    let withUrl = 0;
    let withAuthors = 0;

    for (const p of unifiedPublications) {
      if (p.sources.length > 1) multiSource += 1;
      if (p.doi) withDoi += 1;
      if ((p.citedBy ?? 0) > 0) withCites += 1;
      if (p.url) withUrl += 1;
      if (p.authors) withAuthors += 1;
      for (const s of p.sources) sourceCounts[s] += 1;
      if (p.year != null) {
        byYear.set(p.year, (byYear.get(p.year) ?? 0) + 1);
        for (const s of p.sources) {
          bySourceYear[s].set(p.year, (bySourceYear[s].get(p.year) ?? 0) + 1);
        }
      }
      if (p.venue) {
        const v = p.venue.replace(/\s+/g, " ").trim();
        if (v.length > 3) venues.set(v, (venues.get(v) ?? 0) + 1);
      }
    }

    const yearEntries = Array.from(byYear.entries()).sort((a, b) => a[0] - b[0]);
    const years = yearEntries.map(([y]) => y);
    const yearMax = Math.max(1, ...yearEntries.map(([, c]) => c));
    const topVenues = Array.from(venues.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);
    const venueMax = Math.max(1, ...topVenues.map(([, c]) => c), 1);

    let running = 0;
    const cumulative = yearEntries.map(([year, count]) => {
      running += count;
      return { year, count: running };
    });
    const cumMax = Math.max(1, ...cumulative.map((c) => c.count), 1);
    const uniqueTotal = unifiedPublications.length;

    return {
      yearEntries,
      years,
      yearMax,
      topVenues,
      venueMax,
      cumulative,
      cumMax,
      uniqueTotal,
      sourceCounts,
      multiSource,
      withDoi,
      withCites,
      withUrl,
      withAuthors,
      doiPct: uniqueTotal ? Math.round((withDoi / uniqueTotal) * 100) : 0,
      citedPct: uniqueTotal ? Math.round((withCites / uniqueTotal) * 100) : 0,
      minYear: years.length ? Math.min(...years) : null,
      maxYear: years.length ? Math.max(...years) : null,
    };
  }, [unifiedPublications]);

  const filteredUnified = useMemo(() => {
    let rows = [...unifiedPublications];
    const q = ovQ.trim().toLowerCase();
    if (q) {
      rows = rows.filter((r) => {
        const hay = [r.title, r.authors, r.venue, r.doi, r.type, ...r.sources]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return hay.includes(q);
      });
    }
    if (ovYearFilter === "unknown") {
      rows = rows.filter((r) => r.year == null);
    } else if (ovYearFilter !== "all") {
      const y = Number(ovYearFilter);
      rows = rows.filter((r) => r.year === y);
    }
    if (ovSourceFilter !== "all") {
      rows = rows.filter((r) =>
        r.sources.includes(ovSourceFilter as UnifiedSourceLabel)
      );
    }
    const dir = ovSortDir === "desc" ? -1 : 1;
    rows.sort((a, b) => {
      if (ovSortKey === "citedBy") {
        const ca = a.citedBy ?? -1;
        const cb = b.citedBy ?? -1;
        if (ca !== cb) return (ca - cb) * dir;
      } else if (ovSortKey === "title") {
        return a.title.localeCompare(b.title, "en") * dir;
      } else {
        const ya = a.year ?? 0;
        const yb = b.year ?? 0;
        if (ya !== yb) return (ya - yb) * dir;
      }
      return a.title.localeCompare(b.title, "en");
    });
    return rows;
  }, [
    unifiedPublications,
    ovQ,
    ovYearFilter,
    ovSourceFilter,
    ovSortKey,
    ovSortDir,
  ]);

  const overviewYearOptions = useMemo(() => {
    const years = new Set<number>();
    for (const p of unifiedPublications) {
      if (p.year != null) years.add(p.year);
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [unifiedPublications]);

  const waitForSourceSync = async (
    source: IndependentSource,
    beforeFetchedAt: string | null,
    beforeError: string | null
  ): Promise<SourceProfileView | null> => {
    const startedAt = Date.now();
    let sawSyncing = false;
    while (Date.now() - startedAt < 4 * 60 * 1000) {
      const res = await fetch("/api/researcher/source-profiles", {
        credentials: "include",
      });
      if (res.ok) {
        const json = (await res.json()) as ApiResponse;
        setData(json);
        const view = json.sources.find((s) => s.source === source) ?? null;
        if (view?.syncing) sawSyncing = true;
        const finished =
          Boolean(view) &&
          !view?.syncing &&
          (sawSyncing ||
            view?.fetchedAt !== beforeFetchedAt ||
            (view?.errorMessage || null) !== beforeError ||
            view?.errorCode === "SCHOLAR_VERIFY_REQUIRED" ||
            Date.now() - startedAt > 20_000);
        if (finished) return view;
      }
      await new Promise((resolve) => setTimeout(resolve, 2500));
    }
    return null;
  };

  const onRefresh = async (source: IndependentSource) => {
    setRefreshing(source);
    setNotice(null);
    const before = data?.sources.find((s) => s.source === source) ?? null;
    try {
      const res = await fetch("/api/researcher/source-profiles/sync", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        code?: string;
        reason?: string | null;
        source?: SourceProfileView;
      };
      if (res.status === 429) {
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
      if (json.reason === "live_fetch_paused" || json.code === "live_fetch_paused") {
        setNotice(
          json.error ||
            "تحديث Google Scholar من صفحة الباحث متوقف حالياً. تظهر البيانات بعد توزيعها من الإدارة."
        );
        await load();
        return;
      }
      if (res.status === 409 || json.reason === "started" || json.source?.syncing) {
        if (res.status === 409) {
          setNotice(json.error || "تحديث هذا المصدر جارٍ بالفعل.");
        }
        const view = await waitForSourceSync(
          source,
          before?.fetchedAt ?? null,
          before?.errorMessage ?? null
        );
        await load();
        setNotice(
          view && !view.errorMessage && view.fetchedAt !== (before?.fetchedAt ?? null)
            ? "تم تحديث المصدر بنجاح."
            : view?.errorMessage ||
                "تعذر تحديث المصدر الآن. لم تتغير البيانات المعروضة."
        );
        return;
      }
      if (!res.ok) throw new Error(json.error || "فشل التحديث");
      await load();
      setNotice(
        json.ok
          ? "تم تحديث المصدر بنجاح."
          : json.source?.errorMessage ||
              "تعذر تحديث المصدر الآن. لم تتغير البيانات المعروضة."
      );
    } catch (e) {
      if (source === "GOOGLE_SCHOLAR") {
        const view = await waitForSourceSync(
          source,
          before?.fetchedAt ?? null,
          before?.errorMessage ?? null
        );
        await load().catch(() => undefined);
        setNotice(
          view && !view.errorMessage && view.fetchedAt !== (before?.fetchedAt ?? null)
            ? "تم تحديث المصدر بنجاح."
            : view?.errorMessage ||
                (e instanceof Error ? e.message : "فشل التحديث")
        );
        return;
      }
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

  const exportScopusExcel = () => {
    const rows = filteredScopusDocs.map((d) => ({
      Title: d.title,
      Year: d.year,
      CoverDate: d.coverDate,
      Journal: d.publicationName,
      Type: d.aggregationType,
      CitedBy: d.citedByCount,
      DOI: d.doi,
      EID: d.eid,
      URL: d.url,
    }));
    const sheet = XLSX.utils.json_to_sheet(rows);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Scopus");
    XLSX.writeFile(
      book,
      `scopus-documents-${new Date().toISOString().slice(0, 10)}.xlsx`
    );
  };


  const exportGsExcel = () => {
    const rows = filteredGsPubs.map((p) => ({
      Title: p.title,
      Authors: p.authors,
      Venue: p.venue,
      Year: p.year,
      CitedBy: p.citedBy,
      URL: p.url,
    }));
    const sheet = XLSX.utils.json_to_sheet(rows);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "GoogleScholar");
    XLSX.writeFile(
      book,
      `google-scholar-${new Date().toISOString().slice(0, 10)}.xlsx`
    );
  };

  const exportOverviewExcel = () => {
    const rows = filteredUnified.map((r) => ({
      Title: r.title,
      Year: r.year,
      Authors: r.authors,
      Venue: r.venue,
      Type: r.type,
      CitedBy: r.citedBy,
      DOI: r.doi,
      Sources: r.sources.join("; "),
      URL: r.url,
    }));
    const sheet = XLSX.utils.json_to_sheet(rows);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Overview");
    XLSX.writeFile(
      book,
      `research-overview-${new Date().toISOString().slice(0, 10)}.xlsx`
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

  const tabTriggerClass = cn(
    "min-h-11 flex-1 flex-col gap-0.5 rounded-lg px-0.5 py-2 text-xs font-medium touch-manipulation",
    "sm:min-h-0 sm:flex-none sm:flex-row sm:gap-1.5 sm:px-3 sm:py-1.5 sm:text-sm",
    "sm:border-0 sm:bg-transparent sm:text-muted-foreground sm:shadow-none"
  );

  return (
    <div
      dir="rtl"
      className="min-w-0 max-w-full space-y-3 overflow-x-hidden pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:space-y-5"
    >
      <div className="space-y-1 min-w-0">
        <h1 className="text-lg md:text-2xl font-bold text-navy">
          البيانات البحثية
        </h1>
        <p className="text-sm text-slate-500 line-clamp-2 sm:line-clamp-none">
          <span className="sm:hidden">ملخص موحّد من ORCID وScopus وGoogle Scholar.</span>
          <span className="hidden sm:inline">
            نظرة عامة موحّدة مع تفصيل مستقل لكل مصدر: ORCID وScopus وGoogle Scholar.
          </span>
        </p>
      </div>

      {notice ? (
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 break-words">
          {notice}
        </div>
      ) : null}

      <section className="rounded-xl border border-slate-200/80 bg-gradient-to-br from-slate-50 via-white to-[#f8fafc] p-3.5 sm:p-5 shadow-sm space-y-4 min-w-0">
        <div className="flex items-start gap-2 min-w-0">
          <span className="rounded-lg bg-primary p-1.5 text-white shrink-0 mt-0.5">
            <LayoutDashboard className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 truncate">
                ملخص سريع عبر المصادر
              </h2>
              <p className="text-xs text-slate-500 shrink-0 tabular-nums">
                <span className="sm:hidden">
                  {overviewSummary.readyCount}/{overviewSummary.shownCount} جاهزة
                </span>
                <span className="hidden sm:inline">
                  {overviewSummary.readyCount}/{overviewSummary.shownCount} مصادر جاهزة
                </span>
              </p>
            </div>
            <p className="text-xs text-slate-500">
              <span className="sm:hidden">مقارنة مؤشرات المصادر</span>
              <span className="hidden sm:inline">
                مقارنة مؤشرات ORCID وScopus وGoogle Scholar
              </span>
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
          <StatCard
            label="أفضل h-index"
            value={overviewSummary.hBest ?? "—"}
            hint={[
              overviewSummary.hScopus != null
                ? `Scopus ${overviewSummary.hScopus}`
                : null,
              overviewSummary.hGs != null
                ? `Scholar ${overviewSummary.hGs}`
                : null,
            ]
              .filter(Boolean)
              .join(" · ") || "من Scopus / Scholar"}
            icon={TrendingUp}
            tone="teal"
          />
          <StatCard
            label="أعلى Citations"
            value={overviewSummary.cBest ?? "—"}
            hint={[
              overviewSummary.cScopus != null
                ? `Scopus ${overviewSummary.cScopus}`
                : null,
              overviewSummary.cGs != null
                ? `Scholar ${overviewSummary.cGs}`
                : null,
            ]
              .filter(Boolean)
              .join(" · ") || "حسب كل مصدر"}
            icon={Quote}
            tone="emerald"
          />
          <StatCard
            label="بحوث موحّدة (فريدة)"
            value={overviewCharts.uniqueTotal}
            hint={`خام ${overviewSummary.nTotalListed} · مشترك ${overviewCharts.multiSource}`}
            icon={Network}
            tone="cyan"
          />
          <StatCard
            label="تغطية DOI"
            value={overviewCharts.withDoi || "—"}
            hint={`${overviewCharts.doiPct}% من القائمة الموحّدة`}
            icon={Hash}
            tone="lime"
          />
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:gap-3 md:grid-cols-3">
          <article className="rounded-xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/90 via-white to-white p-3.5 space-y-2.5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-900">
                <BookOpen className="h-3.5 w-3.5" />
                ORCID
              </span>
              <span className="rounded-md border border-emerald-200 bg-white px-2 py-0.5 text-xs text-emerald-800">
                {overviewSummary.orcidStatus}
              </span>
            </div>
            <dl className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <dt className="text-slate-500">الأعمال</dt>
                <dd className="mt-0.5 text-lg font-semibold tabular-nums text-emerald-950">
                  {overviewSummary.nOrcid || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">في الموحّد</dt>
                <dd className="mt-0.5 text-lg font-semibold tabular-nums text-emerald-950">
                  {overviewCharts.sourceCounts.ORCID || "—"}
                </dd>
              </div>
            </dl>
            <p className="text-xs text-slate-500">
              سجل هوية وأعمال — بلا استشهادات
            </p>
          </article>

          <article className="rounded-xl border border-orange-200/80 bg-gradient-to-br from-orange-50/90 via-white to-white p-3.5 space-y-2.5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-900">
                <FileText className="h-3.5 w-3.5" />
                Scopus
              </span>
              <span className="rounded-md border border-orange-200 bg-white px-2 py-0.5 text-xs text-orange-800">
                {overviewSummary.scopusStatus}
              </span>
            </div>
            <dl className="grid grid-cols-3 gap-2 text-xs">
              <div>
                <dt className="text-slate-500">h-index</dt>
                <dd className="mt-0.5 text-lg font-semibold tabular-nums text-orange-950">
                  {overviewSummary.hScopus ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Citations</dt>
                <dd className="mt-0.5 text-lg font-semibold tabular-nums text-orange-950">
                  {overviewSummary.cScopus ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Documents</dt>
                <dd className="mt-0.5 text-lg font-semibold tabular-nums text-orange-950">
                  {overviewSummary.nScopus || "—"}
                </dd>
              </div>
            </dl>
            <p className="text-xs text-slate-500">
              Citing docs {overviewSummary.citingScopus ?? "—"} · في الموحّد{" "}
              {overviewCharts.sourceCounts.SCOPUS || 0}
            </p>
          </article>

          <article className="rounded-xl border border-sky-200/80 bg-gradient-to-br from-sky-50/90 via-white to-white p-3.5 space-y-2.5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-900">
                <GraduationCap className="h-3.5 w-3.5" />
                Google Scholar
              </span>
              <span className="rounded-md border border-sky-200 bg-white px-2 py-0.5 text-xs text-sky-800">
                {overviewSummary.gsStatus}
              </span>
            </div>
            <dl className="grid grid-cols-3 gap-2 text-xs">
              <div>
                <dt className="text-slate-500">h-index</dt>
                <dd className="mt-0.5 text-lg font-semibold tabular-nums text-sky-950">
                  {overviewSummary.hGs ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Citations</dt>
                <dd className="mt-0.5 text-lg font-semibold tabular-nums text-sky-950">
                  {overviewSummary.cGs ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Pubs</dt>
                <dd className="mt-0.5 text-lg font-semibold tabular-nums text-sky-950">
                  {overviewSummary.nGs || "—"}
                </dd>
              </div>
            </dl>
            <p className="text-xs text-slate-500">
              i10 {overviewSummary.i10Gs ?? "—"} · في الموحّد{" "}
              {overviewCharts.sourceCounts.GOOGLE_SCHOLAR || 0}
            </p>
          </article>
        </div>
      </section>

      <Tabs defaultValue="overview" className="w-full min-w-0 gap-3">
        <div className="sticky top-14 z-20 -mx-1 bg-[#F5F7FB]/95 px-1 py-1 backdrop-blur-md supports-[backdrop-filter]:bg-[#F5F7FB]/80 sm:static sm:mx-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
          <TabsList
            className={cn(
              "grid h-auto w-full gap-1 rounded-xl border border-slate-200/80 bg-slate-100/80 p-1 sm:inline-flex sm:w-auto sm:justify-start",
              "grid-cols-4"
            )}
          >
            <TabsTrigger
              value="overview"
              className={cn(
                tabTriggerClass,
                "border border-slate-300/80 bg-slate-200/60 text-slate-700",
                "data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-white data-[state=active]:shadow-sm",
                "sm:data-[state=active]:bg-primary sm:data-[state=active]:text-white"
              )}
            >
              <LayoutDashboard className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              <span className="sm:hidden">نظرة</span>
              <span className="hidden sm:inline">نظرة عامة</span>
            </TabsTrigger>
            <TabsTrigger
              value="orcid"
              className={cn(
                tabTriggerClass,
                "border border-[#A6CE39]/50 bg-[#A6CE39]/15 text-[#5f7a1a]",
                "data-[state=active]:border-[#A6CE39] data-[state=active]:bg-[#A6CE39] data-[state=active]:text-white data-[state=active]:shadow-sm",
                "sm:data-[state=active]:bg-emerald-600 sm:data-[state=active]:text-white sm:data-[state=active]:border-transparent"
              )}
            >
              <BookOpen className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              <span>ORCID</span>
            </TabsTrigger>
            <TabsTrigger
              value="scopus"
              className={cn(
                tabTriggerClass,
                "border border-[#E9711C]/45 bg-[#E9711C]/12 text-[#b85a14]",
                "data-[state=active]:border-[#E9711C] data-[state=active]:bg-[#E9711C] data-[state=active]:text-white data-[state=active]:shadow-sm",
                "sm:data-[state=active]:bg-orange-600 sm:data-[state=active]:text-white sm:data-[state=active]:border-transparent"
              )}
            >
              <FileText className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              <span>Scopus</span>
            </TabsTrigger>
            <TabsTrigger
              value="scholar"
              className={cn(
                tabTriggerClass,
                "border border-[#4285F4]/45 bg-[#4285F4]/12 text-[#2b5bb8]",
                "data-[state=active]:border-[#4285F4] data-[state=active]:bg-[#4285F4] data-[state=active]:text-white data-[state=active]:shadow-sm",
                "sm:data-[state=active]:bg-sky-600 sm:data-[state=active]:text-white sm:data-[state=active]:border-transparent"
              )}
            >
              <GraduationCap className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              <span className="sm:hidden">Scholar</span>
              <span className="hidden sm:inline">Google Scholar</span>
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="overview" className="mt-4 space-y-4 sm:space-y-5 outline-none min-w-0">
          <section className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
            <StatCard
              label="مدى سنوات النشر"
              value={
                overviewCharts.minYear != null && overviewCharts.maxYear != null
                  ? `${overviewCharts.minYear}–${overviewCharts.maxYear}`
                  : "—"
              }
              hint={`${overviewCharts.years.length} سنة في القائمة الموحّدة`}
              icon={CalendarDays}
              tone="slate"
            />
            <StatCard
              label="بحوث مستشهد بها"
              value={overviewCharts.withCites || "—"}
              hint={`${overviewCharts.citedPct}% من الموحّد`}
              icon={Quote}
              tone="teal"
            />
            <StatCard
              label="تظهر في أكثر من مصدر"
              value={overviewCharts.multiSource || "—"}
              hint="تقاطع تقريبي بعد إزالة التكرار"
              icon={Layers}
              tone="cyan"
            />
            <StatCard
              label="روابط / مؤلفون"
              value={`${overviewCharts.withUrl}/${overviewCharts.withAuthors}`}
              hint={`DOI ${overviewCharts.withDoi} · أوعية ${overviewCharts.topVenues.length}`}
              icon={ExternalLink}
              tone="amber"
            />
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className="rounded-xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-sm space-y-3">
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-slate-100 p-1.5 text-slate-700">
                  <BarChart3 className="h-3.5 w-3.5" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    النشاط السنوي للنشر
                  </h2>
                  <p className="text-xs text-slate-500">
                    عدد البحوث الفريدة حسب سنة النشر
                  </p>
                </div>
              </div>
              {overviewCharts.yearEntries.length ? (
                <div className="overflow-x-auto -mx-1 px-1 [scrollbar-width:thin]">
                  <div
                    className="flex items-end gap-1.5 h-40 pt-2 min-w-max"
                    dir="ltr"
                  >
                    {overviewCharts.yearEntries.map(([year, count]) => (
                      <div
                        key={year}
                        className="w-7 shrink-0 flex flex-col items-center justify-end h-full gap-1"
                        title={`${year}: ${count}`}
                      >
                        <span className="text-xs tabular-nums text-slate-500">
                          {count}
                        </span>
                        <div
                          className="w-full rounded-t-md bg-gradient-to-t from-slate-700 to-slate-400"
                          style={{
                            height: `${Math.max(
                              8,
                              Math.round(
                                (count / overviewCharts.yearMax) * 100
                              )
                            )}%`,
                          }}
                        />
                        <span className="text-xs tabular-nums text-slate-500">
                          {String(year).slice(2)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-slate-500 py-8 text-center">
                  لا تتوفر بيانات سنوية بعد.
                </p>
              )}
            </section>

            <section className="rounded-xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-sm space-y-3 min-w-0">
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-emerald-100 p-1.5 text-emerald-800">
                  <TrendingUp className="h-3.5 w-3.5" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    تراكم الإنتاج البحثي
                  </h2>
                  <p className="text-xs text-slate-500">
                    نمو العدد التراكمي للبحوث عبر السنوات
                  </p>
                </div>
              </div>
              {overviewCharts.cumulative.length ? (
                <div className="overflow-x-auto -mx-1 px-1 [scrollbar-width:thin]">
                  <div
                    className="flex items-end gap-1.5 h-40 pt-2 min-w-max"
                    dir="ltr"
                  >
                    {overviewCharts.cumulative.map((e) => (
                      <div
                        key={e.year}
                        className="w-7 shrink-0 flex flex-col items-center justify-end h-full gap-1"
                        title={`${e.year}: ${e.count}`}
                      >
                        <span className="text-xs tabular-nums text-slate-500">
                          {e.count}
                        </span>
                        <div
                          className="w-full rounded-t-md bg-gradient-to-t from-emerald-700 to-emerald-400"
                          style={{
                            height: `${Math.max(
                              8,
                              Math.round(
                                (e.count / overviewCharts.cumMax) * 100
                              )
                            )}%`,
                          }}
                        />
                        <span className="text-xs tabular-nums text-slate-500">
                          {String(e.year).slice(2)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-slate-500 py-8 text-center">
                  لا تتوفر سلسلة زمنية بعد.
                </p>
              )}
            </section>
          </div>

          <section className="rounded-xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-sm space-y-3">
            <div className="flex items-center gap-2">
              <span className="rounded-lg bg-amber-100 p-1.5 text-amber-800">
                <Newspaper className="h-3.5 w-3.5" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  أبرز أوعية النشر
                </h2>
                <p className="text-xs text-slate-500">
                  المجلات / المصادر الأكثر تكراراً في القوائم الموحّدة
                </p>
              </div>
            </div>
            {overviewCharts.topVenues.length ? (
              <div className="space-y-2">
                {overviewCharts.topVenues.map(([venue, count]) => (
                  <div key={venue} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <p
                        className="truncate text-slate-700 min-w-0"
                        dir="ltr"
                        title={venue}
                      >
                        {venue}
                      </p>
                      <span className="tabular-nums text-slate-500 shrink-0">
                        {count}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-l from-amber-500 to-orange-400"
                        style={{
                          width: `${Math.max(
                            6,
                            Math.round(
                              (count / overviewCharts.venueMax) * 100
                            )
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500 py-6 text-center">
                لا تتوفر بيانات أوعية نشر كافية بعد.
              </p>
            )}
          </section>

          {overviewYearOptions.length > 0 ? (
            <section className="rounded-xl border border-slate-100 bg-white p-3.5 sm:p-4 shadow-sm space-y-2.5">
              <p className="text-xs font-medium text-slate-600">
                تصفية سريعة حسب السنة
              </p>
              <div className={yearChipScrollClass}>
                <button
                  type="button"
                  onClick={() => setOvYearFilter("all")}
                  className={cn(
                    "shrink-0 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition",
                    ovYearFilter === "all"
                      ? "border-primary bg-primary text-white shadow-sm"
                      : "border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100"
                  )}
                >
                  الكل
                  <span
                    className={cn(
                      "rounded-md px-1.5 py-0.5 tabular-nums text-xs",
                      ovYearFilter === "all"
                        ? "bg-white/20 text-white"
                        : "bg-white text-slate-700 border border-slate-200"
                    )}
                  >
                    {overviewCharts.uniqueTotal}
                  </span>
                </button>
                {overviewYearOptions.map((year) => {
                  const active = ovYearFilter === String(year);
                  const count =
                    overviewCharts.yearEntries.find(([y]) => y === year)?.[1] ??
                    0;
                  return (
                    <button
                      key={year}
                      type="button"
                      onClick={() =>
                        setOvYearFilter(active ? "all" : String(year))
                      }
                      className={cn(
                        "shrink-0 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition",
                        active
                          ? "border-primary bg-primary text-white shadow-sm"
                          : "border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100"
                      )}
                    >
                      <span className="font-semibold tabular-nums" dir="ltr">
                        {year}
                      </span>
                      <span
                        className={cn(
                          "rounded-md px-1.5 py-0.5 tabular-nums text-xs",
                          active
                            ? "bg-white/20 text-white"
                            : "bg-white text-slate-700 border border-slate-200"
                        )}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ) : null}

          <section className="rounded-xl border border-slate-200/80 bg-white shadow-sm p-4 sm:p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                جدول البحوث الموحّد
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                دمج ORCID وScopus وScholar مع إظهار المصادر بعد إزالة التكرار
                التقريبي
                {overviewCharts.multiSource > 0
                  ? ` · ${overviewCharts.multiSource} بحث مشترك`
                  : ""}
              </p>
            </div>

            <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
              <div className="relative flex-1 min-w-0">
                <Search className="absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <Input
                  value={ovQ}
                  onChange={(e) => setOvQ(e.target.value)}
                  placeholder="بحث في العنوان أو المؤلف أو المصدر أو DOI…"
                  className="h-11 sm:h-10 pr-9 border-slate-200 touch-manipulation"
                />
              </div>
              <div className={mobileFilterRowClass}>
                <select
                  className={mobileSelectClass}
                  value={ovYearFilter}
                  onChange={(e) => setOvYearFilter(e.target.value)}
                >
                  <option value="all">كل السنوات</option>
                  <option value="unknown">بدون سنة</option>
                  {overviewYearOptions.map((y) => (
                    <option key={y} value={String(y)}>
                      {y}
                    </option>
                  ))}
                </select>
                <select
                  className={mobileSelectClass}
                  value={ovSourceFilter}
                  onChange={(e) => setOvSourceFilter(e.target.value)}
                >
                  <option value="all">كل المصادر</option>
                  <option value="ORCID">ORCID</option>
                  <option value="SCOPUS">Scopus</option>
                  <option value="GOOGLE_SCHOLAR">Google Scholar</option>
                </select>
                <select
                  className={mobileSelectClass}
                  value={ovSortKey}
                  onChange={(e) =>
                    setOvSortKey(
                      e.target.value as "year" | "citedBy" | "title"
                    )
                  }
                >
                  <option value="year">ترتيب: السنة</option>
                  <option value="citedBy">ترتيب: الاستشهادات</option>
                  <option value="title">ترتيب: العنوان</option>
                </select>
                <Button
                  variant="outline"
                  size="sm"
                  className={cn("gap-1.5 border-slate-200", mobileBtnClass)}
                  onClick={() =>
                    setOvSortDir((s) => (s === "desc" ? "asc" : "desc"))
                  }
                >
                  <ArrowDownUp className="h-3.5 w-3.5" />
                  {ovSortDir === "desc" ? "تنازلي" : "تصاعدي"}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className={cn("gap-1.5 border-slate-200", mobileBtnClass)}
                  onClick={exportOverviewExcel}
                  disabled={!filteredUnified.length}
                >
                  <Download className="h-3.5 w-3.5" />
                  Excel
                </Button>
              </div>
            </div>

            <p className="text-xs text-slate-500">
              عرض{" "}
              <span className="font-semibold tabular-nums text-slate-800">
                {filteredUnified.length}
              </span>{" "}
              من{" "}
              <span className="font-semibold tabular-nums text-slate-800">
                {overviewCharts.uniqueTotal}
              </span>
              {" · "}
              ORCID {overviewCharts.sourceCounts.ORCID} · Scopus{" "}
              {overviewCharts.sourceCounts.SCOPUS} · Scholar{" "}
              {overviewCharts.sourceCounts.GOOGLE_SCHOLAR}
            </p>

            <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[1100px] text-sm">
                <thead className="bg-slate-50 text-slate-700">
                  <tr className="border-b border-slate-200">
                    <th className="px-3 py-2.5 text-right font-medium w-10">#</th>
                    <th className="px-3 py-2.5 text-right font-medium">
                      العنوان
                    </th>
                    <th className="px-3 py-2.5 text-right font-medium w-28">
                      المصادر
                    </th>
                    <th className="px-3 py-2.5 text-right font-medium min-w-[140px]">
                      المؤلفون
                    </th>
                    <th className="px-3 py-2.5 text-right font-medium min-w-[150px]">
                      الوعاء
                    </th>
                    <th className="px-3 py-2.5 text-right font-medium w-24">
                      الاستشهادات
                    </th>
                    <th className="px-3 py-2.5 text-right font-medium w-20">
                      السنة
                    </th>
                    <th className="px-3 py-2.5 text-center font-medium w-14">
                      رابط
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUnified.map((row, idx) => {
                    const cites = row.citedBy;
                    return (
                      <tr
                        key={row.key}
                        className="border-b border-slate-100 align-top hover:bg-slate-50/80"
                      >
                        <td className="px-3 py-3 tabular-nums text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-3">
                          <p
                            className="font-medium text-slate-900 leading-snug"
                            dir="ltr"
                          >
                            {row.url ? (
                              <a
                                href={row.url}
                                target="_blank"
                                rel="noreferrer"
                                className="hover:text-slate-700 hover:underline"
                              >
                                {row.title}
                              </a>
                            ) : (
                              row.title
                            )}
                          </p>
                          <div className="mt-1 flex flex-wrap gap-1.5 text-xs text-slate-500">
                            {row.type ? (
                              <span
                                className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5"
                                dir="ltr"
                              >
                                {row.type}
                              </span>
                            ) : null}
                            {row.doi ? (
                              <span
                                className="rounded-md border border-emerald-100 bg-emerald-50/70 px-1.5 py-0.5 text-emerald-800"
                                dir="ltr"
                              >
                                DOI: {row.doi}
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex flex-wrap gap-1">
                            {row.sources.map((s) => (
                              <span
                                key={s}
                                className={cn(
                                  "rounded-md border px-1.5 py-0.5 text-xs font-medium",
                                  SOURCE_BADGE[s].className
                                )}
                              >
                                {SOURCE_BADGE[s].label}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-xs text-slate-600 max-w-[180px]">
                          <span className="line-clamp-2" dir="ltr">
                            {cellText(row.authors)}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-xs text-slate-600 max-w-[200px]">
                          <span className="line-clamp-2" dir="ltr">
                            {cellText(row.venue)}
                          </span>
                        </td>
                        <td className="px-3 py-3" dir="ltr">
                          {cites != null ? (
                            <span
                              className={cn(
                                "inline-flex min-w-[2rem] justify-center rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums border",
                                cites > 0
                                  ? "bg-teal-50 text-teal-900 border-teal-100"
                                  : "bg-slate-50 text-slate-500 border-slate-100"
                              )}
                            >
                              {cites}
                            </span>
                          ) : (
                            <span className="text-slate-500">—</span>
                          )}
                        </td>
                        <td className="px-3 py-3" dir="ltr">
                          <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-800">
                            {cellText(row.year)}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-center">
                          {row.url ? (
                            <a
                              href={row.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-700 hover:bg-slate-100"
                              aria-label="فتح البحث"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {!filteredUnified.length ? (
                <p className="text-sm text-slate-500 py-8 text-center">
                  لا توجد بحوث مطابقة للفلاتر الحالية.
                </p>
              ) : null}
            </div>

            <div className="md:hidden space-y-3">
              {filteredUnified.map((row, idx) => (
                <article
                  key={`${row.key}-m`}
                  className={`${cardShell} p-3.5 space-y-2 min-w-0 overflow-hidden`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs text-slate-500">#{idx + 1}</span>
                    <span
                      className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold tabular-nums"
                      dir="ltr"
                    >
                      {cellText(row.year)}
                    </span>
                  </div>
                  <h3
                    className="text-[15px] font-medium text-slate-900 leading-snug break-words min-w-0"
                    dir="ltr"
                  >
                    {row.url ? (
                      <a
                        href={row.url}
                        target="_blank"
                        rel="noreferrer"
                        className="hover:underline"
                      >
                        {row.title}
                      </a>
                    ) : (
                      row.title
                    )}
                  </h3>
                  <div className="flex flex-wrap gap-1">
                    {row.sources.map((s) => (
                      <span
                        key={s}
                        className={cn(
                          "rounded-md border px-1.5 py-0.5 text-xs font-medium",
                          SOURCE_BADGE[s].className
                        )}
                      >
                        {SOURCE_BADGE[s].label}
                      </span>
                    ))}
                  </div>
                  {row.authors ? (
                    <p
                      className="text-xs text-slate-600 break-words min-w-0"
                      dir="ltr"
                    >
                      {row.authors}
                    </p>
                  ) : null}
                  {row.venue ? (
                    <p
                      className="text-xs text-slate-500 break-words min-w-0"
                      dir="ltr"
                    >
                      {row.venue}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap gap-1.5 text-xs">
                    {row.doi ? (
                      <span
                        className="rounded-md border border-emerald-100 bg-emerald-50 px-1.5 py-0.5 text-emerald-800"
                        dir="ltr"
                      >
                        DOI: {row.doi}
                      </span>
                    ) : null}
                    {row.citedBy != null ? (
                      <span
                        className="rounded-md border border-teal-100 bg-teal-50 px-1.5 py-0.5 text-teal-900"
                        dir="ltr"
                      >
                        الاستشهادات: {row.citedBy}
                      </span>
                    ) : null}
                  </div>
                </article>
              ))}
              {!filteredUnified.length ? (
                <p className="text-sm text-slate-500 py-6 text-center">
                  لا توجد بحوث للعرض حالياً.
                </p>
              ) : null}
            </div>
          </section>
        </TabsContent>

        <TabsContent value="orcid" className="mt-4 space-y-4 sm:space-y-5 outline-none min-w-0">
          {orcidView ? (
            <>
              <SourceToolbar
                view={orcidView}
                refreshing={refreshing === "ORCID"}
                onRefresh={() => void onRefresh("ORCID")}
              />
              {orcidView.status === "MISSING_LINK" ? (
                <MissingLinkNotice
                  sourceLabel="ORCID"
                  invalid={orcidView.errorCode?.startsWith("INVALID_")}
                />
              ) : orcidPayload ? (
                <>
                  <section className="rounded-xl border border-emerald-200/60 bg-gradient-to-br from-emerald-50/80 via-white to-lime-50/40 p-4 sm:p-5 shadow-sm space-y-4">
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h2 className="text-sm font-semibold text-slate-900">
                          ملف الأعمال في ORCID
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          سجل هويّة الباحث والأعمال الموثّقة (بدون مؤشرات استشهاد)
                        </p>
                      </div>
                      <p
                        className="text-sm font-mono font-medium text-emerald-800 truncate"
                        dir="ltr"
                      >
                        {orcidPayload.externalId}
                      </p>
                    </div>

                    <div className="overflow-x-auto rounded-xl border border-emerald-100 bg-white/80">
                      <table className="w-full min-w-[480px] text-sm">
                        <thead>
                          <tr className="border-b border-emerald-100 bg-emerald-50/60 text-slate-600">
                            <th className="px-3 py-2.5 text-right font-medium">
                              البند
                            </th>
                            <th className="px-3 py-2.5 text-center font-medium w-28">
                              القيمة
                            </th>
                            <th className="px-3 py-2.5 text-right font-medium">
                              ملاحظة
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr className="border-b border-slate-100">
                            <td className="px-3 py-2.5 font-medium text-slate-800">
                              مجموعات الأعمال في ORCID
                            </td>
                            <td className="px-3 py-2.5 text-center text-lg font-semibold tabular-nums text-emerald-950">
                              {orcidStats.reported}
                            </td>
                            <td className="px-3 py-2.5 text-xs text-slate-500">
                              العدد الكلي لمجموعات Works
                            </td>
                          </tr>
                          <tr className="border-b border-slate-100 last:border-0">
                            <td className="px-3 py-2.5 font-medium text-slate-800">
                              الأعمال المسترجعة للمنصة
                            </td>
                            <td className="px-3 py-2.5 text-center text-lg font-semibold tabular-nums text-emerald-950">
                              {orcidStats.total}
                            </td>
                            <td className="px-3 py-2.5 text-xs text-slate-500">
                              {orcidStats.incomplete
                                ? `ناقص ${orcidStats.reported - orcidStats.total} مجموعة بلا عنوان صالح`
                                : "تم جلب كل المجموعات القابلة للعرض"}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    {orcidStats.incomplete ? (
                      <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                        ORCID يُبلغ عن {orcidStats.reported} مجموعة أعمال، بينما
                        استُرجع {orcidStats.total} بسجل صالح للعرض. حدّث المصدر بعد
                        إكمال العناوين في ORCID إن لزم.
                      </p>
                    ) : null}
                  </section>

                  <section className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
                    <StatCard
                      label="الأعمال المسترجعة"
                      value={orcidStats.total}
                      hint={
                        orcidStats.reported !== orcidStats.total
                          ? `من ${orcidStats.reported} مجموعة في ORCID`
                          : "من سجل Works"
                      }
                      icon={BookOpen}
                      tone="emerald"
                    />
                    <StatCard
                      label="مدى سنوات النشر"
                      value={
                        orcidStats.minYear != null && orcidStats.maxYear != null
                          ? `${orcidStats.minYear}–${orcidStats.maxYear}`
                          : orcidStats.yearCount || "—"
                      }
                      hint={
                        orcidStats.unknownYear
                          ? `${orcidStats.yearCount} سنة · ${orcidStats.unknownYear} بدون سنة`
                          : `${orcidStats.yearCount} سنة نشطة`
                      }
                      icon={CalendarDays}
                      tone="teal"
                    />
                    <StatCard
                      label="تغطية DOI"
                      value={orcidStats.withDoi}
                      hint={`${orcidStats.doiPct}% من القائمة`}
                      icon={Hash}
                      tone="lime"
                    />
                    <StatCard
                      label="بمجلة / وعاء"
                      value={orcidStats.withJournal}
                      hint={`${orcidStats.journalPct}% · ISSN ${orcidStats.withIssn}`}
                      icon={Newspaper}
                      tone="cyan"
                    />
                    <StatCard
                      label="أنواع الأعمال"
                      value={orcidStats.typeCount || "—"}
                      hint={
                        orcidStats.typeEntries[0]
                          ? `الأكثر: ${formatOrcidType(orcidStats.typeEntries[0][0])} (${orcidStats.typeEntries[0][1]})`
                          : "Journal article / أخرى"
                      }
                      icon={Layers}
                      tone="emerald"
                    />
                    <StatCard
                      label="روابط ومشاركون"
                      value={`${orcidStats.withUrl}/${orcidStats.withContributors}`}
                      hint={`رابط ${orcidStats.withUrl} · مشاركون ${orcidStats.withContributors} · EID ${orcidStats.withEid}`}
                      icon={ExternalLink}
                      tone="slate"
                    />
                  </section>

                  {orcidStats.typeEntries.length > 0 ? (
                    <section className="rounded-xl border border-emerald-100 bg-white p-3.5 sm:p-4 shadow-sm space-y-2.5">
                      <p className="text-xs font-medium text-slate-600">
                        توزيع أنواع الأعمال
                      </p>
                      <div className="flex flex-wrap gap-1.5" dir="ltr">
                        {orcidStats.typeEntries.map(([type, count]) => (
                          <span
                            key={type}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200/80 bg-emerald-50/70 px-2.5 py-1 text-xs text-emerald-900"
                          >
                            {formatOrcidType(type)}
                            <span className="rounded-md bg-white px-1.5 py-0.5 tabular-nums text-xs border border-emerald-100">
                              {count}
                            </span>
                          </span>
                        ))}
                      </div>
                    </section>
                  ) : null}

                  {orcidStats.yearEntries.length > 0 ||
                  orcidStats.unknownYear > 0 ? (
                    <section className="rounded-xl border border-emerald-100 bg-white p-3.5 sm:p-4 shadow-sm space-y-2.5">
                      <p className="text-xs font-medium text-slate-600">
                        توزيع الأعمال حسب السنة
                      </p>
                      <div className={yearChipScrollClass}>
                        <button
                          type="button"
                          onClick={() => setYearFilter("all")}
                          className={cn(
                            "shrink-0 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition",
                            yearFilter === "all"
                              ? "border-emerald-600 bg-emerald-600 text-white shadow-sm"
                              : "border-emerald-200/80 bg-white text-emerald-900 hover:bg-emerald-50"
                          )}
                        >
                          الكل
                          <span
                            className={cn(
                              "rounded-md px-1.5 py-0.5 tabular-nums text-xs",
                              yearFilter === "all"
                                ? "bg-white/20 text-white"
                                : "bg-emerald-100 text-emerald-800"
                            )}
                          >
                            {orcidStats.total}
                          </span>
                        </button>
                        {orcidStats.yearEntries.map(([year, count]) => {
                          const active = yearFilter === String(year);
                          return (
                            <button
                              key={year}
                              type="button"
                              onClick={() =>
                                setYearFilter(active ? "all" : String(year))
                              }
                              className={cn(
                                "shrink-0 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition",
                                active
                                  ? "border-emerald-600 bg-emerald-600 text-white shadow-sm"
                                  : "border-emerald-200/80 bg-white text-emerald-900 hover:bg-emerald-50"
                              )}
                            >
                              <span
                                className="font-semibold tabular-nums"
                                dir="ltr"
                              >
                                {year}
                              </span>
                              <span
                                className={cn(
                                  "rounded-md px-1.5 py-0.5 tabular-nums text-xs",
                                  active
                                    ? "bg-white/20 text-white"
                                    : "bg-emerald-100 text-emerald-800"
                                )}
                              >
                                {count}
                              </span>
                            </button>
                          );
                        })}
                        {orcidStats.unknownYear > 0 ? (
                          <button
                            type="button"
                            onClick={() =>
                              setYearFilter(
                                yearFilter === "unknown" ? "all" : "unknown"
                              )
                            }
                            className={cn(
                              "shrink-0 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs",
                              yearFilter === "unknown"
                                ? "border-amber-400 bg-amber-500 text-white"
                                : "border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100/80"
                            )}
                          >
                            بدون سنة
                            <span
                              className={cn(
                                "rounded-md px-1.5 py-0.5 tabular-nums text-xs",
                                yearFilter === "unknown"
                                  ? "bg-white/20 text-white"
                                  : "bg-amber-100 text-amber-800"
                              )}
                            >
                              {orcidStats.unknownYear}
                            </span>
                          </button>
                        ) : null}
                      </div>
                    </section>
                  ) : null}

                  <section className="rounded-xl border border-emerald-100 bg-white shadow-sm p-4 sm:p-5 space-y-4 min-w-0">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">
                        قائمة الأعمال
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {orcidStats.total} عمل
                        {orcidStats.withDoi > 0
                          ? ` · ${orcidStats.withDoi} بـ DOI`
                          : ""}
                        {orcidStats.incomplete
                          ? ` · ${orcidStats.reported} مجموعة في ORCID`
                          : ""}
                      </p>
                    </div>

                    <div className="flex flex-col gap-2 sm:gap-2 lg:flex-row lg:items-center">
                      <div className="relative w-full min-w-0 lg:flex-1">
                        <Search className="absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                        <Input
                          value={q}
                          onChange={(e) => setQ(e.target.value)}
                          placeholder="بحث في العنوان أو DOI أو المؤلفين أو المجلة…"
                          className="h-11 sm:h-10 pr-9 border-slate-200 touch-manipulation"
                        />
                      </div>

                      <div className="sm:hidden">
                        <select
                          className="h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs touch-manipulation"
                          value={yearFilter}
                          onChange={(e) => setYearFilter(e.target.value)}
                        >
                          <option value="all">كل السنوات</option>
                          {orcidStats.years.map((y) => (
                            <option key={y} value={String(y)}>
                              {y} (
                              {orcidStats.yearEntries.find(
                                ([yy]) => yy === y
                              )?.[1] ?? 0}
                              )
                            </option>
                          ))}
                          {orcidStats.unknownYear > 0 ? (
                            <option value="unknown">
                              بدون سنة ({orcidStats.unknownYear})
                            </option>
                          ) : null}
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-2 sm:hidden">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-10 gap-1.5 border-slate-200 rounded-lg touch-manipulation"
                          onClick={() =>
                            setYearSort((s) => (s === "desc" ? "asc" : "desc"))
                          }
                        >
                          <ArrowDownUp className="h-3.5 w-3.5" />
                          {yearSort === "desc" ? "تنازلي" : "تصاعدي"}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-10 gap-1.5 border-emerald-200 bg-emerald-50/60 text-emerald-900 hover:bg-emerald-50 rounded-lg touch-manipulation"
                          onClick={exportExcel}
                          disabled={!filteredWorks.length}
                        >
                          <Download className="h-3.5 w-3.5" />
                          Excel
                        </Button>
                      </div>

                      <div className="hidden sm:flex sm:flex-row sm:flex-wrap sm:items-center sm:gap-2">
                        <select
                          className={mobileSelectClass}
                          value={yearFilter}
                          onChange={(e) => setYearFilter(e.target.value)}
                        >
                          <option value="all">كل السنوات</option>
                          {orcidStats.years.map((y) => (
                            <option key={y} value={String(y)}>
                              {y} (
                              {orcidStats.yearEntries.find(
                                ([yy]) => yy === y
                              )?.[1] ?? 0}
                              )
                            </option>
                          ))}
                          {orcidStats.unknownYear > 0 ? (
                            <option value="unknown">
                              بدون سنة ({orcidStats.unknownYear})
                            </option>
                          ) : null}
                        </select>
                        <Button
                          variant="outline"
                          size="sm"
                          className={cn(
                            "gap-1.5 border-slate-200",
                            mobileBtnClass
                          )}
                          onClick={() =>
                            setYearSort((s) => (s === "desc" ? "asc" : "desc"))
                          }
                        >
                          <ArrowDownUp className="h-3.5 w-3.5" />
                          {yearSort === "desc" ? "تنازلي" : "تصاعدي"}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className={cn(
                            "gap-1.5 border-slate-200",
                            mobileBtnClass
                          )}
                          onClick={exportExcel}
                          disabled={!filteredWorks.length}
                        >
                          <Download className="h-3.5 w-3.5" />
                          Excel
                        </Button>
                      </div>
                    </div>

                    <p className="text-xs text-slate-500">
                      عرض{" "}
                      <span className="font-semibold tabular-nums text-slate-800">
                        {filteredWorks.length}
                      </span>{" "}
                      من{" "}
                      <span className="font-semibold tabular-nums text-slate-800">
                        {orcidStats.total}
                      </span>
                    </p>

                    <div className="hidden md:block overflow-x-auto rounded-xl border border-emerald-100">
                      <table className="w-full min-w-[960px] text-sm">
                        <thead className="bg-emerald-50/70 text-emerald-950">
                          <tr className="border-b border-emerald-100">
                            <th className="px-3 py-2.5 text-right font-medium w-10">
                              #
                            </th>
                            <th className="px-3 py-2.5 text-right font-medium">
                              العنوان
                            </th>
                            <th className="px-3 py-2.5 text-right font-medium w-20">
                              السنة
                            </th>
                            <th className="px-3 py-2.5 text-right font-medium min-w-[150px]">
                              المجلة / الوعاء
                            </th>
                            <th className="px-3 py-2.5 text-right font-medium w-28">
                              النوع
                            </th>
                            <th className="px-3 py-2.5 text-right font-medium min-w-[140px]">
                              المعرفات
                            </th>
                            <th className="px-3 py-2.5 text-right font-medium min-w-[140px]">
                              المشاركون
                            </th>
                            <th className="px-3 py-2.5 text-center font-medium w-14">
                              رابط
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredWorks.map((w, idx) => (
                            <tr
                              key={`${w.putCode ?? w.doi ?? w.title}-${idx}`}
                              className="border-b border-emerald-50/80 align-top hover:bg-emerald-50/40"
                            >
                              <td className="px-3 py-3 tabular-nums text-emerald-600/60">
                                {idx + 1}
                              </td>
                              <td className="px-3 py-3">
                                <p
                                  className="font-medium text-slate-900 leading-snug"
                                  dir="ltr"
                                >
                                  {w.url ? (
                                    <a
                                      href={w.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="hover:text-emerald-800 hover:underline"
                                    >
                                      {w.title}
                                    </a>
                                  ) : (
                                    w.title
                                  )}
                                </p>
                                {w.publicationDate ? (
                                  <p
                                    className="mt-1 text-xs text-emerald-700/60"
                                    dir="ltr"
                                  >
                                    {w.publicationDate}
                                  </p>
                                ) : null}
                              </td>
                              <td className="px-3 py-3" dir="ltr">
                                <span className="inline-flex rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-semibold tabular-nums text-emerald-800 border border-emerald-100">
                                  {cellText(w.year)}
                                </span>
                              </td>
                              <td className="px-3 py-3 text-xs text-slate-600 max-w-[180px]">
                                <span className="line-clamp-2" dir="ltr">
                                  {cellText(w.journal)}
                                </span>
                              </td>
                              <td className="px-3 py-3" dir="ltr">
                                <span className="inline-flex rounded-md border border-teal-100 bg-teal-50/80 px-2 py-0.5 text-xs text-teal-900">
                                  {formatOrcidType(w.type)}
                                </span>
                              </td>
                              <td
                                className="px-3 py-3 text-xs space-y-0.5"
                                dir="ltr"
                              >
                                <p className="text-emerald-800">
                                  {w.doi ? `DOI: ${w.doi}` : "DOI: —"}
                                </p>
                                {w.eid ? (
                                  <p className="text-lime-800">EID: {w.eid}</p>
                                ) : null}
                                {w.issn ? (
                                  <p className="text-cyan-800">ISSN: {w.issn}</p>
                                ) : null}
                              </td>
                              <td className="px-3 py-3 text-xs text-slate-600 max-w-[200px]">
                                <span className="line-clamp-3" dir="ltr">
                                  {w.contributors.length
                                    ? w.contributors.join(" · ")
                                    : "—"}
                                </span>
                              </td>
                              <td className="px-3 py-3 text-center">
                                {w.url ? (
                                  <a
                                    href={w.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-emerald-700 hover:bg-emerald-100"
                                    aria-label="فتح المنشور"
                                  >
                                    <ExternalLink className="h-3.5 w-3.5" />
                                  </a>
                                ) : (
                                  <span className="text-slate-300">—</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {!filteredWorks.length ? (
                        <p className="text-sm text-slate-500 py-8 text-center">
                          لا توجد منشورات مطابقة للفلاتر الحالية
                          {orcidView.status !== "READY"
                            ? " — حدّث المصدر أو تحقق من الرابط."
                            : "."}
                        </p>
                      ) : null}
                    </div>

                    <div className="md:hidden space-y-3">
                      {filteredWorks.map((w, idx) => (
                        <OrcidWorkMobileCard
                          key={`${w.putCode ?? w.doi ?? w.title}-m-${idx}`}
                          work={w}
                          index={idx + 1}
                        />
                      ))}
                      {!filteredWorks.length ? (
                        <p className="text-sm text-slate-500 py-6 text-center">
                          لا توجد منشورات مطابقة للفلاتر الحالية
                          {orcidView.status !== "READY"
                            ? " — حدّث المصدر أو تحقق من الرابط."
                            : "."}
                        </p>
                      ) : null}
                    </div>
                  </section>
                </>
              ) : (
                <div className={`${cardShell} p-5 text-sm text-slate-600`}>
                  لا توجد بيانات ORCID مخزّنة. اضغط تحديث بعد التأكد من الرابط.
                </div>
              )}
            </>
          ) : null}
        </TabsContent>

        <TabsContent value="scopus" className="mt-4 space-y-4 sm:space-y-5 outline-none min-w-0">
          {scopusView ? (
            <>
              <SourceToolbar
                view={scopusView}
                refreshing={refreshing === "SCOPUS"}
                onRefresh={() => void onRefresh("SCOPUS")}
              />
              {scopusView.status === "MISSING_LINK" ? (
                <MissingLinkNotice
                  sourceLabel="Scopus"
                  invalid={scopusView.errorCode?.startsWith("INVALID_")}
                />
              ) : scopusPayload ? (
                <>
                  <section className="rounded-xl border border-orange-200/60 bg-gradient-to-br from-[#fff8f1] via-white to-[#f3f7fb] p-4 sm:p-5 shadow-sm space-y-4">
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h2 className="text-sm font-semibold text-slate-900">
                          مؤشرات الملف في Scopus
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          مؤشرات رسمية على مستوى المؤلف
                          {scopusPayload.metricsSource === "author_retrieval"
                            ? " · Author Retrieval"
                            : scopusPayload.metricsSource === "screenshot_dom" ||
                                scopusPayload.metricsSource === "screenshot_ocr"
                              ? " · من صفحة Preview"
                              : ""}
                        </p>
                      </div>
                      {scopusPayload.displayName ? (
                        <p
                          className="text-sm font-medium text-slate-800 truncate max-w-full sm:max-w-[50%] text-left sm:text-right"
                          dir="ltr"
                        >
                          {scopusPayload.displayName}
                        </p>
                      ) : null}
                    </div>

                    <div className="rounded-xl border border-orange-100 bg-white/80 overflow-hidden sm:overflow-x-auto">
                      <table className="w-full table-fixed sm:table-auto sm:min-w-[480px] text-sm">
                        <thead>
                          <tr className="border-b border-orange-100 bg-orange-50/60 text-slate-600">
                            <th className="px-2 sm:px-3 py-2 sm:py-2.5 text-right font-medium w-[55%] sm:w-auto">
                              المؤشر
                            </th>
                            <th className="px-2 sm:px-3 py-2 sm:py-2.5 text-center font-medium w-[45%] sm:w-28">
                              القيمة
                            </th>
                            <th className="hidden sm:table-cell px-3 py-2.5 text-right font-medium">
                              الوصف
                            </th>
                          </tr>
                        </thead>
                        <tbody className="text-slate-800">
                          {(
                            [
                              {
                                label: "Citations",
                                ar: "الاستشهادات",
                                metric: scopusPayload.citationsCount,
                                desc: "إجمالي استشهادات المؤلف",
                              },
                              {
                                label: "Documents",
                                ar: "الوثائق",
                                metric: scopusPayload.documentsCount,
                                desc: "عدد وثائق Scopus للمؤلف",
                              },
                              {
                                label: "h-index",
                                ar: "مؤشر h",
                                metric: scopusPayload.hIndex,
                                desc: "h-index الرسمي من Scopus",
                              },
                              {
                                label: "Citing Documents",
                                ar: "وثائق مستشهِدة",
                                metric: scopusPayload.citingDocumentsCount,
                                desc: "وثائق استشهدت بأعمال المؤلف",
                              },
                            ] as const
                          ).map((row) => (
                            <tr
                              key={row.label}
                              className="border-b border-slate-100 last:border-0"
                            >
                              <td className="px-2 sm:px-3 py-2 sm:py-2.5">
                                <p className="font-medium text-slate-800">
                                  {row.ar}
                                </p>
                                <p
                                  className="text-xs text-slate-500"
                                  dir="ltr"
                                >
                                  {row.label}
                                </p>
                              </td>
                              <td className="px-2 sm:px-3 py-2 sm:py-2.5 text-center text-base sm:text-lg font-semibold tabular-nums text-orange-950">
                                {metricValue(row.metric) ?? "—"}
                              </td>
                              <td className="hidden sm:table-cell px-3 py-2.5 text-xs text-slate-500">
                                {row.desc}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  {scopusInsights.total > 0 ? (
                    <section className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
                      <StatCard
                        label="الوثائق المسترجعة"
                        value={scopusInsights.total}
                        hint={
                          scopusInsights.reported != null
                            ? `المبلّغ في Scopus: ${scopusInsights.reported}${
                                scopusPayload.documentsTruncated
                                  ? " · عرض جزئي"
                                  : ""
                              }`
                            : scopusPayload.documentsTruncated
                              ? "عرض جزئي من القائمة"
                              : "من قائمة وثائق المؤلف"
                        }
                        icon={FileText}
                        tone="orange"
                      />
                      <StatCard
                        label="وثائق مستشهد بها"
                        value={scopusInsights.withCites}
                        hint={`${scopusInsights.citedPct}% من القائمة · بدون استشهاد ${scopusInsights.withoutCites}`}
                        icon={Quote}
                        tone="amber"
                      />
                      <StatCard
                        label="متوسط الاستشهادات"
                        value={scopusInsights.avgCites ?? "—"}
                        hint={`مجموع Cited by للقائمة: ${scopusInsights.citedSum}`}
                        icon={TrendingUp}
                        tone="orange"
                      />
                      <StatCard
                        label="مدى سنوات النشر"
                        value={
                          scopusInsights.minYear != null &&
                          scopusInsights.maxYear != null
                            ? `${scopusInsights.minYear}–${scopusInsights.maxYear}`
                            : "—"
                        }
                        hint={`${scopusInsights.yearCount} سنة نشطة في القائمة`}
                        icon={CalendarDays}
                        tone="amber"
                      />
                      <StatCard
                        label="المجلات / المصادر"
                        value={scopusInsights.journalCount}
                        hint={
                          scopusInsights.typeCount > 0
                            ? `${scopusInsights.typeCount} نوع وثيقة`
                            : "أوعية نشر مميزة"
                        }
                        icon={Newspaper}
                        tone="cyan"
                      />
                      <StatCard
                        label="تغطية DOI / EID"
                        value={`${scopusInsights.withDoi}/${scopusInsights.withEid}`}
                        hint={`DOI ${scopusInsights.doiPct}% · روابط ${scopusInsights.withUrl}`}
                        icon={Hash}
                        tone="emerald"
                      />
                    </section>
                  ) : null}

                  {scopusInsights.topCited.length > 0 ? (
                    <section className="rounded-xl border border-orange-200/50 bg-white p-4 sm:p-5 shadow-sm space-y-3">
                      <div className="flex items-center gap-2">
                        <span className="rounded-lg bg-orange-100 p-1.5 text-orange-700">
                          <Award className="h-3.5 w-3.5" />
                        </span>
                        <div>
                          <h2 className="text-sm font-semibold text-slate-900">
                            الأعلى استشهاداً
                          </h2>
                          <p className="text-xs text-slate-500">
                            أبرز الأعمال حسب Cited by في القائمة
                          </p>
                        </div>
                      </div>
                      <ol className="space-y-2.5" dir="ltr">
                        {scopusInsights.topCited.map((d, idx) => (
                          <li
                            key={`${d.eid ?? d.doi ?? d.title}-top-${idx}`}
                            className="flex gap-3 rounded-xl border border-orange-100/90 bg-gradient-to-l from-white to-orange-50/40 px-3 py-2.5"
                          >
                            <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-orange-100 text-xs font-semibold text-orange-800">
                              {idx + 1}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium text-slate-900 leading-snug">
                                {d.url ? (
                                  <a
                                    href={d.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="hover:text-orange-800 hover:underline"
                                  >
                                    {d.title}
                                  </a>
                                ) : (
                                  d.title
                                )}
                              </p>
                              <p className="mt-1 text-xs text-slate-500">
                                {[d.year, d.publicationName, d.aggregationType]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            </div>
                            <span className="shrink-0 self-start rounded-md bg-orange-600 px-2 py-1 text-xs font-semibold tabular-nums text-white">
                              {d.citedByCount ?? 0}
                            </span>
                          </li>
                        ))}
                      </ol>
                    </section>
                  ) : null}

                  {scopusYearStats.length > 0 ? (
                    <section className="rounded-xl border border-orange-100 bg-white p-3.5 sm:p-4 shadow-sm space-y-2.5">
                      <p className="text-xs font-medium text-slate-600">
                        توزيع الوثائق حسب السنة
                      </p>
                      <div className={yearChipScrollClass}>
                        <button
                          type="button"
                          onClick={() => setScopusYearFilter("all")}
                          className={cn(
                            "shrink-0 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition",
                            scopusYearFilter === "all"
                              ? "border-orange-600 bg-orange-600 text-white shadow-sm"
                              : "border-slate-200 bg-slate-50/80 text-slate-800 hover:border-orange-300 hover:bg-orange-50"
                          )}
                        >
                          الكل
                          <span
                            className={cn(
                              "rounded-md px-1.5 py-0.5 tabular-nums text-xs",
                              scopusYearFilter === "all"
                                ? "bg-white/20 text-white"
                                : "bg-white text-slate-700 border border-slate-200"
                            )}
                          >
                            {scopusInsights.total}
                          </span>
                        </button>
                        {scopusYearStats.map(([year, count]) => {
                          const active = scopusYearFilter === String(year);
                          return (
                            <button
                              key={year}
                              type="button"
                              onClick={() =>
                                setScopusYearFilter(
                                  active ? "all" : String(year)
                                )
                              }
                              className={cn(
                                "shrink-0 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition",
                                active
                                  ? "border-orange-600 bg-orange-600 text-white shadow-sm"
                                  : "border-slate-200 bg-slate-50/80 text-slate-800 hover:border-orange-300 hover:bg-orange-50"
                              )}
                            >
                              <span
                                className="font-semibold tabular-nums"
                                dir="ltr"
                              >
                                {year}
                              </span>
                              <span
                                className={cn(
                                  "rounded-md px-1.5 py-0.5 tabular-nums text-xs",
                                  active
                                    ? "bg-white/20 text-white"
                                    : "bg-white text-slate-700 border border-slate-200"
                                )}
                              >
                                {count}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  ) : null}

                  <section className="rounded-xl border border-slate-200/80 bg-white shadow-sm p-4 sm:p-5 space-y-4">
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                      <div>
                        <h2 className="text-sm font-semibold text-slate-900">
                          قائمة البحوث
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {scopusPayload.documentsRetrieved} وثيقة
                          {scopusPayload.documentsTruncated ? " · عرض جزئي" : ""}
                          {scopusInsights.withCites > 0
                            ? ` · ${scopusInsights.withCites} مستشهد بها`
                            : ""}
                        </p>
                      </div>
                    </div>

                    {scopusPayload.documentsError ? (
                      <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                        {scopusPayload.documentsError}
                      </p>
                    ) : null}

                    <div className="flex flex-col gap-2 sm:gap-2 lg:flex-row lg:items-center">
                      <div className="relative w-full min-w-0 lg:flex-1">
                        <Search className="absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                        <Input
                          value={scopusQ}
                          onChange={(e) => setScopusQ(e.target.value)}
                          placeholder="بحث في العناوين أو المجلة أو DOI…"
                          className="h-11 sm:h-10 pr-9 border-slate-200 touch-manipulation"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2 sm:hidden">
                        <select
                          className="h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs touch-manipulation"
                          value={scopusYearFilter}
                          onChange={(e) => setScopusYearFilter(e.target.value)}
                        >
                          <option value="all">كل السنوات</option>
                          {scopusYearStats.map(([y, c]) => (
                            <option key={y} value={String(y)}>
                              {y} ({c})
                            </option>
                          ))}
                        </select>
                        <select
                          className="h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs touch-manipulation"
                          value={scopusSortKey}
                          onChange={(e) =>
                            setScopusSortKey(
                              e.target.value as "year" | "citedBy"
                            )
                          }
                        >
                          <option value="citedBy">الاستشهادات</option>
                          <option value="year">السنة</option>
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-2 sm:hidden">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-10 gap-1.5 border-slate-200 rounded-lg touch-manipulation"
                          onClick={() =>
                            setScopusYearSort((s) =>
                              s === "desc" ? "asc" : "desc"
                            )
                          }
                        >
                          <ArrowDownUp className="h-3.5 w-3.5" />
                          {scopusYearSort === "desc" ? "تنازلي" : "تصاعدي"}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-10 gap-1.5 border-emerald-200 bg-emerald-50/60 text-emerald-900 hover:bg-emerald-50 rounded-lg touch-manipulation"
                          onClick={exportScopusExcel}
                          disabled={!filteredScopusDocs.length}
                        >
                          <Download className="h-3.5 w-3.5" />
                          Excel
                        </Button>
                      </div>

                      <div className="hidden sm:flex sm:flex-row sm:flex-wrap sm:items-center sm:gap-2">
                        <select
                          className={mobileSelectClass}
                          value={scopusYearFilter}
                          onChange={(e) => setScopusYearFilter(e.target.value)}
                        >
                          <option value="all">كل السنوات</option>
                          {scopusYearStats.map(([y, c]) => (
                            <option key={y} value={String(y)}>
                              {y} ({c})
                            </option>
                          ))}
                        </select>
                        <select
                          className={mobileSelectClass}
                          value={scopusSortKey}
                          onChange={(e) =>
                            setScopusSortKey(
                              e.target.value as "year" | "citedBy"
                            )
                          }
                        >
                          <option value="citedBy">ترتيب: الاستشهادات</option>
                          <option value="year">ترتيب: السنة</option>
                        </select>
                        <Button
                          variant="outline"
                          size="sm"
                          className={cn(
                            "gap-1.5 border-slate-200",
                            mobileBtnClass
                          )}
                          onClick={() =>
                            setScopusYearSort((s) =>
                              s === "desc" ? "asc" : "desc"
                            )
                          }
                        >
                          <ArrowDownUp className="h-3.5 w-3.5" />
                          {scopusYearSort === "desc" ? "تنازلي" : "تصاعدي"}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className={cn(
                            "gap-1.5 border-slate-200",
                            mobileBtnClass
                          )}
                          onClick={exportScopusExcel}
                          disabled={!filteredScopusDocs.length}
                        >
                          <Download className="h-3.5 w-3.5" />
                          Excel
                        </Button>
                      </div>
                    </div>

                    <p className="text-xs text-slate-500">
                      عرض{" "}
                      <span className="font-semibold tabular-nums text-slate-800">
                        {filteredScopusDocs.length}
                      </span>{" "}
                      من{" "}
                      <span className="font-semibold tabular-nums text-slate-800">
                        {scopusPayload.documentsRetrieved}
                      </span>
                    </p>

                    <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full min-w-[960px] text-sm">
                        <thead className="bg-orange-50/70 text-slate-700">
                          <tr className="border-b border-slate-200">
                            <th className="px-3 py-2.5 text-right font-medium w-10">
                              #
                            </th>
                            <th className="px-3 py-2.5 text-right font-medium">
                              العنوان
                            </th>
                            <th className="px-3 py-2.5 text-right font-medium w-20">
                              السنة
                            </th>
                            <th className="px-3 py-2.5 text-right font-medium min-w-[160px]">
                              المجلة / المصدر
                            </th>
                            <th className="px-3 py-2.5 text-right font-medium w-24">
                              الاستشهادات
                            </th>
                            <th className="px-3 py-2.5 text-right font-medium min-w-[140px]">
                              DOI / EID
                            </th>
                            <th className="px-3 py-2.5 text-center font-medium w-14">
                              رابط
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredScopusDocs.map((d, idx) => {
                            const cites = d.citedByCount ?? 0;
                            return (
                              <tr
                                key={`${d.eid ?? d.doi ?? d.title}-${idx}`}
                                className="border-b border-slate-100 align-top hover:bg-orange-50/30"
                              >
                                <td className="px-3 py-3 tabular-nums text-slate-500">
                                  {idx + 1}
                                </td>
                                <td className="px-3 py-3">
                                  <p
                                    className="font-medium text-slate-900 leading-snug"
                                    dir="ltr"
                                  >
                                    {d.url ? (
                                      <a
                                        href={d.url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="hover:text-orange-800 hover:underline"
                                      >
                                        {d.title}
                                      </a>
                                    ) : (
                                      d.title
                                    )}
                                  </p>
                                  {d.aggregationType ? (
                                    <p
                                      className="mt-1 text-xs text-slate-500"
                                      dir="ltr"
                                    >
                                      {d.aggregationType}
                                    </p>
                                  ) : null}
                                </td>
                                <td className="px-3 py-3" dir="ltr">
                                  <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-800">
                                    {cellText(d.year)}
                                  </span>
                                </td>
                                <td className="px-3 py-3 text-xs text-slate-600 max-w-[200px]">
                                  <span className="line-clamp-2" dir="ltr">
                                    {cellText(d.publicationName)}
                                  </span>
                                </td>
                                <td className="px-3 py-3" dir="ltr">
                                  <span
                                    className={cn(
                                      "inline-flex min-w-[2rem] justify-center rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums",
                                      cites > 0
                                        ? "bg-orange-50 text-orange-900 border border-orange-100"
                                        : "bg-slate-50 text-slate-500 border border-slate-100"
                                    )}
                                  >
                                    {cites}
                                  </span>
                                </td>
                                <td className="px-3 py-3 text-xs space-y-0.5" dir="ltr">
                                  <p className="text-slate-700">
                                    {d.doi ? `DOI: ${d.doi}` : "DOI: —"}
                                  </p>
                                  {d.eid ? (
                                    <p className="text-slate-500">EID: {d.eid}</p>
                                  ) : null}
                                </td>
                                <td className="px-3 py-3 text-center">
                                  {d.url ? (
                                    <a
                                      href={d.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-orange-700 hover:bg-orange-100"
                                      aria-label="فتح الوثيقة"
                                    >
                                      <ExternalLink className="h-3.5 w-3.5" />
                                    </a>
                                  ) : (
                                    <span className="text-slate-300">—</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                      {!filteredScopusDocs.length ? (
                        <p className="text-sm text-slate-500 py-8 text-center">
                          {scopusPayload.documentsError ||
                            "لا توجد وثائق مطابقة للفلاتر الحالية."}
                        </p>
                      ) : null}
                    </div>

                    <div className="md:hidden space-y-3">
                      {filteredScopusDocs.map((d, idx) => (
                        <ScopusDocMobileCard
                          key={`${d.eid ?? d.doi ?? d.title}-m-${idx}`}
                          doc={d}
                          index={idx + 1}
                        />
                      ))}
                      {!filteredScopusDocs.length ? (
                        <p className="text-sm text-slate-500 py-6 text-center">
                          {scopusPayload.documentsError ||
                            "لا توجد وثائق للعرض حالياً."}
                        </p>
                      ) : null}
                    </div>
                  </section>
                </>
              ) : (
                <div className={`${cardShell} p-5 text-sm text-slate-600`}>
                  لا توجد بيانات Scopus مخزّنة. اضغط تحديث بعد التأكد من الرابط.
                </div>
              )}
            </>
          ) : null}
        </TabsContent>

        <TabsContent value="scholar" className="mt-4 space-y-4 sm:space-y-5 outline-none min-w-0">
          {gsView ? (
            <>
              <SourceToolbar
                view={gsView}
                refreshing={refreshing === "GOOGLE_SCHOLAR"}
                onRefresh={() => void onRefresh("GOOGLE_SCHOLAR")}
              />
              <ScholarResearcherVerify
                active={
                  gsView.errorCode === "SCHOLAR_VERIFY_REQUIRED" ||
                  Boolean(gsView.syncing) ||
                  refreshing === "GOOGLE_SCHOLAR"
                }
                onCompleted={() => {
                  void load();
                }}
              />
              {gsView.status === "MISSING_LINK" ? (
                <MissingLinkNotice
                  sourceLabel="Google Scholar"
                  invalid={gsView.errorCode?.startsWith("INVALID_")}
                />
              ) : gsPayload ? (
                <>
                  <section className="rounded-xl border border-sky-200/60 bg-gradient-to-br from-[#f0f9ff] via-white to-[#eff6ff] p-4 sm:p-5 shadow-sm space-y-4">
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h2 className="text-sm font-semibold text-slate-900">
                          مؤشرات الملف في Google Scholar
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          مؤشرات رسمية من صفحة Citations (الإجمالي والحديث)
                        </p>
                      </div>
                      <div className="min-w-0 text-left sm:text-right" dir="ltr">
                        {gsPayload.displayName ? (
                          <p className="text-sm font-medium text-slate-800 truncate">
                            {gsPayload.displayName}
                          </p>
                        ) : null}
                        {gsPayload.affiliation ? (
                          <p className="text-xs text-slate-500 truncate">
                            {gsPayload.affiliation}
                          </p>
                        ) : null}
                        {gsPayload.verifiedEmail ? (
                          <p
                            className="text-xs text-emerald-700 truncate"
                            dir="ltr"
                          >
                            Verified email at {gsPayload.verifiedEmail}
                          </p>
                        ) : (
                          <p className="text-xs text-amber-700">
                            البريد غير موثّق على الملف
                          </p>
                        )}
                      </div>
                    </div>
                    {gsPayload.interests.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5" dir="ltr">
                        {[...new Set(gsPayload.interests)].map((tag, i) => (
                          <span
                            key={`${tag}-${i}`}
                            className="rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-xs text-sky-900"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    ) : null}

                    <div className="rounded-xl border border-sky-100 bg-white/80 overflow-hidden sm:overflow-x-auto">
                      <table
                        className="w-full table-fixed sm:table-auto sm:min-w-[420px] text-sm"
                        dir="ltr"
                      >
                        <thead>
                          <tr className="border-b border-sky-100 bg-sky-50/60 text-slate-600">
                            <th className="px-2 sm:px-3 py-2 sm:py-2.5 text-start font-medium w-[36%]">
                              المؤشر
                            </th>
                            <th className="px-2 sm:px-3 py-2 sm:py-2.5 text-center font-medium w-[32%] sm:w-28">
                              All
                            </th>
                            <th className="px-2 sm:px-3 py-2 sm:py-2.5 text-center font-medium w-[32%] sm:w-28">
                              <span className="sm:hidden">Recent</span>
                              <span className="hidden sm:inline">Since recent</span>
                            </th>
                          </tr>
                        </thead>
                        <tbody className="text-slate-800">
                          {(
                            [
                              {
                                label: "Citations",
                                all: gsPayload.citationsAll,
                                recent: gsPayload.citationsRecent,
                              },
                              {
                                label: "h-index",
                                all: gsPayload.hIndexAll,
                                recent: gsPayload.hIndexRecent,
                              },
                              {
                                label: "i10-index",
                                all: gsPayload.i10IndexAll,
                                recent: gsPayload.i10IndexRecent,
                              },
                            ] as const
                          ).map((row) => (
                            <tr
                              key={row.label}
                              className="border-b border-slate-100 last:border-0"
                            >
                              <td className="px-2 sm:px-3 py-2 sm:py-2.5 font-medium text-slate-700">
                                {row.label}
                              </td>
                              <td className="px-2 sm:px-3 py-2 sm:py-2.5 text-center text-base sm:text-lg font-semibold tabular-nums text-sky-950">
                                {metricValue(row.all) ?? "—"}
                              </td>
                              <td className="px-2 sm:px-3 py-2 sm:py-2.5 text-center text-base sm:text-lg font-semibold tabular-nums text-slate-700">
                                {metricValue(row.recent) ?? "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  <section className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
                    <StatCard
                      label="المنشورات المسترجعة"
                      value={gsInsights.total || "—"}
                      hint={
                        gsPayload.publicationsTruncated
                          ? "عرض جزئي من الملف"
                          : "من قائمة Citations"
                      }
                      icon={FileText}
                      tone="cyan"
                    />
                    <StatCard
                      label="منشورات مستشهد بها"
                      value={gsInsights.withCites || "—"}
                      hint={`${gsInsights.citedPct}% من القائمة · بدون استشهاد ${gsInsights.withoutCites}`}
                      icon={Quote}
                      tone="teal"
                    />
                    <StatCard
                      label="متوسط الاستشهادات"
                      value={gsInsights.avgCites ?? "—"}
                      hint={
                        gsInsights.citesSum > 0
                          ? `مجموع من القائمة: ${gsInsights.citesSum}`
                          : "حسب المنشورات المعروضة"
                      }
                      icon={TrendingUp}
                      tone="emerald"
                    />
                    <StatCard
                      label="مدى سنوات النشر"
                      value={
                        gsInsights.minYear != null && gsInsights.maxYear != null
                          ? `${gsInsights.minYear}–${gsInsights.maxYear}`
                          : "—"
                      }
                      hint={`${gsInsights.yearCount} سنة نشطة في القائمة`}
                      icon={CalendarDays}
                      tone="amber"
                    />
                    <StatCard
                      label="أعلى استشهاد لمنشور"
                      value={
                        gsInsights.topCited[0]?.citedBy != null
                          ? gsInsights.topCited[0].citedBy
                          : "—"
                      }
                      hint={
                        gsInsights.topCited[0]
                          ? gsInsights.topCited[0].title.slice(0, 48) +
                            (gsInsights.topCited[0].title.length > 48 ? "…" : "")
                          : "لا يوجد منشور مستشهد به"
                      }
                      icon={Award}
                      tone="orange"
                    />
                    <StatCard
                      label="روابط متاحة"
                      value={gsInsights.withUrl || "—"}
                      hint={`من ${gsInsights.total || 0} منشور`}
                      icon={ExternalLink}
                      tone="slate"
                    />
                  </section>

                  {gsInsights.topCited.length > 0 ? (
                    <section className="rounded-xl border border-sky-200/50 bg-white p-4 sm:p-5 shadow-sm space-y-3">
                      <div className="flex items-center gap-2">
                        <span className="rounded-lg bg-sky-100 p-1.5 text-sky-800">
                          <Award className="h-3.5 w-3.5" />
                        </span>
                        <div>
                          <h2 className="text-sm font-semibold text-slate-900">
                            أعلى المنشورات استشهاداً
                          </h2>
                          <p className="text-xs text-slate-500">
                            أبرز 3 أعمال حسب Cited by
                          </p>
                        </div>
                      </div>
                      <ol className="space-y-2.5" dir="ltr">
                        {gsInsights.topCited.map((pub, i) => (
                          <li
                            key={`${pub.title}-${i}`}
                            className="flex gap-3 rounded-xl border border-slate-100 bg-slate-50/50 px-3 py-2.5"
                          >
                            <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-100 text-xs font-semibold text-sky-800">
                              {i + 1}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium text-slate-900 leading-snug">
                                {pub.url ? (
                                  <a
                                    href={pub.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="hover:text-sky-800 hover:underline"
                                  >
                                    {pub.title}
                                  </a>
                                ) : (
                                  pub.title
                                )}
                              </p>
                              <p className="mt-1 text-xs text-slate-500">
                                {[pub.year, pub.venue].filter(Boolean).join(" · ")}
                              </p>
                            </div>
                            <span className="shrink-0 self-start rounded-md bg-sky-50 px-2 py-1 text-xs font-semibold tabular-nums text-sky-900 border border-sky-100">
                              {pub.citedBy ?? 0}
                            </span>
                          </li>
                        ))}
                      </ol>
                    </section>
                  ) : null}

                  {gsYearChart.entries.length > 0 ? (
                    <section className="rounded-xl border border-sky-200/50 bg-white p-4 sm:p-5 shadow-sm space-y-3">
                      <div className="flex items-center gap-2">
                        <span className="rounded-lg bg-sky-100 p-1.5 text-sky-800">
                          <BarChart3 className="h-3.5 w-3.5" />
                        </span>
                        <div>
                          <h2 className="text-sm font-semibold text-slate-900">
                            الاستشهادات حسب السنة
                          </h2>
                          <p className="text-xs text-slate-500">
                            منحنى Citations من ملف Google Scholar
                          </p>
                        </div>
                      </div>
                      <div className="overflow-x-auto -mx-1 px-1 [scrollbar-width:thin]">
                        <div
                          className="flex items-end gap-1.5 sm:gap-2 h-40 pt-2 min-w-max"
                          dir="ltr"
                        >
                          {gsYearChart.entries.map((e) => (
                            <div
                              key={e.year}
                              className="w-7 shrink-0 flex flex-col items-center justify-end h-full gap-1"
                              title={`${e.year}: ${e.count}`}
                            >
                              <span className="text-xs tabular-nums text-slate-500">
                                {e.count}
                              </span>
                              <div
                                className="w-full rounded-t-md bg-gradient-to-t from-sky-600 to-sky-400"
                                style={{
                                  height: `${Math.max(
                                    8,
                                    Math.round((e.count / gsYearChart.max) * 100)
                                  )}%`,
                                }}
                              />
                              <span className="text-xs tabular-nums text-slate-500">
                                {e.year.slice(2)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </section>
                  ) : null}

                  {gsYearStats.length > 0 ? (
                    <section className="rounded-xl border border-sky-100 bg-white p-3.5 sm:p-4 shadow-sm space-y-2.5">
                      <p className="text-xs font-medium text-slate-600">
                        توزيع المنشورات حسب السنة
                      </p>
                      <div className={yearChipScrollClass}>
                        <button
                          type="button"
                          onClick={() => setGsYearFilter("all")}
                          className={cn(
                            "shrink-0 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition",
                            gsYearFilter === "all"
                              ? "border-sky-600 bg-sky-600 text-white shadow-sm"
                              : "border-slate-200 bg-slate-50/80 text-slate-800 hover:border-sky-300 hover:bg-sky-50"
                          )}
                        >
                          الكل
                          <span
                            className={cn(
                              "rounded-md px-1.5 py-0.5 tabular-nums text-xs",
                              gsYearFilter === "all"
                                ? "bg-white/20 text-white"
                                : "bg-white text-slate-700 border border-slate-200"
                            )}
                          >
                            {gsInsights.total}
                          </span>
                        </button>
                        {gsYearStats.map(([year, count]) => {
                          const active = gsYearFilter === String(year);
                          return (
                            <button
                              key={year}
                              type="button"
                              onClick={() =>
                                setGsYearFilter(active ? "all" : String(year))
                              }
                              className={cn(
                                "shrink-0 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition",
                                active
                                  ? "border-sky-600 bg-sky-600 text-white shadow-sm"
                                  : "border-slate-200 bg-slate-50/80 text-slate-800 hover:border-sky-300 hover:bg-sky-50"
                              )}
                            >
                              <span className="font-semibold tabular-nums" dir="ltr">
                                {year}
                              </span>
                              <span
                                className={cn(
                                  "rounded-md px-1.5 py-0.5 tabular-nums text-xs",
                                  active
                                    ? "bg-white/20 text-white"
                                    : "bg-white text-slate-700 border border-slate-200"
                                )}
                              >
                                {count}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  ) : null}

                  <section className="rounded-xl border border-slate-200/80 bg-white shadow-sm p-4 sm:p-5 space-y-4">
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                      <div>
                        <h2 className="text-sm font-semibold text-slate-900">
                          قائمة المنشورات
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {gsPayload.publicationsRetrieved} منشور
                          {gsPayload.publicationsTruncated ? " · عرض جزئي" : ""}
                          {gsInsights.withCites > 0
                            ? ` · ${gsInsights.withCites} مستشهد بها`
                            : ""}
                        </p>
                      </div>
                    </div>

                    {/* هاتف: بحث / فلاتر / أزرار بأسطر منفصلة | حاسوب: صف مدمج */}
                    <div className="flex flex-col gap-2 sm:gap-2 lg:flex-row lg:items-center">
                      <div className="relative w-full min-w-0 lg:flex-1">
                        <Search className="absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                        <Input
                          value={gsQ}
                          onChange={(e) => setGsQ(e.target.value)}
                          placeholder="بحث في العناوين أو المؤلفين أو المصدر…"
                          className="h-11 sm:h-10 pr-9 border-slate-200 touch-manipulation"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2 sm:hidden">
                        <select
                          className="h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs touch-manipulation"
                          value={gsYearFilter}
                          onChange={(e) => setGsYearFilter(e.target.value)}
                        >
                          <option value="all">كل السنوات</option>
                          <option value="unknown">بدون سنة</option>
                          {gsYearStats.map(([y, c]) => (
                            <option key={y} value={String(y)}>
                              {y} ({c})
                            </option>
                          ))}
                        </select>
                        <select
                          className="h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs touch-manipulation"
                          value={gsSortKey}
                          onChange={(e) =>
                            setGsSortKey(e.target.value as "year" | "citedBy")
                          }
                        >
                          <option value="citedBy">الاستشهادات</option>
                          <option value="year">السنة</option>
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-2 sm:hidden">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-10 gap-1.5 border-slate-200 rounded-lg touch-manipulation"
                          onClick={() =>
                            setGsYearSort((s) => (s === "desc" ? "asc" : "desc"))
                          }
                        >
                          <ArrowDownUp className="h-3.5 w-3.5" />
                          {gsYearSort === "desc" ? "تنازلي" : "تصاعدي"}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-10 gap-1.5 border-emerald-200 bg-emerald-50/60 text-emerald-900 hover:bg-emerald-50 rounded-lg touch-manipulation"
                          onClick={exportGsExcel}
                          disabled={!filteredGsPubs.length}
                        >
                          <Download className="h-3.5 w-3.5" />
                          Excel
                        </Button>
                      </div>

                      <div className="hidden sm:flex sm:flex-row sm:flex-wrap sm:items-center sm:gap-2">
                        <select
                          className={mobileSelectClass}
                          value={gsYearFilter}
                          onChange={(e) => setGsYearFilter(e.target.value)}
                        >
                          <option value="all">كل السنوات</option>
                          <option value="unknown">بدون سنة</option>
                          {gsYearStats.map(([y, c]) => (
                            <option key={y} value={String(y)}>
                              {y} ({c})
                            </option>
                          ))}
                        </select>
                        <select
                          className={mobileSelectClass}
                          value={gsSortKey}
                          onChange={(e) =>
                            setGsSortKey(e.target.value as "year" | "citedBy")
                          }
                        >
                          <option value="citedBy">ترتيب: الاستشهادات</option>
                          <option value="year">ترتيب: السنة</option>
                        </select>
                        <Button
                          variant="outline"
                          size="sm"
                          className={cn("gap-1.5 border-slate-200", mobileBtnClass)}
                          onClick={() =>
                            setGsYearSort((s) => (s === "desc" ? "asc" : "desc"))
                          }
                        >
                          <ArrowDownUp className="h-3.5 w-3.5" />
                          {gsYearSort === "desc" ? "تنازلي" : "تصاعدي"}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className={cn("gap-1.5 border-slate-200", mobileBtnClass)}
                          onClick={exportGsExcel}
                          disabled={!filteredGsPubs.length}
                        >
                          <Download className="h-3.5 w-3.5" />
                          Excel
                        </Button>
                      </div>
                    </div>

                    <p className="text-xs text-slate-500">
                      عرض{" "}
                      <span className="font-semibold tabular-nums text-slate-800">
                        {filteredGsPubs.length}
                      </span>{" "}
                      من{" "}
                      <span className="font-semibold tabular-nums text-slate-800">
                        {gsPayload.publicationsRetrieved}
                      </span>
                    </p>

                    <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full min-w-[960px] text-sm">
                        <thead className="bg-sky-50/70 text-slate-700">
                          <tr className="border-b border-slate-200">
                            <th className="px-3 py-2.5 text-right font-medium w-10">
                              #
                            </th>
                            <th className="px-3 py-2.5 text-right font-medium">
                              العنوان
                            </th>
                            <th className="px-3 py-2.5 text-right font-medium min-w-[150px]">
                              المؤلفون
                            </th>
                            <th className="px-3 py-2.5 text-right font-medium min-w-[170px]">
                              المصدر / المجلة
                            </th>
                            <th className="px-3 py-2.5 text-right font-medium w-24">
                              الاستشهادات
                            </th>
                            <th className="px-3 py-2.5 text-right font-medium w-20">
                              السنة
                            </th>
                            <th className="px-3 py-2.5 text-center font-medium w-14">
                              رابط
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredGsPubs.map((pub, idx) => {
                            const cites = pub.citedBy ?? 0;
                            return (
                              <tr
                                key={`${pub.url || pub.title}-${idx}`}
                                className="border-b border-slate-100 align-top hover:bg-sky-50/30"
                              >
                                <td className="px-3 py-3 tabular-nums text-slate-500">
                                  {idx + 1}
                                </td>
                                <td className="px-3 py-3">
                                  <p
                                    className="font-medium text-slate-900 leading-snug"
                                    dir="ltr"
                                  >
                                    {pub.url ? (
                                      <a
                                        href={pub.url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="hover:text-sky-800 hover:underline"
                                      >
                                        {pub.title}
                                      </a>
                                    ) : (
                                      pub.title
                                    )}
                                  </p>
                                </td>
                                <td className="px-3 py-3 text-xs text-slate-600 max-w-[200px]">
                                  <span className="line-clamp-2" dir="ltr">
                                    {cellText(pub.authors)}
                                  </span>
                                </td>
                                <td className="px-3 py-3 text-xs text-slate-600 max-w-[220px]">
                                  <span className="line-clamp-2" dir="ltr">
                                    {cellText(pub.venue)}
                                  </span>
                                </td>
                                <td className="px-3 py-3" dir="ltr">
                                  <span
                                    className={cn(
                                      "inline-flex min-w-[2rem] justify-center rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums",
                                      cites > 0
                                        ? "bg-sky-50 text-sky-900 border border-sky-100"
                                        : "bg-slate-50 text-slate-500 border border-slate-100"
                                    )}
                                  >
                                    {cites}
                                  </span>
                                </td>
                                <td className="px-3 py-3" dir="ltr">
                                  <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-800">
                                    {cellText(pub.year)}
                                  </span>
                                </td>
                                <td className="px-3 py-3 text-center">
                                  {pub.url ? (
                                    <a
                                      href={pub.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-sky-700 hover:bg-sky-100"
                                      aria-label="فتح المنشور"
                                    >
                                      <ExternalLink className="h-3.5 w-3.5" />
                                    </a>
                                  ) : (
                                    <span className="text-slate-300">—</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                      {!filteredGsPubs.length ? (
                        <p className="text-sm text-slate-500 py-8 text-center">
                          لا توجد منشورات مطابقة للفلاتر الحالية.
                        </p>
                      ) : null}
                    </div>

                    <div className="md:hidden space-y-3">
                      {filteredGsPubs.map((pub, idx) => (
                        <GsPubMobileCard
                          key={`${pub.url || pub.title}-m-${idx}`}
                          pub={pub}
                          index={idx + 1}
                        />
                      ))}
                      {!filteredGsPubs.length ? (
                        <p className="text-sm text-slate-500 py-6 text-center">
                          لا توجد منشورات للعرض حالياً.
                        </p>
                      ) : null}
                    </div>
                  </section>
                </>
              ) : (
                <div className={`${cardShell} p-5 text-sm text-slate-600`}>
                  لا توجد بيانات Google Scholar مخزّنة. اضغط تحديث بعد التأكد من
                  الرابط.
                </div>
              )}
            </>
          ) : null}
        </TabsContent>

      </Tabs>
    </div>
  );
}
