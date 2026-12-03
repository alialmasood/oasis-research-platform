"use client";

import { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Filter,
  Loader2,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { IntegrityBadge, integrityLabel } from "./integrity-badge";
import {
  EmptyState,
  REVIEW_STATUS_LABELS,
  REVIEW_STATUS_STYLES,
  cardShell,
  fmtDate,
  fmtNum,
  sourceLabel,
  translateIntegrityNotes,
  typeLabel,
  yearLabel,
  type WorkDecisionKind,
  type WorkItem,
} from "./analytics-shared";
import { cn } from "@/lib/utils";

export type PublicationsTableProps = {
  works: WorkItem[];
  loading?: boolean;
  yearFilter: string;
  onYearFilterChange: (year: string) => void;
  onDecision: (workId: string, decision: WorkDecisionKind) => void | Promise<void>;
  pageSize?: number;
};

type SortKey = "year" | "citations";
const ALL = "ALL";

function citationOf(w: WorkItem, source: string): number | null {
  const s = w.sources.find((x) => x.source === source);
  return s && typeof s.citations === "number" ? s.citations : null;
}

/** Prefer OpenAlex; never show a number from another source without naming it. */
function primaryCitations(w: WorkItem): { value: number | null; source: string | null } {
  const oa = citationOf(w, "OPENALEX");
  if (oa != null) return { value: oa, source: "OPENALEX" };
  const scopus = citationOf(w, "SCOPUS");
  if (scopus != null) return { value: scopus, source: "SCOPUS" };
  const s2 = citationOf(w, "SEMANTIC_SCHOLAR");
  if (s2 != null) return { value: s2, source: "SEMANTIC_SCHOLAR" };
  return { value: null, source: null };
}

function CitationsCell({ work }: { work: WorkItem }) {
  const { value, source } = primaryCitations(work);
  if (value == null || !source) {
    return <span className="text-slate-300">—</span>;
  }
  return (
    <div className="leading-tight">
      <span className="tabular-nums text-sm font-medium text-slate-900" dir="ltr">
        {fmtNum(value)}
      </span>
      <p className="text-[10px] text-slate-500" dir="ltr">
        {sourceLabel(source)}
      </p>
    </div>
  );
}

function workHref(w: WorkItem): string | null {
  const withUrl = w.sources.find((s) => s.url);
  if (withUrl?.url) return withUrl.url;
  if (w.doi) return `https://doi.org/${w.doi.replace(/^https?:\/\/doi\.org\//i, "")}`;
  return null;
}

function ReviewBadge({ status }: { status: string }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "text-[10px]",
        REVIEW_STATUS_STYLES[status] ?? "border-slate-200 bg-slate-50 text-slate-600"
      )}
    >
      {REVIEW_STATUS_LABELS[status] ?? status}
    </Badge>
  );
}

function DecisionButtons({
  work,
  busy,
  onDecide,
  compact = false,
}: {
  work: WorkItem;
  busy: boolean;
  onDecide: (d: WorkDecisionKind) => void;
  compact?: boolean;
}) {
  const confirmed = work.reviewStatus === "CONFIRMED_BY_USER";
  const rejected = work.reviewStatus === "REJECTED_BY_USER";
  const decided = confirmed || rejected;
  const btn = compact
    ? "h-11 min-w-[2.75rem] flex-1 touch-manipulation px-2 text-xs sm:h-7 sm:min-w-0 sm:flex-none sm:px-2 sm:text-[11px]"
    : "h-7 px-2 text-[11px]";
  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", compact && "w-full")}>
      <Button
        size="sm"
        disabled={busy || confirmed}
        onClick={() => onDecide("CONFIRMED")}
        className={cn(btn, "bg-blue-600 text-white hover:bg-blue-700")}
      >
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
        تأكيد
      </Button>
      <Button
        size="sm"
        variant="outline"
        disabled={busy || rejected}
        onClick={() => onDecide("REJECTED")}
        className={cn(btn, "text-red-600 hover:text-red-700")}
      >
        <X className="h-3.5 w-3.5" />
        رفض
      </Button>
      {decided ? (
        <Button
          size="sm"
          variant="ghost"
          disabled={busy}
          onClick={() => onDecide("REVOKE")}
          className={cn(btn, "text-slate-500")}
          title="التراجع عن القرار"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          تراجع
        </Button>
      ) : null}
    </div>
  );
}

function WorkDetailsSheet({
  work,
  open,
  onOpenChange,
  busy,
  onDecide,
}: {
  work: WorkItem | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  busy: boolean;
  onDecide: (d: WorkDecisionKind) => void;
}) {
  if (!work) return null;
  const href = workHref(work);
  const notes = translateIntegrityNotes(work.publicationIntegrityNotes);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden rounded-t-2xl p-0 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:max-h-[85dvh] sm:max-w-lg sm:mx-auto"
        dir="rtl"
      >
        <SheetHeader className="shrink-0 border-b border-slate-100 px-4 pb-3 pt-4 text-right">
          <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-slate-200" aria-hidden />
          <SheetTitle className="pe-8 text-base leading-snug" dir="auto">
            {work.title}
          </SheetTitle>
          <SheetDescription className="text-xs text-slate-500">
            تفاصيل المنشور وأدلة المطابقة والمصادر
          </SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4">
          <dl className="grid grid-cols-[6.5rem_1fr] gap-x-2 gap-y-2.5 text-xs sm:grid-cols-[7rem_1fr]">
            <dt className="text-slate-500">السنة</dt>
            <dd className="tabular-nums text-slate-800">{yearLabel(work.year)}</dd>
            <dt className="text-slate-500">المجلة</dt>
            <dd className="break-words text-slate-800" dir="auto">
              {work.venue || "—"}
            </dd>
            <dt className="text-slate-500">النوع</dt>
            <dd>{typeLabel(work.publicationTypeUnified)}</dd>
            <dt className="text-slate-500">DOI</dt>
            <dd className="break-all" dir="ltr">
              {work.doi ? (
                <a
                  href={`https://doi.org/${work.doi}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-600 hover:underline"
                >
                  {work.doi}
                </a>
              ) : (
                "—"
              )}
            </dd>
            <dt className="text-slate-500">المراجعة</dt>
            <dd>
              <ReviewBadge status={work.reviewStatus} />
            </dd>
            <dt className="text-slate-500">السلامة</dt>
            <dd>
              <IntegrityBadge status={work.publicationIntegrityStatus} notes={notes} />
            </dd>
            <dt className="text-slate-500">ثقة المطابقة</dt>
            <dd className="tabular-nums" dir="ltr">
              {work.matchConfidence == null ? "—" : `${fmtNum(work.matchConfidence, 1)}%`}
            </dd>
          </dl>

          <div>
            <h4 className="mb-1.5 text-xs font-semibold text-slate-700">الاستشهادات حسب المصدر</h4>
            <ul className="space-y-1 rounded-lg border border-slate-100 bg-slate-50/50 p-2.5">
              {work.sources.length ? (
                work.sources.map((s) => (
                  <li key={s.source} className="flex items-center justify-between gap-2 text-xs">
                    <span dir="ltr">{sourceLabel(s.source)}</span>
                    <span className="tabular-nums font-medium text-slate-900" dir="ltr">
                      {fmtNum(s.citations)}
                    </span>
                  </li>
                ))
              ) : (
                <li className="text-slate-400">لا مصادر</li>
              )}
            </ul>
          </div>

          {notes ? (
            <div>
              <h4 className="mb-1.5 text-xs font-semibold text-slate-700">أدلة السلامة</h4>
              <p className="rounded-lg border border-slate-100 bg-white px-2.5 py-2 text-[11px] leading-relaxed text-slate-600">
                {notes}
              </p>
            </div>
          ) : null}

          <div className="space-y-2 border-t border-slate-100 pt-3">
            <DecisionButtons work={work} busy={busy} onDecide={onDecide} compact />
            {href ? (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-md border border-slate-200 text-sm text-blue-700 touch-manipulation sm:h-9 sm:w-auto sm:px-3 sm:text-[11px]"
              >
                <ExternalLink className="h-4 w-4" />
                فتح الرابط
              </a>
            ) : null}
          </div>
          {work.decision?.decidedAt ? (
            <p className="text-[10px] text-slate-400">
              آخر قرار: {fmtDate(work.decision.decidedAt)}
            </p>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function PublicationCard({
  work,
  busy,
  onDecide,
  onDetails,
}: {
  work: WorkItem;
  busy: boolean;
  onDecide: (d: WorkDecisionKind) => void;
  onDetails: () => void;
}) {
  const cites = primaryCitations(work);
  return (
    <article className={cn(cardShell, "space-y-2.5 p-3.5")}>
      <div className="space-y-1.5">
        <h3 className="text-[15px] font-semibold leading-snug text-slate-900" dir="auto">
          {work.title}
        </h3>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
          <span className="rounded-md bg-slate-50 px-1.5 py-0.5 font-medium tabular-nums text-slate-700 ring-1 ring-slate-200">
            {yearLabel(work.year)}
          </span>
          <span className="rounded-md bg-slate-50 px-1.5 py-0.5 ring-1 ring-slate-200">
            {typeLabel(work.publicationTypeUnified)}
          </span>
        </div>
        {work.venue ? (
          <p className="text-[12px] leading-relaxed text-slate-600" dir="auto">
            {work.venue}
          </p>
        ) : null}
        {work.doi ? (
          <p className="break-all text-[11px] text-slate-500" dir="ltr">
            DOI: {work.doi}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="outline" className="h-7 gap-1 px-2 text-[10px] tabular-nums">
          {cites.value == null || !cites.source
            ? "استشهادات: —"
            : `${fmtNum(cites.value)} · ${sourceLabel(cites.source)}`}
        </Badge>
        <ReviewBadge status={work.reviewStatus} />
        <IntegrityBadge
          status={work.publicationIntegrityStatus}
          notes={translateIntegrityNotes(work.publicationIntegrityNotes)}
        />
      </div>

      {work.sources.length ? (
        <div className="flex flex-wrap gap-1">
          {work.sources.map((s) => (
            <Badge
              key={s.source}
              variant="outline"
              className="border-slate-200 bg-slate-50 text-[10px] text-slate-600"
            >
              <span dir="ltr">{sourceLabel(s.source)}</span>
            </Badge>
          ))}
        </div>
      ) : null}

      <div className="space-y-2 border-t border-slate-100 pt-2.5">
        <DecisionButtons work={work} busy={busy} onDecide={onDecide} compact />
        <Button
          variant="outline"
          onClick={onDetails}
          className="h-11 w-full touch-manipulation text-sm"
        >
          التفاصيل
        </Button>
      </div>
    </article>
  );
}

function FilterFields({
  yearFilter,
  onYearFilterChange,
  sourceFilter,
  setSourceFilter,
  typeFilter,
  setTypeFilter,
  reviewFilter,
  setReviewFilter,
  years,
  sourceOptions,
  typeOptions,
  reviewOptions,
  sortKey,
  toggleSort,
  SortIcon,
}: {
  yearFilter: string;
  onYearFilterChange: (v: string) => void;
  sourceFilter: string;
  setSourceFilter: (v: string) => void;
  typeFilter: string;
  setTypeFilter: (v: string) => void;
  reviewFilter: string;
  setReviewFilter: (v: string) => void;
  years: { list: number[]; hasUnknown: boolean };
  sourceOptions: string[];
  typeOptions: string[];
  reviewOptions: string[];
  sortKey: SortKey;
  toggleSort: (k: SortKey) => void;
  SortIcon: typeof ArrowDown;
}) {
  return (
    <>
      <Select value={yearFilter} onValueChange={onYearFilterChange}>
        <SelectTrigger className="h-11 w-full touch-manipulation sm:h-9" aria-label="السنة">
          <SelectValue placeholder="السنة" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>كل السنوات</SelectItem>
          {years.list.map((y) => (
            <SelectItem key={y} value={String(y)}>
              {y}
            </SelectItem>
          ))}
          {years.hasUnknown ? <SelectItem value="UNKNOWN">غير محدد</SelectItem> : null}
        </SelectContent>
      </Select>

      <Select value={sourceFilter} onValueChange={setSourceFilter}>
        <SelectTrigger className="h-11 w-full touch-manipulation sm:h-9" aria-label="المصدر">
          <SelectValue placeholder="المصدر" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>كل المصادر</SelectItem>
          {sourceOptions.map((s) => (
            <SelectItem key={s} value={s}>
              {sourceLabel(s)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={typeFilter} onValueChange={setTypeFilter}>
        <SelectTrigger className="h-11 w-full touch-manipulation sm:h-9" aria-label="النوع">
          <SelectValue placeholder="النوع" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>كل الأنواع</SelectItem>
          {typeOptions.map((t) => (
            <SelectItem key={t} value={t}>
              {typeLabel(t)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={reviewFilter} onValueChange={setReviewFilter}>
        <SelectTrigger className="h-11 w-full touch-manipulation sm:h-9" aria-label="حالة المراجعة">
          <SelectValue placeholder="حالة المراجعة" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>كل الحالات</SelectItem>
          {reviewOptions.map((r) => (
            <SelectItem key={r} value={r}>
              {REVIEW_STATUS_LABELS[r] ?? r}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <div className="flex gap-1.5">
        <Button
          variant={sortKey === "year" ? "default" : "outline"}
          className={cn(
            "h-11 flex-1 touch-manipulation sm:h-9",
            sortKey === "year" && "bg-blue-600 text-white hover:bg-blue-700"
          )}
          onClick={() => toggleSort("year")}
        >
          السنة {sortKey === "year" ? <SortIcon className="h-3.5 w-3.5" /> : null}
        </Button>
        <Button
          variant={sortKey === "citations" ? "default" : "outline"}
          className={cn(
            "h-11 flex-1 touch-manipulation sm:h-9",
            sortKey === "citations" && "bg-blue-600 text-white hover:bg-blue-700"
          )}
          onClick={() => toggleSort("citations")}
        >
          الاستشهادات {sortKey === "citations" ? <SortIcon className="h-3.5 w-3.5" /> : null}
        </Button>
      </div>
    </>
  );
}

export function PublicationsTable({
  works,
  loading,
  yearFilter,
  onYearFilterChange,
  onDecision,
  pageSize = 20,
}: PublicationsTableProps) {
  const [q, setQ] = useState("");
  const [sourceFilter, setSourceFilter] = useState(ALL);
  const [typeFilter, setTypeFilter] = useState(ALL);
  const [reviewFilter, setReviewFilter] = useState(ALL);
  const [sortKey, setSortKey] = useState<SortKey>("year");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [details, setDetails] = useState<WorkItem | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const years = useMemo(() => {
    const set = new Set<number>();
    let hasUnknown = false;
    for (const w of works) {
      if (w.year == null) hasUnknown = true;
      else set.add(w.year);
    }
    return { list: [...set].sort((a, b) => b - a), hasUnknown };
  }, [works]);

  const sourceOptions = useMemo(
    () => [...new Set(works.flatMap((w) => w.sources.map((s) => s.source)))].sort(),
    [works]
  );
  const typeOptions = useMemo(
    () => [...new Set(works.map((w) => w.publicationTypeUnified || "UNKNOWN"))].sort(),
    [works]
  );
  const reviewOptions = useMemo(
    () => [...new Set(works.map((w) => w.reviewStatus))].sort(),
    [works]
  );

  const citationSortSource = sourceFilter !== ALL ? sourceFilter : "OPENALEX";

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const rows = works.filter((w) => {
      if (yearFilter === "UNKNOWN" ? w.year != null : yearFilter !== ALL && String(w.year) !== yearFilter)
        return false;
      if (sourceFilter !== ALL && !w.sources.some((s) => s.source === sourceFilter)) return false;
      if (typeFilter !== ALL && (w.publicationTypeUnified || "UNKNOWN") !== typeFilter) return false;
      if (reviewFilter !== ALL && w.reviewStatus !== reviewFilter) return false;
      if (needle) {
        const hay = `${w.title} ${w.venue ?? ""} ${w.doi ?? ""}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
    const dir = sortDir === "asc" ? 1 : -1;
    rows.sort((a, b) => {
      const av = sortKey === "year" ? a.year : citationOf(a, citationSortSource);
      const bv = sortKey === "year" ? b.year : citationOf(b, citationSortSource);
      if (av == null && bv == null) return a.title.localeCompare(b.title);
      if (av == null) return 1;
      if (bv == null) return -1;
      return av === bv ? a.title.localeCompare(b.title) : (av - bv) * dir;
    });
    return rows;
  }, [works, q, yearFilter, sourceFilter, typeFilter, reviewFilter, sortKey, sortDir, citationSortSource]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  useEffect(() => {
    setPage(1);
  }, [q, yearFilter, sourceFilter, typeFilter, reviewFilter, sortKey, sortDir]);

  const activeFilterCount = [
    yearFilter !== ALL,
    sourceFilter !== ALL,
    typeFilter !== ALL,
    reviewFilter !== ALL,
    sortKey !== "year" || sortDir !== "desc",
  ].filter(Boolean).length;

  const resetFilters = () => {
    onYearFilterChange(ALL);
    setSourceFilter(ALL);
    setTypeFilter(ALL);
    setReviewFilter(ALL);
    setSortKey("year");
    setSortDir("desc");
    setQ("");
  };

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  const decide = async (id: string, d: WorkDecisionKind) => {
    setBusyId(id);
    try {
      await onDecision(id, d);
    } finally {
      setBusyId(null);
    }
  };

  const exportExcel = () => {
    const rows = filtered.map((w) => {
      const row: Record<string, string | number> = {
        العنوان: w.title,
        السنة: w.year ?? "",
        "المجلة / المنفذ": w.venue ?? "",
        النوع: typeLabel(w.publicationTypeUnified),
        DOI: w.doi ?? "",
      };
      for (const s of ["SCOPUS", "OPENALEX", "SEMANTIC_SCHOLAR", "ORCID"]) {
        const c = citationOf(w, s);
        row[`استشهادات ${sourceLabel(s)}`] = c ?? "";
      }
      row["المصادر"] = w.sources.map((s) => sourceLabel(s.source)).join("، ");
      row["حالة المراجعة"] = REVIEW_STATUS_LABELS[w.reviewStatus] ?? w.reviewStatus;
      row["السلامة العلمية"] = integrityLabel(w.publicationIntegrityStatus);
      row["الرابط"] = workHref(w) ?? "";
      return row;
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    if (!wb.Workbook) wb.Workbook = {};
    wb.Workbook.Views = [{ RTL: true }];
    XLSX.utils.book_append_sheet(wb, ws, "المنشورات");
    XLSX.writeFile(wb, `publications-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const SortIcon = sortDir === "desc" ? ArrowDown : ArrowUp;
  const detailsLive = details ? works.find((w) => w.id === details.id) ?? details : null;

  const filterProps = {
    yearFilter,
    onYearFilterChange,
    sourceFilter,
    setSourceFilter,
    typeFilter,
    setTypeFilter,
    reviewFilter,
    setReviewFilter,
    years,
    sourceOptions,
    typeOptions,
    reviewOptions,
    sortKey,
    toggleSort,
    SortIcon,
  };

  return (
    <div className="min-w-0 max-w-full space-y-3 overflow-x-hidden pb-2">
      <div className={cn(cardShell, "space-y-3 p-3")}>
        <div className="flex flex-col gap-2">
          <div className="relative w-full">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="بحث بالعنوان أو المجلة أو DOI…"
              className="h-11 w-full ps-9 touch-manipulation sm:h-9"
            />
          </div>

          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setFiltersOpen(true)}
              className="relative h-11 flex-1 touch-manipulation sm:hidden"
            >
              <SlidersHorizontal className="h-4 w-4" />
              تصفية
              {activeFilterCount > 0 ? (
                <span className="absolute -top-1.5 end-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-bold text-white">
                  {activeFilterCount}
                </span>
              ) : null}
            </Button>
            <Button
              onClick={exportExcel}
              disabled={!filtered.length}
              className="h-11 flex-1 touch-manipulation bg-blue-600 text-white hover:bg-blue-700 sm:h-9 sm:flex-none"
            >
              <Download className="h-4 w-4" />
              تصدير Excel
            </Button>
          </div>
        </div>

        {/* Desktop filters */}
        <div className="hidden grid-cols-2 gap-2 sm:grid lg:grid-cols-5">
          <FilterFields {...filterProps} />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <p>
            {loading ? "جارٍ التحميل…" : `${fmtNum(filtered.length)} من ${fmtNum(works.length)} منشور`}
          </p>
          {activeFilterCount > 0 ? (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-blue-700 touch-manipulation hover:bg-blue-50"
            >
              <Filter className="h-3.5 w-3.5" />
              إعادة ضبط الفلاتر ({activeFilterCount})
            </button>
          ) : null}
        </div>
      </div>

      {/* Mobile filter bottom sheet */}
      <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
        <SheetContent
          side="bottom"
          className="max-h-[88dvh] gap-0 overflow-hidden rounded-t-2xl p-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          dir="rtl"
        >
          <SheetHeader className="border-b border-slate-100 px-4 pb-3 pt-4 text-right">
            <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-slate-200" aria-hidden />
            <SheetTitle>تصفية المنشورات</SheetTitle>
            <SheetDescription className="text-xs">
              السنة · المصدر · النوع · المراجعة · الترتيب
            </SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4">
            <div className="grid grid-cols-1 gap-3">
              <FilterFields {...filterProps} />
            </div>
          </div>
          <div className="flex gap-2 border-t border-slate-100 px-4 py-3">
            <Button
              variant="outline"
              className="h-11 flex-1 touch-manipulation"
              onClick={() => {
                resetFilters();
              }}
            >
              إعادة ضبط
            </Button>
            <Button
              className="h-11 flex-1 touch-manipulation bg-blue-600 text-white hover:bg-blue-700"
              onClick={() => setFiltersOpen(false)}
            >
              تطبيق
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      {loading && !works.length ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          جارٍ تحميل المنشورات…
        </div>
      ) : !pageRows.length ? (
        <EmptyState>لا توجد منشورات مطابقة.</EmptyState>
      ) : (
        <>
          <div className={cn(cardShell, "hidden overflow-x-auto md:block")}>
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50/80">
                  <TableHead className="min-w-[280px] text-right">المنشور</TableHead>
                  <TableHead className="text-right">السنة</TableHead>
                  <TableHead className="text-right">النوع</TableHead>
                  <TableHead className="text-right">الاستشهادات (حسب المصدر)</TableHead>
                  <TableHead className="text-right">المصادر</TableHead>
                  <TableHead className="text-right">المراجعة</TableHead>
                  <TableHead className="text-right">السلامة</TableHead>
                  <TableHead className="text-right">إجراءات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pageRows.map((w) => {
                  return (
                    <TableRow key={w.id} className="align-top">
                      <TableCell className="whitespace-normal">
                        <p className="text-sm font-medium leading-snug text-slate-900" dir="auto">
                          {w.title}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-500" dir="auto">
                          {w.venue || "—"}
                          {w.doi ? (
                            <>
                              <span className="mx-1 text-slate-300">·</span>
                              <span dir="ltr">{w.doi}</span>
                            </>
                          ) : null}
                        </p>
                        <Button
                          variant="link"
                          size="sm"
                          className="mt-0.5 h-auto px-0 text-[11px] text-blue-600"
                          onClick={() => setDetails(w)}
                        >
                          التفاصيل
                        </Button>
                      </TableCell>
                      <TableCell className="tabular-nums text-sm">{yearLabel(w.year)}</TableCell>
                      <TableCell className="text-xs">{typeLabel(w.publicationTypeUnified)}</TableCell>
                      <TableCell>
                        <CitationsCell work={w} />
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {w.sources.map((s) => (
                            <Badge
                              key={s.source}
                              variant="outline"
                              className="border-slate-200 bg-slate-50 text-[10px] text-slate-600"
                            >
                              <span dir="ltr">{sourceLabel(s.source)}</span>
                            </Badge>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell>
                        <ReviewBadge status={w.reviewStatus} />
                      </TableCell>
                      <TableCell>
                        <IntegrityBadge
                          status={w.publicationIntegrityStatus}
                          notes={translateIntegrityNotes(w.publicationIntegrityNotes)}
                        />
                      </TableCell>
                      <TableCell>
                        <DecisionButtons
                          work={w}
                          busy={busyId === w.id}
                          onDecide={(d) => decide(w.id, d)}
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          <div className="space-y-3 md:hidden">
            {pageRows.map((w) => (
              <PublicationCard
                key={w.id}
                work={w}
                busy={busyId === w.id}
                onDecide={(d) => decide(w.id, d)}
                onDetails={() => setDetails(w)}
              />
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <Button
              variant="outline"
              disabled={safePage <= 1}
              onClick={() => setPage(safePage - 1)}
              className="h-11 min-w-11 touch-manipulation px-3 sm:h-9"
            >
              <ChevronRight className="h-4 w-4" />
              <span className="hidden xs:inline sm:inline">السابق</span>
            </Button>
            <span className="text-xs tabular-nums text-slate-600">
              صفحة {safePage} من {totalPages}
            </span>
            <Button
              variant="outline"
              disabled={safePage >= totalPages}
              onClick={() => setPage(safePage + 1)}
              className="h-11 min-w-11 touch-manipulation px-3 sm:h-9"
            >
              <span className="hidden xs:inline sm:inline">التالي</span>
              <ChevronLeft className="h-4 w-4" />
            </Button>
          </div>
        </>
      )}

      <WorkDetailsSheet
        work={detailsLive}
        open={Boolean(details)}
        onOpenChange={(v) => {
          if (!v) setDetails(null);
        }}
        busy={detailsLive ? busyId === detailsLive.id : false}
        onDecide={(d) => {
          if (detailsLive) void decide(detailsLive.id, d);
        }}
      />
    </div>
  );
}
