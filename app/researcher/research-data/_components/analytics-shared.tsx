"use client";

import type { ComponentType, ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export type MetricCell = {
  value: number | null;
  completeness?: string | null;
  recordedAt?: string | null;
  calculationScope?: string | null;
  origin?: string | null;
};

export type AnalyticsSource = {
  source: string;
  providerReported?: Record<string, MetricCell | undefined>;
  locallyCalculated?: Record<string, MetricCell | undefined>;
};

export type AnalyticsSourceState = {
  source: string;
  availability: string;
  externalAuthorId?: string | null;
  lastAttemptAt?: string | null;
  lastSuccessfulSyncAt?: string | null;
  lastErrorCode?: string | null;
  sanitizedError?: string | null;
  retryAfter?: string | null;
  completeness?: string | null;
  truncationStatus?: string | null;
};

export type AnnualBucket = {
  year: number | "UNKNOWN";
  publicationsCount: number;
  currentCitationsOfPublications: number | null;
  knownCitationWorks: number;
  unknownCitationWorks: number;
  citationCoveragePercent: number | null;
  averageCitationsKnownOnly: number | null;
  byType?: Record<string, number>;
};

export type AnnualSummary = {
  buckets: AnnualBucket[];
  firstPublicationYear: number | null;
  latestPublicationYear: number | null;
  mostCited?: Array<{ id: string; year: number | null; currentCitations: number }>;
  citationsOccurredByYearAvailable?: boolean;
};

export type AnalyticsPayload = {
  profile: {
    syncStatus: string;
    lastSuccessAt: string | null;
    displayIsStale?: boolean;
    syncActive?: boolean;
    waitReason?: string | null;
    activeJob?: {
      id: string;
      status: string;
      createdAt: string;
      startedAt: string | null;
      attemptCount: number;
      runAfter: string | null;
    } | null;
    lastJob?: {
      id: string;
      status: string;
      trigger: string;
      finishedAt: string | null;
      lastError: string | null;
    } | null;
    completeness: {
      extractedWorksCount: number;
      acceptedWorksCount: number;
      needsReviewCount: number;
      rejectedWorksCount: number;
      knownCitationsCount: number;
      unknownCitationsCount: number;
      citationCoveragePercent: number | null;
      truncationStatus: string;
    };
  };
  publicationCounts: {
    discovered: number;
    accepted: number;
    needsReview: number;
    rejected: number;
    originalResearch: number;
    byUnifiedType: Record<string, number>;
  };
  oasisPreview: {
    publications: number | null;
    citations: number | null;
    hIndex: number | null;
    i10Index: number | null;
    completeness?: string;
  };
  oasisApproved: {
    publicationsCount: { value: number | null };
    citationsCount: { value: number | null };
    hIndex: { value: number | null };
    i10Index: { value: number | null };
  };
  sources: AnalyticsSource[];
  sourceStates: AnalyticsSourceState[];
  annual: AnnualSummary;
  meta?: { verificationIncomplete?: boolean; worksLoaded?: number };
};

export type AnalyticsResponse = {
  mode?: string;
  analytics: AnalyticsPayload;
};

export type WorkSource = {
  source: string;
  citations: number | null;
  url?: string | null;
  lastSeenAt?: string | null;
};

export type WorkItem = {
  id: string;
  title: string;
  year: number | null;
  venue?: string | null;
  publicationType?: string | null;
  publicationTypeUnified?: string | null;
  doi?: string | null;
  reviewStatus: string;
  matchConfidence?: number | null;
  publicationIntegrityStatus?: string | null;
  publicationIntegrityConfidence?: number | null;
  publicationIntegrityNotes?: string | null;
  providerIsRetracted?: boolean | null;
  sources: WorkSource[];
  decision?: { decision: "CONFIRMED" | "REJECTED"; decidedAt?: string } | null;
};

export type WorksResponse = {
  page: number;
  pageSize: number;
  total: number;
  items: WorkItem[];
};

export type WorkDecisionKind = "CONFIRMED" | "REJECTED" | "REVOKE";

/* ------------------------------------------------------------------ */
/* Labels                                                              */
/* ------------------------------------------------------------------ */

export const SOURCE_LABELS: Record<string, string> = {
  SCOPUS: "Scopus",
  OPENALEX: "OpenAlex",
  ORCID: "ORCID",
  SEMANTIC_SCHOLAR: "Semantic Scholar",
  OASIS_CALCULATED: "Oasis",
  WEB_OF_SCIENCE: "Web of Science",
  RESEARCHGATE: "ResearchGate",
  GOOGLE_SCHOLAR: "Google Scholar",
  GOOGLE_SCHOLAR: "Google Scholar",
};

export const sourceLabel = (s: string) => SOURCE_LABELS[s] ?? s;

export const SOURCE_MARK: Record<string, { letter: string; className: string }> = {
  SCOPUS: { letter: "S", className: "bg-orange-50 text-orange-700 border-orange-200" },
  OPENALEX: { letter: "O", className: "bg-sky-50 text-sky-700 border-sky-200" },
  ORCID: { letter: "iD", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  SEMANTIC_SCHOLAR: { letter: "S2", className: "bg-slate-100 text-slate-700 border-slate-200" },
  OASIS_CALCULATED: { letter: "Ω", className: "bg-blue-50 text-blue-700 border-blue-200" },
};

export const METRIC_LABELS: Record<string, string> = {
  PUBLICATIONS_COUNT: "المنشورات",
  CITATIONS_COUNT: "الاستشهادات",
  H_INDEX: "H-Index",
  I10_INDEX: "i10-Index",
};

export const PUBLICATION_TYPE_LABELS: Record<string, string> = {
  ORIGINAL_RESEARCH_ARTICLE: "بحث أصلي",
  REVIEW_ARTICLE: "مقالة مراجعة",
  CONFERENCE_PAPER: "ورقة مؤتمر",
  BOOK: "كتاب",
  BOOK_CHAPTER: "فصل كتاب",
  EDITORIAL: "افتتاحية",
  LETTER: "رسالة",
  CORRECTION: "تصحيح",
  RETRACTION_NOTICE: "إشعار سحب",
  PREPRINT: "نسخة أولية",
  OTHER: "أخرى",
  UNKNOWN: "غير معروف",
  UNKNOWN_TYPE: "غير معروف",
};

export const typeLabel = (t: string | null | undefined) =>
  t ? PUBLICATION_TYPE_LABELS[t] ?? t : "—";

export const REVIEW_STATUS_LABELS: Record<string, string> = {
  AUTO_ACCEPTED: "مقبول تلقائياً",
  NEEDS_REVIEW: "يحتاج مراجعة",
  CONFIRMED_BY_USER: "مؤكد من الباحث",
  REJECTED_BY_USER: "مرفوض من الباحث",
};

export const REVIEW_STATUS_STYLES: Record<string, string> = {
  AUTO_ACCEPTED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  NEEDS_REVIEW: "bg-amber-50 text-amber-800 border-amber-200",
  CONFIRMED_BY_USER: "bg-blue-50 text-blue-700 border-blue-200",
  REJECTED_BY_USER: "bg-slate-50 text-slate-600 border-slate-200",
};

export const AVAILABILITY_LABELS: Record<string, string> = {
  AVAILABLE: "متاح",
  UNAVAILABLE: "غير متاح",
  ERROR: "تعذّر الجلب",
  RATE_LIMITED: "حصة مؤقتة",
  UNSUPPORTED: "غير مدعوم",
  PARTIAL: "جزئي",
};

export const COMPLETENESS_LABELS: Record<string, string> = {
  FULL: "مكتمل",
  PARTIAL: "جزئي",
  LOWER_BOUND: "حد أدنى",
  UNKNOWN: "غير معروف",
  UNAVAILABLE: "غير متاح",
};

export const SYNC_STATUS_LABELS: Record<string, string> = {
  IDLE: "خامل",
  PENDING: "في الانتظار",
  RUNNING: "جارٍ",
  SUCCEEDED: "مكتمل",
  FAILED: "فشل",
  NEEDS_SYNC: "يحتاج مزامنة",
};

const NOTE_AR: Record<string, string> = {
  no_integrity_signals: "لا توجد إشارات سلامة علمية",
  provider_flag_is_retracted: "إشارة سحب من المصدر",
  title_contains_retracted_hint_not_sufficient_alone: "إشارة سحب من العنوان فقط (غير كافية)",
  conflicting_is_retracted_across_sources: "تعارض إشارات السحب بين المصادر",
  no_auto_exclude: "لم يُستبعد تلقائياً",
  not_final_no_accepted_works: "لا أعمال مؤكدة بعد",
  correction_or_erratum_record: "سجل تصحيح / erratum",
  insufficient_without_provider_or_publisher: "غير كافٍ دون تأكيد المصدر",
  kept_as_correction_record_no_auto_exclude: "أُبقي كسجل تصحيح دون استبعاد",
  title_hint_retracted_but_provider_is_retracted_false:
    "العنوان يشير للسحب بينما المصدر ينفيه",
  publisher_confirmed: "تأكيد من الناشر",
  record_is_retraction_notice_not_original: "إشعار سحب وليس البحث الأصلي",
};

const ERROR_AR: Record<string, string> = {
  NOT_FOUND: "لم يُعثر على ملف المؤلف في هذا المصدر",
  RATE_LIMITED: "تم تجاوز حد الطلبات مؤقتاً — أعد المحاولة لاحقاً",
  UNAUTHORIZED: "تعذّر الوصول: تحقق من الربط أو صلاحية المفتاح",
  AUTHOR_RETRIEVAL_UNAUTHORIZED_SEARCH_FALLBACK:
    "تعذّر جلب ملف المؤلف رسمياً؛ اُستخدم البحث كبديل جزئي",
  TIMEOUT: "انتهت مهلة الاتصال بالمصدر",
  NETWORK: "مشكلة اتصال بالمصدر",
  HTTP_ERROR: "استجابة غير متوقعة من المصدر",
  DOI_ENRICHMENT: "أُضيفت بيانات عبر إثراء DOI",
};

export function translateIntegrityNotes(notes: string | null | undefined): string | null {
  if (!notes?.trim()) return null;
  return notes
    .split(";")
    .map((part) => {
      const p = part.trim();
      if (!p) return "";
      const eq = p.match(/^provider_flag_([^=]+)=(true|false)(.*)$/i);
      if (eq) {
        const flag = eq[2] === "true" ? "مسحوب" : "غير مسحوب";
        const rest = eq[3] || "";
        return `إشارة ${sourceLabel(eq[1]!)}: ${flag}${rest}`;
      }
      for (const [k, ar] of Object.entries(NOTE_AR)) {
        if (p === k || p.startsWith(k)) return ar + (p.length > k.length ? p.slice(k.length) : "");
      }
      return p;
    })
    .filter(Boolean)
    .join(" · ");
}

export function translateSourceError(
  code: string | null | undefined,
  sanitized?: string | null
): string | null {
  if (!code && !sanitized) return null;
  if (code && ERROR_AR[code]) return ERROR_AR[code];
  if (sanitized?.startsWith("doi_enrichment:")) return "أُضيفت بيانات عبر إثراء DOI";
  if (code) return `تعذّر جلب البيانات (${code})`;
  return "تعذّر جلب بعض البيانات من المصدر";
}

/** Normalize venue spelling/spacing for grouping identical outlets only. */
export function normalizeVenueKey(venue: string): string {
  return venue
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[^a-z0-9\u0600-\u06ff\s]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function preferVenueDisplay(a: string, b: string): string {
  // Prefer the form with more conventional spacing / length without inventing names
  if (a.length !== b.length) return a.length >= b.length ? a : b;
  return a;
}

/* ------------------------------------------------------------------ */
/* Formatting — null is NEVER rendered as 0                            */
/* ------------------------------------------------------------------ */

export const cardShell =
  "rounded-xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]";

export function fmtNum(v: number | null | undefined, digits = 0): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return v.toLocaleString("en-US", { maximumFractionDigits: digits });
}

export function fmtPercent(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return `${fmtNum(v, 1)}%`;
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("ar", { dateStyle: "medium", timeStyle: "short" });
}

export function yearLabel(y: number | "UNKNOWN" | null | undefined): string {
  if (y == null || y === "UNKNOWN") return "غير محدد";
  return String(y);
}

/* ------------------------------------------------------------------ */
/* UI primitives                                                       */
/* ------------------------------------------------------------------ */

const toneBg = {
  slate: "bg-slate-100 text-slate-600",
  blue: "bg-blue-50 text-blue-700",
  emerald: "bg-emerald-50 text-emerald-700",
  amber: "bg-amber-50 text-amber-700",
} as const;

export function MetricTile({
  label,
  value,
  hint,
  tone = "slate",
  badge,
  icon: Icon,
}: {
  label: string;
  value: string | number | null | undefined;
  hint?: string;
  tone?: keyof typeof toneBg;
  badge?: ReactNode;
  icon?: ComponentType<{ className?: string }>;
}) {
  return (
    <div className={cn(cardShell, "h-full min-w-0 px-3 py-3 sm:px-3.5 sm:py-3.5")}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {Icon ? (
            <span
              className={cn(
                "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                toneBg[tone]
              )}
            >
              <Icon className="h-4 w-4" />
            </span>
          ) : null}
          <p className="text-[11px] font-medium leading-snug text-slate-500">{label}</p>
        </div>
        {badge}
      </div>
      <p
        className="mt-2.5 break-all text-[1.5rem] font-semibold leading-none tracking-tight text-slate-900 tabular-nums sm:text-[2rem]"
        dir="ltr"
        style={{ textAlign: "right" }}
      >
        {value == null || value === "" ? "—" : value}
      </p>
      {hint ? (
        <p className="mt-2 text-[11px] text-slate-400 leading-snug">{hint}</p>
      ) : null}
    </div>
  );
}

export function PreviewBadge() {
  return (
    <Badge variant="outline" className="border-amber-200/80 bg-amber-50 text-amber-800 text-[10px]">
      معاينة
    </Badge>
  );
}

export function ApprovedBadge() {
  return (
    <Badge
      variant="outline"
      className="border-emerald-200/80 bg-emerald-50 text-emerald-800 text-[10px]"
    >
      مؤكد من الباحث
    </Badge>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-8 text-center text-sm text-slate-500">
      {children}
    </div>
  );
}

export function SourceMark({ source }: { source: string }) {
  const m = SOURCE_MARK[source] ?? {
    letter: source.slice(0, 1),
    className: "bg-slate-50 text-slate-600 border-slate-200",
  };
  return (
    <span
      className={cn(
        "inline-flex h-8 w-8 items-center justify-center rounded-lg border text-[11px] font-semibold",
        m.className
      )}
      dir="ltr"
      aria-hidden
    >
      {m.letter}
    </span>
  );
}
