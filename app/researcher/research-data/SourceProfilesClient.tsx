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
  ResearchGateItem,
  ResearchGatePayload,
  ScopusDocumentRecord,
  ScopusPayload,
  SourceProfileView,
} from "@/lib/research/sourceProfiles/types";
import { cn } from "@/lib/utils";

type UnifiedSourceLabel =
  | "ORCID"
  | "SCOPUS"
  | "RESEARCHGATE"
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
  RESEARCHGATE: {
    label: "RG",
    className: "border-teal-200 bg-teal-50 text-teal-900",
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

function normalizeTitleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff]+/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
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
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:shrink-0 w-full sm:w-auto">
        {view.profileUrl || (view.payload && "profileUrl" in view.payload) ? (
          <Button
            asChild
            variant="outline"
            size="sm"
            className={cn("gap-1.5", mobileBtnClass)}
          >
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
          className={cn("gap-1.5", mobileBtnClass)}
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
        <p className="text-[11px] sm:text-xs font-medium text-slate-500 leading-snug break-words min-w-0">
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
        <p className="mt-1.5 text-[11px] text-slate-400 leading-snug line-clamp-2 break-words">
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
  return (
    <article className="rounded-xl border border-sky-100 bg-gradient-to-l from-white to-sky-50/40 p-3.5 space-y-2.5 shadow-sm border-r-4 border-r-sky-500 min-w-0 overflow-hidden">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] tabular-nums text-sky-600/70">#{index}</span>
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
        <p className="text-[11px] text-slate-500 leading-relaxed break-words min-w-0" dir="ltr">
          {pub.venue}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-1.5 text-[11px]">
        {pub.citedBy != null ? (
          <span
            className="rounded-md border border-sky-200/70 bg-sky-50 px-1.5 py-0.5 text-sky-900"
            dir="ltr"
          >
            Cited by: {pub.citedBy}
          </span>
        ) : null}
      </div>
    </article>
  );
}

function RgItemMobileCard({
  item,
  index,
}: {
  item: ResearchGateItem;
  index: number;
}) {
  return (
    <article className="rounded-xl border border-teal-100 bg-gradient-to-l from-white to-teal-50/35 p-3.5 space-y-2.5 shadow-sm border-r-4 border-r-teal-500 min-w-0 overflow-hidden">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] tabular-nums text-teal-600/70">#{index}</span>
        <span
          className="rounded-md bg-teal-100/80 px-2 py-0.5 text-xs font-semibold tabular-nums text-teal-900"
          dir="ltr"
        >
          {item.publicationDate || cellText(item.year)}
        </span>
      </div>
      <h3 className="font-medium text-slate-900 leading-snug text-[15px] break-words min-w-0" dir="ltr">
        {item.url ? (
          <a
            href={item.url}
            target="_blank"
            rel="noreferrer"
            className="hover:text-teal-800 hover:underline"
          >
            {item.title}
          </a>
        ) : (
          item.title
        )}
      </h3>
      {item.description ? (
        <p className="text-xs text-slate-600 leading-relaxed line-clamp-3 break-words min-w-0" dir="ltr">
          {item.description}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-1.5 text-[11px]">
        {item.type ? (
          <span
            className="rounded-md border border-cyan-200/70 bg-cyan-50 px-1.5 py-0.5 text-cyan-900"
            dir="ltr"
          >
            {item.type}
          </span>
        ) : null}
        {item.reads != null ? (
          <span
            className="rounded-md border border-teal-200/70 bg-teal-50 px-1.5 py-0.5 text-teal-900"
            dir="ltr"
          >
            Reads: {item.reads}
          </span>
        ) : null}
        {item.citations != null ? (
          <span
            className="rounded-md border border-emerald-200/70 bg-emerald-50 px-1.5 py-0.5 text-emerald-900"
            dir="ltr"
          >
            Citations: {item.citations}
          </span>
        ) : null}
      </div>
      {item.authors.length ? (
        <p className="text-[11px] text-slate-500 leading-relaxed break-words min-w-0" dir="ltr">
          {item.authors.join(" · ")}
        </p>
      ) : null}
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
    <article className="rounded-xl border border-orange-100 bg-gradient-to-l from-white to-orange-50/40 p-3.5 space-y-2 shadow-sm border-r-4 border-r-orange-400 min-w-0 overflow-hidden">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] tabular-nums text-orange-600/70">#{index}</span>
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
      <div className="flex flex-wrap gap-1.5 text-[11px]">
        {doc.aggregationType ? (
          <span className="rounded-md border border-amber-200/70 bg-amber-50 px-1.5 py-0.5 text-amber-900" dir="ltr">
            {doc.aggregationType}
          </span>
        ) : null}
        {doc.citedByCount != null ? (
          <span className="rounded-md border border-orange-200/70 bg-orange-50 px-1.5 py-0.5 text-orange-900" dir="ltr">
            Cited by: {doc.citedByCount}
          </span>
        ) : null}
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
    <article className="rounded-xl border border-emerald-100 bg-gradient-to-l from-white to-emerald-50/40 p-3.5 space-y-2 shadow-sm border-r-4 border-r-emerald-400 min-w-0 overflow-hidden">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] tabular-nums text-emerald-600/70">#{index}</span>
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
      <div className="flex flex-wrap gap-1.5 text-[11px]">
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
        <p className="text-[11px] text-slate-500 leading-relaxed break-words min-w-0" dir="ltr">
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
  const [rgQ, setRgQ] = useState("");
  const [rgYearSort, setRgYearSort] = useState<"desc" | "asc">("desc");
  const [rgYearFilter, setRgYearFilter] = useState<string>("all");
  const [rgSortKey, setRgSortKey] = useState<"year" | "citations" | "reads">(
    "year"
  );
  const [rgExpanded, setRgExpanded] = useState<Record<string, boolean>>({});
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
  const rgView = bySource.get("RESEARCHGATE");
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
  const rgPayload = useMemo(() => {
    if (rgView?.payload?.source !== "RESEARCHGATE") return null;
    const raw = rgView.payload as ResearchGatePayload;
    const unavailable = {
      value: null,
      available: false,
      reason: "not_on_page",
    } as const;
    return {
      ...raw,
      affiliation: raw.affiliation ?? null,
      position: raw.position ?? null,
      verified: Boolean(raw.verified),
      reads: raw.reads ?? unavailable,
      items: Array.isArray(raw.items) ? raw.items : [],
      itemsRetrieved: raw.itemsRetrieved ?? (Array.isArray(raw.items) ? raw.items.length : 0),
      itemsTruncated: Boolean(raw.itemsTruncated),
      notes: Array.isArray(raw.notes) ? raw.notes : [],
    } satisfies ResearchGatePayload;
  }, [rgView]);

  const rgInsights = useMemo(() => {
    const items = rgPayload?.items ?? [];
    const byYear = new Map<number, number>();
    let readsSum = 0;
    let citesSum = 0;
    let withUrl = 0;
    const types = new Set<string>();
    for (const it of items) {
      if (it.year != null) byYear.set(it.year, (byYear.get(it.year) ?? 0) + 1);
      if (it.reads != null) readsSum += it.reads;
      if (it.citations != null) citesSum += it.citations;
      if (it.url) withUrl += 1;
      if (it.type) types.add(it.type);
    }
    const yearEntries = Array.from(byYear.entries()).sort((a, b) => b[0] - a[0]);
    const years = yearEntries.map(([y]) => y);
    return {
      total: items.length,
      yearCount: byYear.size,
      yearEntries,
      years,
      minYear: years.length ? Math.min(...years) : null,
      maxYear: years.length ? Math.max(...years) : null,
      readsSum,
      citesSum,
      withUrl,
      typeCount: types.size,
    };
  }, [rgPayload]);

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

  const filteredRgItems = useMemo(() => {
    let items = [...(rgPayload?.items ?? [])];
    const query = rgQ.trim().toLowerCase();
    if (query) {
      items = items.filter((it) => {
        const hay = [
          it.title,
          it.type,
          it.publicationDate,
          it.description,
          it.authors.join(" "),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return hay.includes(query);
      });
    }
    if (rgYearFilter === "unknown") {
      items = items.filter((it) => it.year == null);
    } else if (rgYearFilter !== "all") {
      const y = Number(rgYearFilter);
      items = items.filter((it) => it.year === y);
    }
    const dir = rgYearSort === "desc" ? -1 : 1;
    items.sort((a, b) => {
      if (rgSortKey === "citations") {
        const ca = a.citations ?? -1;
        const cb = b.citations ?? -1;
        if (ca !== cb) return (ca - cb) * dir;
      } else if (rgSortKey === "reads") {
        const ra = a.reads ?? -1;
        const rb = b.reads ?? -1;
        if (ra !== rb) return (ra - rb) * dir;
      } else {
        const ya = a.year ?? 0;
        const yb = b.year ?? 0;
        if (ya !== yb) return (ya - yb) * dir;
      }
      return a.title.localeCompare(b.title, "en");
    });
    return items;
  }, [rgPayload, rgQ, rgYearFilter, rgYearSort, rgSortKey]);

  const orcidStats = useMemo(() => {
    const works = orcidPayload?.works ?? [];
    const byYear = new Map<number, number>();
    let withDoi = 0;
    let withJournal = 0;
    let unknownYear = 0;
    for (const w of works) {
      if (w.year != null) byYear.set(w.year, (byYear.get(w.year) ?? 0) + 1);
      else unknownYear += 1;
      if (w.doi) withDoi += 1;
      if (w.journal) withJournal += 1;
    }
    const yearEntries = Array.from(byYear.entries()).sort((a, b) => b[0] - a[0]);
    return {
      total: works.length,
      yearCount: byYear.size,
      withDoi,
      withJournal,
      unknownYear,
      yearEntries,
      years: yearEntries.map(([y]) => y),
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
      return a.title.localeCompare(b.title, "ar");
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
    const citedSum = docs.reduce((sum, d) => sum + (d.citedByCount ?? 0), 0);
    const journals = new Set(
      docs
        .map((d) => d.publicationName?.trim())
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
    return {
      total: docs.length,
      withDoi,
      doiPct: docs.length ? Math.round((withDoi / docs.length) * 100) : 0,
      citedSum,
      journalCount: journals.size,
      yearCount: scopusYearStats.length,
      minYear,
      maxYear,
      topCited,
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
    docs.sort((a, b) => {
      const ay = a.year ?? (scopusYearSort === "desc" ? -Infinity : Infinity);
      const by = b.year ?? (scopusYearSort === "desc" ? -Infinity : Infinity);
      if (ay !== by) return scopusYearSort === "desc" ? by - ay : ay - by;
      return a.title.localeCompare(b.title, "en");
    });
    return docs;
  }, [scopusPayload, scopusQ, scopusYearFilter, scopusYearSort]);

  const overviewSummary = useMemo(() => {
    const hScopus = metricValue(scopusPayload?.hIndex);
    const hRg = metricValue(rgPayload?.hIndex);
    const hGs = metricValue(gsPayload?.hIndexAll);
    const hValues = [hScopus, hRg, hGs].filter(
      (v): v is number => v != null
    );
    const hBest = hValues.length ? Math.max(...hValues) : null;

    const cScopus = metricValue(scopusPayload?.citationsCount);
    const cRg = metricValue(rgPayload?.citations);
    const cGs = metricValue(gsPayload?.citationsAll);

    const nOrcid = orcidPayload?.works.length ?? 0;
    const nScopus =
      metricValue(scopusPayload?.documentsCount) ??
      scopusPayload?.documentsRetrieved ??
      scopusPayload?.documents.length ??
      0;
    const nRg =
      metricValue(rgPayload?.researchItemsCount) ??
      rgPayload?.itemsRetrieved ??
      rgPayload?.items.length ??
      0;
    const nGs =
      gsPayload?.publicationsRetrieved ??
      gsPayload?.publications.length ??
      0;

    const readyCount = [orcidView, scopusView, rgView, gsView].filter(
      (v) => v?.status === "READY"
    ).length;

    return {
      hScopus,
      hRg,
      hGs,
      hBest,
      cScopus,
      cRg,
      cGs,
      nOrcid,
      nScopus,
      nRg,
      nGs,
      nTotalListed: nOrcid + nScopus + nRg + nGs,
      readyCount,
    };
  }, [
    orcidPayload,
    scopusPayload,
    rgPayload,
    gsPayload,
    orcidView,
    scopusView,
    rgView,
    gsView,
  ]);

  const unifiedPublications = useMemo(() => {
    const map = new Map<string, UnifiedPublication>();

    const upsert = (item: Omit<UnifiedPublication, "sources"> & {
      source: UnifiedSourceLabel;
    }) => {
      const doiKey = item.doi?.toLowerCase().trim() || null;
      const titleKey = `${normalizeTitleKey(item.title)}|${item.year ?? ""}`;
      const key = doiKey ? `doi:${doiKey}` : `t:${titleKey}`;
      const prev = map.get(key);
      if (!prev) {
        map.set(key, {
          key,
          title: item.title,
          year: item.year,
          authors: item.authors,
          venue: item.venue,
          citedBy: item.citedBy,
          url: item.url,
          type: item.type,
          doi: item.doi,
          sources: [item.source],
        });
        return;
      }
      const sources = prev.sources.includes(item.source)
        ? prev.sources
        : [...prev.sources, item.source];
      map.set(key, {
        ...prev,
        sources,
        year: prev.year ?? item.year,
        authors: prev.authors || item.authors,
        venue: prev.venue || item.venue,
        citedBy:
          prev.citedBy != null && item.citedBy != null
            ? Math.max(prev.citedBy, item.citedBy)
            : prev.citedBy ?? item.citedBy,
        url: prev.url || item.url,
        type: prev.type || item.type,
        doi: prev.doi || item.doi,
      });
    };

    for (const w of orcidPayload?.works ?? []) {
      upsert({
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
      upsert({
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
    for (const it of rgPayload?.items ?? []) {
      upsert({
        source: "RESEARCHGATE",
        title: it.title,
        year: it.year,
        authors: it.authors.length ? it.authors.join(", ") : null,
        venue: null,
        citedBy: it.citations,
        url: it.url,
        type: it.type,
        doi: null,
        key: "",
      });
    }
    for (const p of gsPayload?.publications ?? []) {
      upsert({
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

    return Array.from(map.values());
  }, [orcidPayload, scopusPayload, rgPayload, gsPayload]);

  const overviewCharts = useMemo(() => {
    const byYear = new Map<number, number>();
    const bySourceYear: Record<UnifiedSourceLabel, Map<number, number>> = {
      ORCID: new Map(),
      SCOPUS: new Map(),
      RESEARCHGATE: new Map(),
      GOOGLE_SCHOLAR: new Map(),
    };
    const venues = new Map<string, number>();

    for (const p of unifiedPublications) {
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
    const yearMax = Math.max(1, ...yearEntries.map(([, c]) => c));
    const topVenues = Array.from(venues.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);
    const venueMax = Math.max(1, ...topVenues.map(([, c]) => c), 1);

    // Cumulative publication progress
    let running = 0;
    const cumulative = yearEntries.map(([year, count]) => {
      running += count;
      return { year, count: running };
    });
    const cumMax = Math.max(1, ...cumulative.map((c) => c.count), 1);

    return {
      yearEntries,
      yearMax,
      topVenues,
      venueMax,
      cumulative,
      cumMax,
      uniqueTotal: unifiedPublications.length,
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

  const exportRgExcel = () => {
    const rows = filteredRgItems.map((it) => ({
      Title: it.title,
      Type: it.type,
      Year: it.year,
      PublicationDate: it.publicationDate,
      Reads: it.reads,
      Citations: it.citations,
      Authors: it.authors.join("; "),
      Description: it.description,
      URL: it.url,
    }));
    const sheet = XLSX.utils.json_to_sheet(rows);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "ResearchGate");
    XLSX.writeFile(
      book,
      `researchgate-items-${new Date().toISOString().slice(0, 10)}.xlsx`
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
    "min-h-11 flex-1 flex-col gap-0.5 rounded-lg px-0.5 py-2 text-[10px] font-medium touch-manipulation",
    "sm:min-h-0 sm:flex-none sm:flex-row sm:gap-1.5 sm:px-3 sm:py-1.5 sm:text-sm"
  );

  return (
    <div
      dir="rtl"
      className="min-w-0 max-w-full space-y-3 overflow-x-hidden pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:space-y-5"
    >
      <div className="space-y-1 min-w-0">
        <h1 className="text-xl sm:text-2xl font-semibold text-slate-900">
          البيانات البحثية
        </h1>
        <p className="text-sm text-slate-500 line-clamp-2 sm:line-clamp-none">
          نظرة عامة موحّدة مع تفصيل مستقل لكل مصدر: ORCID وScopus وResearchGate
          وGoogle Scholar.
        </p>
      </div>

      {notice ? (
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 break-words">
          {notice}
        </div>
      ) : null}

      <section className="rounded-2xl border border-slate-200/80 bg-gradient-to-br from-slate-50 via-white to-[#f8fafc] p-3.5 sm:p-5 shadow-sm space-y-3 sm:space-y-4 min-w-0">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="rounded-lg bg-slate-900/90 p-1.5 text-white shrink-0">
              <LayoutDashboard className="h-3.5 w-3.5" />
            </span>
            <h2 className="text-sm font-semibold text-slate-900">
              ملخص سريع عبر المصادر
            </h2>
          </div>
          <p className="text-xs text-slate-500 sm:shrink-0">
            {overviewSummary.readyCount}/4 مصادر جاهزة
          </p>
        </div>

        <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
          <StatCard
            label="أفضل h-index"
            value={overviewSummary.hBest ?? "—"}
            hint={[
              overviewSummary.hScopus != null
                ? `Scopus ${overviewSummary.hScopus}`
                : null,
              overviewSummary.hRg != null ? `RG ${overviewSummary.hRg}` : null,
              overviewSummary.hGs != null
                ? `Scholar ${overviewSummary.hGs}`
                : null,
            ]
              .filter(Boolean)
              .join(" · ") || "من Scopus / RG / Scholar"}
            icon={TrendingUp}
            tone="teal"
          />
          <StatCard
            label="بحوث موحّدة (فريدة)"
            value={overviewCharts.uniqueTotal}
            hint={`مجموع القوائم الخام ${overviewSummary.nTotalListed}`}
            icon={Network}
            tone="cyan"
          />
          <StatCard
            label="Citations (أعلى مصدر)"
            value={(() => {
              const cites = [
                overviewSummary.cScopus,
                overviewSummary.cRg,
                overviewSummary.cGs,
              ].filter((v): v is number => v != null);
              return cites.length ? Math.max(...cites) : "—";
            })()}
            hint={[
              overviewSummary.cScopus != null
                ? `Scopus ${overviewSummary.cScopus}`
                : null,
              overviewSummary.cRg != null ? `RG ${overviewSummary.cRg}` : null,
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
            label="بحوث Scopus"
            value={overviewSummary.nScopus || "—"}
            hint={`ORCID ${overviewSummary.nOrcid} · RG ${overviewSummary.nRg} · Scholar ${overviewSummary.nGs}`}
            icon={FileText}
            tone="orange"
          />
        </div>

        <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
          <StatCard
            label="h-index Scopus"
            value={overviewSummary.hScopus ?? "—"}
            hint="Author Retrieval / Preview text"
            icon={Award}
            tone="orange"
          />
          <StatCard
            label="h-index ResearchGate"
            value={overviewSummary.hRg ?? "—"}
            hint="من ترويسة الملف"
            icon={Sparkles}
            tone="teal"
          />
          <StatCard
            label="h-index Scholar"
            value={overviewSummary.hGs ?? "—"}
            hint="Citations profile"
            icon={GraduationCap}
            tone="cyan"
          />
          <StatCard
            label="منشورات ORCID"
            value={overviewSummary.nOrcid || "—"}
            hint="أعمال مسجّلة في ORCID"
            icon={BookOpen}
            tone="emerald"
          />
        </div>
      </section>

      <Tabs defaultValue="overview" className="w-full min-w-0 gap-3">
        <div className="sticky top-14 z-20 -mx-1 bg-[#F5F7FB]/95 px-1 py-1 backdrop-blur-md supports-[backdrop-filter]:bg-[#F5F7FB]/80 sm:static sm:mx-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
          <TabsList className="grid h-auto w-full grid-cols-5 gap-1 rounded-xl border border-slate-200/80 bg-slate-100/80 p-1 sm:inline-flex sm:w-auto sm:justify-start">
            <TabsTrigger
              value="overview"
              className={cn(
                tabTriggerClass,
                "data-[state=active]:bg-slate-900 data-[state=active]:text-white data-[state=active]:shadow-sm"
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
                "data-[state=active]:bg-emerald-600 data-[state=active]:text-white data-[state=active]:shadow-sm"
              )}
            >
              <BookOpen className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              <span>ORCID</span>
            </TabsTrigger>
            <TabsTrigger
              value="scopus"
              className={cn(
                tabTriggerClass,
                "data-[state=active]:bg-orange-600 data-[state=active]:text-white data-[state=active]:shadow-sm"
              )}
            >
              <FileText className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              <span>Scopus</span>
            </TabsTrigger>
            <TabsTrigger
              value="researchgate"
              className={cn(
                tabTriggerClass,
                "data-[state=active]:bg-teal-600 data-[state=active]:text-white data-[state=active]:shadow-sm"
              )}
            >
              <Sparkles className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              <span className="sm:hidden">RG</span>
              <span className="hidden sm:inline">ResearchGate</span>
            </TabsTrigger>
            <TabsTrigger
              value="scholar"
              className={cn(
                tabTriggerClass,
                "data-[state=active]:bg-sky-600 data-[state=active]:text-white data-[state=active]:shadow-sm"
              )}
            >
              <GraduationCap className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              <span className="sm:hidden">Scholar</span>
              <span className="hidden sm:inline">Google Scholar</span>
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="overview" className="mt-4 space-y-4 sm:space-y-5 outline-none min-w-0">
          <div className="grid gap-4 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-sm space-y-3">
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-slate-100 p-1.5 text-slate-700">
                  <BarChart3 className="h-3.5 w-3.5" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    النشاط السنوي للنشر
                  </h2>
                  <p className="text-[11px] text-slate-500">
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
                        <span className="text-[10px] tabular-nums text-slate-500">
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
                        <span className="text-[10px] tabular-nums text-slate-500">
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

            <section className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-sm space-y-3 min-w-0">
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-emerald-100 p-1.5 text-emerald-800">
                  <TrendingUp className="h-3.5 w-3.5" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    تراكم الإنتاج البحثي
                  </h2>
                  <p className="text-[11px] text-slate-500">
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
                        <span className="text-[10px] tabular-nums text-slate-500">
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
                        <span className="text-[10px] tabular-nums text-slate-500">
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

          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-sm space-y-3">
            <div className="flex items-center gap-2">
              <span className="rounded-lg bg-amber-100 p-1.5 text-amber-800">
                <Newspaper className="h-3.5 w-3.5" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  أبرز أوعية النشر
                </h2>
                <p className="text-[11px] text-slate-500">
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

          <section className="rounded-2xl border border-slate-200/80 bg-white shadow-sm p-4 sm:p-5 space-y-4">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  جدول البحوث الموحّد
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  دمج القوائم مع إظهار المصدر/المصادر لكل بحث بعد إزالة التكرار
                  التقريبي
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
              <div className="relative flex-1 min-w-0">
                <Search className="absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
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
                  <option value="RESEARCHGATE">ResearchGate</option>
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
                  <option value="citedBy">ترتيب: Cited by</option>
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
            </p>

            <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[1040px] text-sm">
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
                    <th className="px-3 py-2.5 text-right font-medium min-w-[160px]">
                      الوعاء / المصدر
                    </th>
                    <th className="px-3 py-2.5 text-right font-medium w-24">
                      Cited by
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
                  {filteredUnified.map((row, idx) => (
                    <tr
                      key={row.key}
                      className="border-b border-slate-100 align-top hover:bg-slate-50/80"
                    >
                      <td className="px-3 py-3 tabular-nums text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-3">
                        <p
                          className="font-medium text-slate-900 leading-snug"
                          dir="ltr"
                        >
                          {row.title}
                        </p>
                        <div className="mt-1 flex flex-wrap gap-1.5 text-[11px] text-slate-500">
                          {row.type ? (
                            <span dir="ltr">{row.type}</span>
                          ) : null}
                          {row.doi ? (
                            <span dir="ltr">DOI: {row.doi}</span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap gap-1">
                          {row.sources.map((s) => (
                            <span
                              key={s}
                              className={cn(
                                "rounded-md border px-1.5 py-0.5 text-[10px] font-medium",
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
                      <td
                        className="px-3 py-3 tabular-nums text-slate-800"
                        dir="ltr"
                      >
                        {row.citedBy != null ? row.citedBy : "—"}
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
                  ))}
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
                  className={`${cardShell} p-3.5 space-y-2 border-r-4 border-r-slate-400 min-w-0 overflow-hidden`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[11px] text-slate-400">#{idx + 1}</span>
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
                          "rounded-md border px-1.5 py-0.5 text-[10px] font-medium",
                          SOURCE_BADGE[s].className
                        )}
                      >
                        {SOURCE_BADGE[s].label}
                      </span>
                    ))}
                  </div>
                  {row.authors ? (
                    <p className="text-xs text-slate-600 break-words min-w-0" dir="ltr">
                      {row.authors}
                    </p>
                  ) : null}
                  {row.venue ? (
                    <p className="text-[11px] text-slate-500 break-words min-w-0" dir="ltr">
                      {row.venue}
                    </p>
                  ) : null}
                  {row.citedBy != null ? (
                    <p className="text-[11px] text-slate-600" dir="ltr">
                      Cited by: {row.citedBy}
                    </p>
                  ) : null}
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

        <TabsContent value="orcid" className="mt-4 space-y-4 outline-none min-w-0">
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
                  <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                    <StatCard
                      label="إجمالي المنشورات"
                      value={orcidPayload ? orcidStats.total : "—"}
                      hint={
                        orcidPayload
                          ? `من أصل ${orcidPayload.totalWorks} في ORCID`
                          : "اضغط تحديث لجلب الأعمال"
                      }
                      icon={BookOpen}
                      tone="emerald"
                    />
                    <StatCard
                      label="عدد السنوات"
                      value={orcidPayload ? orcidStats.yearCount : "—"}
                      hint={
                        orcidStats.unknownYear
                          ? `${orcidStats.unknownYear} بدون سنة`
                          : "سنوات النشر المميزة"
                      }
                      icon={CalendarDays}
                      tone="teal"
                    />
                    <StatCard
                      label="بـ DOI"
                      value={orcidPayload ? orcidStats.withDoi : "—"}
                      hint="منشورات لها معرف رقمي"
                      icon={Hash}
                      tone="lime"
                    />
                    <StatCard
                      label="بمجلة / وعاء"
                      value={orcidPayload ? orcidStats.withJournal : "—"}
                      hint="سجل يتضمن اسم المجلة"
                      icon={FileText}
                      tone="cyan"
                    />
                  </div>

                  {orcidStats.yearEntries.length > 0 ? (
                    <div className="rounded-xl border border-emerald-200/70 bg-gradient-to-l from-white via-emerald-50/40 to-lime-50/30 p-3 sm:p-4 space-y-2 shadow-sm">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-sm font-semibold text-emerald-950">
                          التوزيع حسب السنة
                        </h2>
                        <button
                          type="button"
                          className="text-xs text-emerald-700/80 hover:text-emerald-900"
                          onClick={() => setYearFilter("all")}
                        >
                          عرض الكل
                        </button>
                      </div>
                      <div className={yearChipScrollClass}>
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
                                "inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-2 min-h-10 text-xs transition-colors touch-manipulation",
                                active
                                  ? "border-emerald-500 bg-emerald-600 text-white shadow-sm"
                                  : "border-emerald-200/80 bg-white/90 text-emerald-900 hover:bg-emerald-50"
                              )}
                            >
                              <span className="font-semibold tabular-nums" dir="ltr">
                                {year}
                              </span>
                              <span
                                className={cn(
                                  "rounded-md px-1.5 py-0.5 tabular-nums text-[11px]",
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
                              "inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-2 min-h-10 text-xs touch-manipulation",
                              yearFilter === "unknown"
                                ? "border-amber-400 bg-amber-500 text-white"
                                : "border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100/80"
                            )}
                          >
                            بدون سنة
                            <span
                              className={cn(
                                "rounded-md px-1.5 py-0.5 tabular-nums text-[11px]",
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
                    </div>
                  ) : null}

                  <div className="rounded-xl border border-emerald-100 bg-white shadow-sm p-3 sm:p-4 space-y-3 min-w-0">
                    <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
                      <div className="relative flex-1 min-w-0">
                        <Search className="absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <Input
                          value={q}
                          onChange={(e) => setQ(e.target.value)}
                          placeholder="بحث في العنوان أو DOI أو المؤلفين أو المجلة…"
                          className="h-11 sm:h-10 pr-9 touch-manipulation"
                        />
                      </div>
                      <div className={mobileFilterRowClass}>
                        <select
                          className={mobileSelectClass}
                          value={yearFilter}
                          onChange={(e) => setYearFilter(e.target.value)}
                        >
                          <option value="all">كل السنوات</option>
                          {orcidStats.years.map((y) => (
                            <option key={y} value={String(y)}>
                              {y} ({orcidStats.yearEntries.find(([yy]) => yy === y)?.[1] ?? 0})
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
                          className={cn("gap-1.5", mobileBtnClass)}
                          onClick={() =>
                            setYearSort((s) => (s === "desc" ? "asc" : "desc"))
                          }
                        >
                          <ArrowDownUp className="h-3.5 w-3.5" />
                          {yearSort === "desc" ? "الأحدث أولاً" : "الأقدم أولاً"}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className={cn("gap-1.5", mobileBtnClass)}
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
                      <span className="font-semibold tabular-nums text-slate-700">
                        {filteredWorks.length}
                      </span>{" "}
                      من{" "}
                      <span className="font-semibold tabular-nums text-slate-700">
                        {orcidStats.total}
                      </span>{" "}
                      منشوراً
                    </p>

                    {/* جدول سطح المكتب */}
                    <div className="hidden md:block overflow-x-auto rounded-lg border border-emerald-100">
                      <table className="w-full min-w-[880px] text-sm">
                        <thead className="bg-gradient-to-l from-emerald-50 to-lime-50/60 text-emerald-900">
                          <tr className="border-b border-emerald-100">
                            <th className="px-3 py-2.5 text-right font-medium w-10">#</th>
                            <th className="px-3 py-2.5 text-right font-medium">العنوان</th>
                            <th className="px-3 py-2.5 text-right font-medium w-20">السنة</th>
                            <th className="px-3 py-2.5 text-right font-medium">المجلة</th>
                            <th className="px-3 py-2.5 text-right font-medium w-28">النوع</th>
                            <th className="px-3 py-2.5 text-right font-medium">DOI / معرفات</th>
                            <th className="px-3 py-2.5 text-right font-medium">المشاركون</th>
                            <th className="px-3 py-2.5 text-center font-medium w-14">رابط</th>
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
                                <p className="font-medium text-slate-900 leading-snug">
                                  {w.title}
                                </p>
                                {w.publicationDate ? (
                                  <p className="mt-1 text-[11px] text-emerald-700/50" dir="ltr">
                                    {w.publicationDate}
                                  </p>
                                ) : null}
                              </td>
                              <td className="px-3 py-3" dir="ltr">
                                <span className="inline-flex rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-semibold tabular-nums text-emerald-800">
                                  {cellText(w.year)}
                                </span>
                              </td>
                              <td className="px-3 py-3 text-slate-600 max-w-[180px]">
                                <span className="line-clamp-2">{cellText(w.journal)}</span>
                              </td>
                              <td className="px-3 py-3" dir="ltr">
                                <span className="text-xs text-teal-800">
                                  {formatOrcidType(w.type)}
                                </span>
                              </td>
                              <td className="px-3 py-3 text-xs space-y-0.5" dir="ltr">
                                <p className="text-emerald-800">
                                  {w.doi ? `DOI: ${w.doi}` : "DOI: —"}
                                </p>
                                {w.eid ? <p className="text-lime-800">EID: {w.eid}</p> : null}
                                {w.issn ? <p className="text-cyan-800">ISSN: {w.issn}</p> : null}
                              </td>
                              <td className="px-3 py-3 text-xs text-slate-600 max-w-[200px]">
                                <span className="line-clamp-3">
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
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-emerald-600 hover:bg-emerald-100 hover:text-emerald-900"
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

                    {/* بطاقات الموبايل */}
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
                  </div>
                </>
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
                <MissingLinkNotice sourceLabel="Scopus" />
              ) : scopusPayload ? (
                <>
                  <section className="rounded-2xl border border-orange-200/60 bg-gradient-to-br from-[#fff8f1] via-white to-[#f3f7fb] p-4 sm:p-5 shadow-sm space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-sm font-semibold text-slate-900">
                        مؤشرات الملف في Scopus
                      </h2>
                      {scopusPayload.displayName ? (
                        <p className="text-xs text-slate-500 truncate max-w-[50%]" dir="ltr">
                          {scopusPayload.displayName}
                        </p>
                      ) : null}
                    </div>
                    <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                      <StatCard
                        label="Citations"
                        value={
                          scopusPayload.citationsCount.available &&
                          scopusPayload.citationsCount.value != null
                            ? scopusPayload.citationsCount.value
                            : "—"
                        }
                        hint="إجمالي الاستشهادات"
                        icon={Quote}
                        tone="orange"
                      />
                      <StatCard
                        label="Documents"
                        value={
                          scopusPayload.documentsCount.available &&
                          scopusPayload.documentsCount.value != null
                            ? scopusPayload.documentsCount.value
                            : "—"
                        }
                        hint="عدد الوثائق"
                        icon={FileText}
                        tone="amber"
                      />
                      <StatCard
                        label="h-index"
                        value={
                          scopusPayload.hIndex.available &&
                          scopusPayload.hIndex.value != null
                            ? scopusPayload.hIndex.value
                            : "—"
                        }
                        hint="مؤشر h"
                        icon={TrendingUp}
                        tone="orange"
                      />
                      <StatCard
                        label="Citing Documents"
                        value={
                          scopusPayload.citingDocumentsCount.available &&
                          scopusPayload.citingDocumentsCount.value != null
                            ? scopusPayload.citingDocumentsCount.value
                            : "—"
                        }
                        hint="وثائق مستشهِدة"
                        icon={BookOpen}
                        tone="amber"
                      />
                    </div>
                  </section>

                  {scopusInsights.total > 0 ? (
                    <section className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                      <StatCard
                        label="سنوات النشر"
                        value={scopusInsights.yearCount}
                        hint={
                          scopusInsights.minYear != null &&
                          scopusInsights.maxYear != null
                            ? `${scopusInsights.minYear} – ${scopusInsights.maxYear}`
                            : "من الوثائق المجلبة"
                        }
                        icon={CalendarDays}
                        tone="teal"
                      />
                      <StatCard
                        label="المجلات / المصادر"
                        value={scopusInsights.journalCount}
                        hint="أوعية نشر مميزة"
                        icon={Newspaper}
                        tone="cyan"
                      />
                      <StatCard
                        label="وثائق بـ DOI"
                        value={`${scopusInsights.withDoi}`}
                        hint={`${scopusInsights.doiPct}% من القائمة`}
                        icon={Hash}
                        tone="emerald"
                      />
                      <StatCard
                        label="استشهادات الوثائق"
                        value={scopusInsights.citedSum}
                        hint="مجموع Cited by للقائمة"
                        icon={BarChart3}
                        tone="lime"
                      />
                    </section>
                  ) : null}

                  {scopusInsights.topCited.length > 0 ? (
                    <section className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-sm space-y-3">
                      <div className="flex items-center gap-2">
                        <span className="rounded-lg bg-orange-100 p-1.5 text-orange-700">
                          <Award className="h-3.5 w-3.5" />
                        </span>
                        <h2 className="text-sm font-semibold text-slate-900">
                          الأعلى استشهاداً
                        </h2>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-3">
                        {scopusInsights.topCited.map((d, idx) => (
                          <article
                            key={`${d.eid ?? d.doi ?? d.title}-top-${idx}`}
                            className="rounded-xl border border-orange-100/90 bg-gradient-to-b from-orange-50/50 to-white p-3 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] text-orange-600/80">
                                #{idx + 1}
                              </span>
                              <span
                                className="rounded-md bg-orange-600 px-2 py-0.5 text-[11px] font-semibold text-white tabular-nums"
                                dir="ltr"
                              >
                                Cited by {d.citedByCount}
                              </span>
                            </div>
                            <p className="text-sm font-medium text-slate-900 leading-snug line-clamp-3">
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
                            <p className="text-[11px] text-slate-500 line-clamp-1">
                              {[d.year, d.publicationName].filter(Boolean).join(" · ")}
                            </p>
                          </article>
                        ))}
                      </div>
                    </section>
                  ) : null}

                  {scopusYearStats.length > 0 ? (
                    <section className="rounded-2xl border border-orange-200/50 bg-white p-4 sm:p-5 shadow-sm space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="rounded-lg bg-amber-100 p-1.5 text-amber-800">
                            <Layers className="h-3.5 w-3.5" />
                          </span>
                          <h2 className="text-sm font-semibold text-slate-900">
                            التوزيع حسب السنة
                          </h2>
                        </div>
                        <button
                          type="button"
                          className="text-xs text-slate-500 hover:text-orange-800"
                          onClick={() => setScopusYearFilter("all")}
                        >
                          عرض الكل
                        </button>
                      </div>
                      <div className={yearChipScrollClass}>
                        {scopusYearStats.map(([year, count]) => {
                          const active = scopusYearFilter === String(year);
                          return (
                            <button
                              key={year}
                              type="button"
                              onClick={() =>
                                setScopusYearFilter(active ? "all" : String(year))
                              }
                              className={cn(
                                "inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-2 min-h-10 text-xs transition-colors touch-manipulation",
                                active
                                  ? "border-orange-600 bg-orange-600 text-white shadow-sm"
                                  : "border-slate-200 bg-slate-50/80 text-slate-800 hover:border-orange-300 hover:bg-orange-50"
                              )}
                            >
                              <span className="font-semibold tabular-nums" dir="ltr">
                                {year}
                              </span>
                              <span
                                className={cn(
                                  "rounded-md px-1.5 py-0.5 tabular-nums text-[11px]",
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

                  <section className="rounded-2xl border border-slate-200/80 bg-white shadow-sm p-4 sm:p-5 space-y-4">
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                      <div>
                        <h2 className="text-sm font-semibold text-slate-900">
                          قائمة البحوث
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {scopusPayload.documentsRetrieved} وثيقة
                          {scopusPayload.documentsTruncated ? " · عرض جزئي" : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
                      <div className="relative flex-1 min-w-0">
                        <Search className="absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <Input
                          value={scopusQ}
                          onChange={(e) => setScopusQ(e.target.value)}
                          placeholder="بحث في العناوين أو المجلة أو DOI…"
                          className="h-11 sm:h-10 pr-9 border-slate-200 touch-manipulation"
                        />
                      </div>
                      <div className={mobileFilterRowClass}>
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
                        <Button
                          variant="outline"
                          size="sm"
                          className={cn("gap-1.5 border-slate-200", mobileBtnClass)}
                          onClick={() =>
                            setScopusYearSort((s) =>
                              s === "desc" ? "asc" : "desc"
                            )
                          }
                        >
                          <ArrowDownUp className="h-3.5 w-3.5" />
                          {scopusYearSort === "desc" ? "الأحدث أولاً" : "الأقدم أولاً"}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className={cn("gap-1.5 border-slate-200", mobileBtnClass)}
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
                      <table className="w-full min-w-[860px] text-sm">
                        <thead className="bg-slate-50 text-slate-700">
                          <tr className="border-b border-slate-200">
                            <th className="px-3 py-2.5 text-right font-medium w-10">#</th>
                            <th className="px-3 py-2.5 text-right font-medium">العنوان</th>
                            <th className="px-3 py-2.5 text-right font-medium w-20">السنة</th>
                            <th className="px-3 py-2.5 text-right font-medium">المجلة / المصدر</th>
                            <th className="px-3 py-2.5 text-right font-medium w-24">Cited by</th>
                            <th className="px-3 py-2.5 text-right font-medium">DOI / EID</th>
                            <th className="px-3 py-2.5 text-center font-medium w-14">رابط</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredScopusDocs.map((d, idx) => (
                            <tr
                              key={`${d.eid ?? d.doi ?? d.title}-${idx}`}
                              className="border-b border-slate-100 align-top hover:bg-orange-50/30"
                            >
                              <td className="px-3 py-3 tabular-nums text-slate-400">
                                {idx + 1}
                              </td>
                              <td className="px-3 py-3">
                                <p className="font-medium text-slate-900 leading-snug">
                                  {d.title}
                                </p>
                                {d.aggregationType ? (
                                  <p className="mt-1 text-[11px] text-slate-500" dir="ltr">
                                    {d.aggregationType}
                                  </p>
                                ) : null}
                              </td>
                              <td className="px-3 py-3" dir="ltr">
                                <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-800">
                                  {cellText(d.year)}
                                </span>
                              </td>
                              <td className="px-3 py-3 text-slate-600 max-w-[200px]">
                                <span className="line-clamp-2">
                                  {cellText(d.publicationName)}
                                </span>
                              </td>
                              <td className="px-3 py-3 tabular-nums text-slate-800" dir="ltr">
                                {d.citedByCount != null ? d.citedByCount : "—"}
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
                          ))}
                        </tbody>
                      </table>
                      {!filteredScopusDocs.length ? (
                        <p className="text-sm text-slate-500 py-8 text-center">
                          {scopusPayload.documentsError ||
                            "لا توجد وثائق للعرض حالياً."}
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

        <TabsContent value="researchgate" className="mt-4 space-y-4 sm:space-y-5 outline-none min-w-0">
          {rgView ? (
            <>
              <SourceToolbar
                view={rgView}
                refreshing={refreshing === "RESEARCHGATE"}
                onRefresh={() => void onRefresh("RESEARCHGATE")}
              />
              {rgView.status === "MISSING_LINK" ? (
                <MissingLinkNotice sourceLabel="ResearchGate" />
              ) : rgPayload ? (
                <>
                  <section className="rounded-2xl border border-teal-200/60 bg-gradient-to-br from-[#f0fdfa] via-white to-[#f0f9ff] p-4 sm:p-5 shadow-sm space-y-4">
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                      <h2 className="text-sm font-semibold text-slate-900">
                        مؤشرات الملف في ResearchGate
                      </h2>
                      <div className="min-w-0 text-left sm:text-right" dir="ltr">
                        {rgPayload.displayName ? (
                          <p
                            className="text-xs text-slate-700 truncate font-medium"
                            title={rgPayload.displayName}
                          >
                            {rgPayload.displayName}
                            {rgPayload.verified ? " · Verified" : ""}
                          </p>
                        ) : null}
                        {rgPayload.position || rgPayload.affiliation ? (
                          <p
                            className="text-[11px] text-slate-500 truncate"
                            title={
                              [rgPayload.position, rgPayload.affiliation]
                                .filter(Boolean)
                                .join(" · ") || undefined
                            }
                          >
                            {[rgPayload.position, rgPayload.affiliation]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        ) : null}
                      </div>
                    </div>
                    <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-3">
                      <StatCard
                        label="Research Interest"
                        value={
                          rgPayload.researchInterestScore.available &&
                          rgPayload.researchInterestScore.value != null
                            ? rgPayload.researchInterestScore.value.toFixed(1)
                            : "—"
                        }
                        hint="درجة الاهتمام البحثي"
                        icon={Sparkles}
                        tone="teal"
                      />
                      <StatCard
                        label="Citations"
                        value={
                          rgPayload.citations.available &&
                          rgPayload.citations.value != null
                            ? rgPayload.citations.value
                            : "—"
                        }
                        hint="إجمالي الاستشهادات"
                        icon={Quote}
                        tone="emerald"
                      />
                      <StatCard
                        label="h-index"
                        value={
                          rgPayload.hIndex.available &&
                          rgPayload.hIndex.value != null
                            ? rgPayload.hIndex.value
                            : "—"
                        }
                        hint="مؤشر h"
                        icon={TrendingUp}
                        tone="cyan"
                      />
                      <StatCard
                        label="Reads"
                        value={
                          rgPayload.reads.available &&
                          rgPayload.reads.value != null
                            ? rgPayload.reads.value
                            : "—"
                        }
                        hint="قراءات الملف"
                        icon={Eye}
                        tone="cyan"
                      />
                      <StatCard
                        label="Research items"
                        value={
                          rgPayload.researchItemsCount.available &&
                          rgPayload.researchItemsCount.value != null
                            ? rgPayload.researchItemsCount.value
                            : rgPayload.itemsRetrieved || "—"
                        }
                        hint="عدد البحوث"
                        icon={FileText}
                        tone="teal"
                      />
                    </div>
                  </section>

                  {rgInsights.total > 0 ? (
                    <section className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                      <StatCard
                        label="سنوات النشر"
                        value={rgInsights.yearCount}
                        hint={
                          rgInsights.minYear != null &&
                          rgInsights.maxYear != null
                            ? `${rgInsights.minYear} – ${rgInsights.maxYear}`
                            : "من القائمة المجلبة"
                        }
                        icon={CalendarDays}
                        tone="cyan"
                      />
                      <StatCard
                        label="مجموع Reads"
                        value={rgInsights.readsSum}
                        hint="لكل البحوث المعروضة"
                        icon={Eye}
                        tone="teal"
                      />
                      <StatCard
                        label="استشهادات القائمة"
                        value={rgInsights.citesSum}
                        hint="مجموع Citations للبحوث"
                        icon={BarChart3}
                        tone="emerald"
                      />
                      <StatCard
                        label="أنواع البحوث"
                        value={rgInsights.typeCount}
                        hint={`${rgInsights.withUrl} بروابط مباشرة`}
                        icon={Layers}
                        tone="lime"
                      />
                    </section>
                  ) : null}

                  {rgInsights.yearEntries.length > 0 ? (
                    <section className="rounded-2xl border border-teal-200/50 bg-white p-4 sm:p-5 shadow-sm space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="rounded-lg bg-teal-100 p-1.5 text-teal-800">
                            <Layers className="h-3.5 w-3.5" />
                          </span>
                          <h2 className="text-sm font-semibold text-slate-900">
                            التوزيع حسب السنة
                          </h2>
                        </div>
                        <button
                          type="button"
                          className="text-xs text-slate-500 hover:text-teal-800"
                          onClick={() => setRgYearFilter("all")}
                        >
                          عرض الكل
                        </button>
                      </div>
                      <div className={yearChipScrollClass}>
                        {rgInsights.yearEntries.map(([year, count]) => {
                          const active = rgYearFilter === String(year);
                          return (
                            <button
                              key={year}
                              type="button"
                              onClick={() =>
                                setRgYearFilter(active ? "all" : String(year))
                              }
                              className={cn(
                                "inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-2 min-h-10 text-xs transition-colors touch-manipulation",
                                active
                                  ? "border-teal-600 bg-teal-600 text-white shadow-sm"
                                  : "border-slate-200 bg-slate-50/80 text-slate-800 hover:border-teal-300 hover:bg-teal-50"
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
                                  "rounded-md px-1.5 py-0.5 tabular-nums text-[11px]",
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

                  <section className="rounded-2xl border border-slate-200/80 bg-white shadow-sm p-4 sm:p-5 space-y-4">
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                      <div>
                        <h2 className="text-sm font-semibold text-slate-900">
                          قائمة البحوث
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {rgPayload.itemsRetrieved} بحث
                          {rgPayload.itemsTruncated ? " · عرض جزئي" : ""}
                          {rgPayload.metricsSource === "screenshot_dom"
                            ? " · من ملف ResearchGate"
                            : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
                      <div className="relative flex-1 min-w-0">
                        <Search className="absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <Input
                          value={rgQ}
                          onChange={(e) => setRgQ(e.target.value)}
                          placeholder="بحث في العناوين أو النوع أو المؤلفين…"
                          className="h-11 sm:h-10 pr-9 border-slate-200 touch-manipulation"
                        />
                      </div>
                      <div className={mobileFilterRowClass}>
                        <select
                          className={mobileSelectClass}
                          value={rgYearFilter}
                          onChange={(e) => setRgYearFilter(e.target.value)}
                        >
                          <option value="all">كل السنوات</option>
                          <option value="unknown">بدون سنة</option>
                          {rgInsights.yearEntries.map(([y, c]) => (
                            <option key={y} value={String(y)}>
                              {y} ({c})
                            </option>
                          ))}
                        </select>
                        <select
                          className={mobileSelectClass}
                          value={rgSortKey}
                          onChange={(e) =>
                            setRgSortKey(
                              e.target.value as "year" | "citations" | "reads"
                            )
                          }
                        >
                          <option value="year">ترتيب: السنة</option>
                          <option value="citations">ترتيب: Citations</option>
                          <option value="reads">ترتيب: Reads</option>
                        </select>
                        <Button
                          variant="outline"
                          size="sm"
                          className={cn("gap-1.5 border-slate-200", mobileBtnClass)}
                          onClick={() =>
                            setRgYearSort((s) => (s === "desc" ? "asc" : "desc"))
                          }
                        >
                          <ArrowDownUp className="h-3.5 w-3.5" />
                          {rgYearSort === "desc" ? "تنازلي" : "تصاعدي"}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className={cn("gap-1.5 border-slate-200", mobileBtnClass)}
                          onClick={exportRgExcel}
                          disabled={!filteredRgItems.length}
                        >
                          <Download className="h-3.5 w-3.5" />
                          Excel
                        </Button>
                      </div>
                    </div>

                    <p className="text-xs text-slate-500">
                      عرض{" "}
                      <span className="font-semibold tabular-nums text-slate-800">
                        {filteredRgItems.length}
                      </span>{" "}
                      من{" "}
                      <span className="font-semibold tabular-nums text-slate-800">
                        {rgPayload.itemsRetrieved}
                      </span>
                    </p>

                    <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full min-w-[980px] text-sm">
                        <thead className="bg-teal-50/70 text-slate-700">
                          <tr className="border-b border-slate-200">
                            <th className="px-3 py-2.5 text-right font-medium w-10">
                              #
                            </th>
                            <th className="px-3 py-2.5 text-right font-medium">
                              العنوان والتفاصيل
                            </th>
                            <th className="px-3 py-2.5 text-right font-medium w-28">
                              النوع
                            </th>
                            <th className="px-3 py-2.5 text-right font-medium w-32">
                              التاريخ
                            </th>
                            <th className="px-3 py-2.5 text-right font-medium w-24">
                              Reads
                            </th>
                            <th className="px-3 py-2.5 text-right font-medium w-24">
                              Citations
                            </th>
                            <th className="px-3 py-2.5 text-right font-medium min-w-[160px]">
                              المؤلفون
                            </th>
                            <th className="px-3 py-2.5 text-center font-medium w-14">
                              رابط
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredRgItems.map((item, idx) => {
                            const rowKey = `${item.url || item.title}-${idx}`;
                            const expanded = Boolean(rgExpanded[rowKey]);
                            const hasExtra =
                              Boolean(item.description) ||
                              item.authors.length > 2;
                            return (
                              <tr
                                key={rowKey}
                                className="border-b border-slate-100 align-top hover:bg-teal-50/30"
                              >
                                <td className="px-3 py-3 tabular-nums text-slate-400">
                                  {idx + 1}
                                </td>
                                <td className="px-3 py-3">
                                  <p
                                    className="font-medium text-slate-900 leading-snug"
                                    dir="ltr"
                                  >
                                    {item.title}
                                  </p>
                                  {item.description ? (
                                    <p
                                      className={cn(
                                        "mt-1.5 text-xs text-slate-600 leading-relaxed",
                                        expanded ? "" : "line-clamp-2"
                                      )}
                                      dir="ltr"
                                    >
                                      {item.description}
                                    </p>
                                  ) : null}
                                  {hasExtra ? (
                                    <button
                                      type="button"
                                      className="mt-1.5 text-[11px] text-teal-700 hover:underline"
                                      onClick={() =>
                                        setRgExpanded((prev) => ({
                                          ...prev,
                                          [rowKey]: !prev[rowKey],
                                        }))
                                      }
                                    >
                                      {expanded
                                        ? "إخفاء التفاصيل"
                                        : "عرض التفاصيل"}
                                    </button>
                                  ) : null}
                                </td>
                                <td className="px-3 py-3">
                                  {item.type ? (
                                    <span
                                      className="inline-flex rounded-md border border-cyan-200 bg-cyan-50 px-2 py-0.5 text-[11px] font-medium text-cyan-900"
                                      dir="ltr"
                                    >
                                      {item.type}
                                    </span>
                                  ) : (
                                    <span className="text-slate-300">—</span>
                                  )}
                                </td>
                                <td className="px-3 py-3" dir="ltr">
                                  <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-800">
                                    {item.publicationDate ||
                                      cellText(item.year)}
                                  </span>
                                </td>
                                <td
                                  className="px-3 py-3 tabular-nums text-slate-800"
                                  dir="ltr"
                                >
                                  {item.reads != null ? item.reads : "—"}
                                </td>
                                <td
                                  className="px-3 py-3 tabular-nums text-slate-800"
                                  dir="ltr"
                                >
                                  {item.citations != null
                                    ? item.citations
                                    : "—"}
                                </td>
                                <td className="px-3 py-3 text-slate-600 max-w-[200px]">
                                  {item.authors.length ? (
                                    <span
                                      className={cn(
                                        "text-xs leading-relaxed",
                                        expanded ? "" : "line-clamp-2"
                                      )}
                                      dir="ltr"
                                      title={item.authors.join(", ")}
                                    >
                                      {item.authors.join(", ")}
                                    </span>
                                  ) : (
                                    <span className="text-slate-300">—</span>
                                  )}
                                </td>
                                <td className="px-3 py-3 text-center">
                                  {item.url ? (
                                    <a
                                      href={item.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-teal-700 hover:bg-teal-100"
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
                      {!filteredRgItems.length ? (
                        <p className="text-sm text-slate-500 py-8 text-center">
                          لا توجد بحوث مطابقة للفلاتر الحالية.
                        </p>
                      ) : null}
                    </div>

                    <div className="md:hidden space-y-3">
                      {filteredRgItems.map((item, idx) => (
                        <RgItemMobileCard
                          key={`${item.url || item.title}-m-${idx}`}
                          item={item}
                          index={idx + 1}
                        />
                      ))}
                      {!filteredRgItems.length ? (
                        <p className="text-sm text-slate-500 py-6 text-center">
                          لا توجد بحوث للعرض حالياً.
                        </p>
                      ) : null}
                    </div>
                  </section>
                </>
              ) : (
                <div className={`${cardShell} p-5 text-sm text-slate-600`}>
                  لا توجد بيانات ResearchGate مخزّنة. اضغط تحديث بعد التأكد من
                  الرابط.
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
              {gsView.status === "MISSING_LINK" ? (
                <MissingLinkNotice sourceLabel="Google Scholar" />
              ) : gsPayload ? (
                <>
                  <section className="rounded-2xl border border-sky-200/60 bg-gradient-to-br from-[#f0f9ff] via-white to-[#eff6ff] p-4 sm:p-5 shadow-sm space-y-4">
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                      <h2 className="text-sm font-semibold text-slate-900">
                        مؤشرات الملف في Google Scholar
                      </h2>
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
                          <p className="text-[11px] text-emerald-700 truncate" dir="ltr">
                            Verified email at {gsPayload.verifiedEmail}
                          </p>
                        ) : null}
                      </div>
                    </div>
                    {gsPayload.interests.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5" dir="ltr">
                        {[...new Set(gsPayload.interests)].map((tag, i) => (
                          <span
                            key={`${tag}-${i}`}
                            className="rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] text-sky-900"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    ) : null}
                    <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
                      <StatCard
                        label="Citations (All)"
                        value={
                          gsPayload.citationsAll.available &&
                          gsPayload.citationsAll.value != null
                            ? gsPayload.citationsAll.value
                            : "—"
                        }
                        hint={
                          gsPayload.citationsRecent.available &&
                          gsPayload.citationsRecent.value != null
                            ? `منذ فترة حديثة: ${gsPayload.citationsRecent.value}`
                            : "إجمالي الاستشهادات"
                        }
                        icon={Quote}
                        tone="cyan"
                      />
                      <StatCard
                        label="h-index (All)"
                        value={
                          gsPayload.hIndexAll.available &&
                          gsPayload.hIndexAll.value != null
                            ? gsPayload.hIndexAll.value
                            : "—"
                        }
                        hint={
                          gsPayload.hIndexRecent.available &&
                          gsPayload.hIndexRecent.value != null
                            ? `حديث: ${gsPayload.hIndexRecent.value}`
                            : "مؤشر h"
                        }
                        icon={TrendingUp}
                        tone="teal"
                      />
                      <StatCard
                        label="i10-index (All)"
                        value={
                          gsPayload.i10IndexAll.available &&
                          gsPayload.i10IndexAll.value != null
                            ? gsPayload.i10IndexAll.value
                            : "—"
                        }
                        hint={
                          gsPayload.i10IndexRecent.available &&
                          gsPayload.i10IndexRecent.value != null
                            ? `حديث: ${gsPayload.i10IndexRecent.value}`
                            : "مؤشر i10"
                        }
                        icon={GraduationCap}
                        tone="emerald"
                      />
                    </div>
                  </section>

                  {gsYearChart.entries.length > 0 ? (
                    <section className="rounded-2xl border border-sky-200/50 bg-white p-4 sm:p-5 shadow-sm space-y-3">
                      <div className="flex items-center gap-2">
                        <span className="rounded-lg bg-sky-100 p-1.5 text-sky-800">
                          <BarChart3 className="h-3.5 w-3.5" />
                        </span>
                        <h2 className="text-sm font-semibold text-slate-900">
                          الاستشهادات حسب السنة
                        </h2>
                      </div>
                      <div className="overflow-x-auto -mx-1 px-1 [scrollbar-width:thin]">
                        <div
                          className="flex items-end gap-1.5 sm:gap-2 h-36 pt-2 min-w-max"
                          dir="ltr"
                        >
                          {gsYearChart.entries.map((e) => (
                            <div
                              key={e.year}
                              className="w-7 shrink-0 flex flex-col items-center justify-end h-full gap-1"
                              title={`${e.year}: ${e.count}`}
                            >
                              <span className="text-[10px] tabular-nums text-slate-500">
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
                              <span className="text-[10px] tabular-nums text-slate-500">
                                {e.year.slice(2)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </section>
                  ) : null}

                  <section className="rounded-2xl border border-slate-200/80 bg-white shadow-sm p-4 sm:p-5 space-y-4">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">
                        قائمة المنشورات
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {gsPayload.publicationsRetrieved} منشور
                        {gsPayload.publicationsTruncated
                          ? " · عرض جزئي"
                          : ""}
                      </p>
                    </div>

                    <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
                      <div className="relative flex-1 min-w-0">
                        <Search className="absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <Input
                          value={gsQ}
                          onChange={(e) => setGsQ(e.target.value)}
                          placeholder="بحث في العناوين أو المؤلفين أو المصدر…"
                          className="h-11 sm:h-10 pr-9 border-slate-200 touch-manipulation"
                        />
                      </div>
                      <div className={mobileFilterRowClass}>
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
                          <option value="citedBy">ترتيب: Cited by</option>
                          <option value="year">ترتيب: السنة</option>
                        </select>
                        <Button
                          variant="outline"
                          size="sm"
                          className={cn("gap-1.5 border-slate-200", mobileBtnClass)}
                          onClick={() =>
                            setGsYearSort((s) =>
                              s === "desc" ? "asc" : "desc"
                            )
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
                      <table className="w-full min-w-[920px] text-sm">
                        <thead className="bg-sky-50/70 text-slate-700">
                          <tr className="border-b border-slate-200">
                            <th className="px-3 py-2.5 text-right font-medium w-10">
                              #
                            </th>
                            <th className="px-3 py-2.5 text-right font-medium">
                              العنوان
                            </th>
                            <th className="px-3 py-2.5 text-right font-medium min-w-[160px]">
                              المؤلفون
                            </th>
                            <th className="px-3 py-2.5 text-right font-medium min-w-[180px]">
                              المصدر
                            </th>
                            <th className="px-3 py-2.5 text-right font-medium w-24">
                              Cited by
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
                          {filteredGsPubs.map((pub, idx) => (
                            <tr
                              key={`${pub.url || pub.title}-${idx}`}
                              className="border-b border-slate-100 align-top hover:bg-sky-50/30"
                            >
                              <td className="px-3 py-3 tabular-nums text-slate-400">
                                {idx + 1}
                              </td>
                              <td className="px-3 py-3">
                                <p
                                  className="font-medium text-slate-900 leading-snug"
                                  dir="ltr"
                                >
                                  {pub.title}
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
                              <td
                                className="px-3 py-3 tabular-nums text-slate-800"
                                dir="ltr"
                              >
                                {pub.citedBy != null ? pub.citedBy : "—"}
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
                          ))}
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
