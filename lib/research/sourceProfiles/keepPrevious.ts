import { cleanScholarPayload, hasScholarMetrics } from "./googleScholarValidity";
import type {
  FetchOutcome,
  GoogleScholarPayload,
  ScopusPayload,
  SourcePayload,
} from "./types";

type PreviousRow = {
  externalId: string;
  payload: unknown;
  fetchedAt: Date | null;
  expiresAt: Date | null;
};

/** بيانات فعلية جُلبت سابقاً لنفس المعرّف (لا هيكل فارغ بانتظار الجلب). */
export function usablePreviousPayload(
  row: PreviousRow | null,
  source: SourcePayload["source"],
  externalId: string
): SourcePayload | null {
  if (!row?.fetchedAt || row.externalId !== externalId) return null;
  const payload = row.payload as SourcePayload | null;
  if (!payload || typeof payload !== "object" || payload.source !== source) {
    return null;
  }
  if (payload.source === "ORCID") {
    return Array.isArray(payload.works) ? payload : null;
  }
  if (payload.source === "SCOPUS") {
    if (!Array.isArray(payload.documents)) return null;
    return payload.metricsSource !== "unavailable" || payload.documents.length > 0
      ? payload
      : null;
  }
  if (payload.metricsSource === "unavailable") return null;
  return payload.source === "GOOGLE_SCHOLAR"
    ? cleanScholarPayload(payload)
    : payload;
}

/** جلب ناجح أعاد البحوث دون جدول المؤشرات: نُبقي آخر مؤشرات معروفة بدل "—". */
export function fillScholarGaps(
  next: GoogleScholarPayload,
  previous: GoogleScholarPayload
): GoogleScholarPayload {
  if (hasScholarMetrics(next) || !hasScholarMetrics(previous)) return next;
  return {
    ...next,
    citationsAll: previous.citationsAll,
    citationsRecent: previous.citationsRecent,
    hIndexAll: previous.hIndexAll,
    hIndexRecent: previous.hIndexRecent,
    i10IndexAll: previous.i10IndexAll,
    i10IndexRecent: previous.i10IndexRecent,
    citationsByYear: Object.keys(next.citationsByYear).length
      ? next.citationsByYear
      : previous.citationsByYear,
    notes: [...next.notes, "المؤشرات المعروضة من آخر جلب ناجح."],
  };
}

/**
 * Scopus يُجلب بطلبين مستقلين (المؤشرات والوثائق). إذا نجح أحدهما وفشل الآخر
 * نُكمل الناقص من آخر جلب ناجح بدل عرضه فارغاً.
 */
export function fillScopusGaps(
  next: ScopusPayload,
  previous: ScopusPayload
): ScopusPayload {
  let merged = next;
  if (
    next.metricsSource === "unavailable" &&
    previous.metricsSource !== "unavailable"
  ) {
    merged = {
      ...merged,
      displayName: merged.displayName ?? previous.displayName,
      citationsCount: previous.citationsCount,
      citingDocumentsCount: previous.citingDocumentsCount,
      documentsCount: previous.documentsCount,
      hIndex: previous.hIndex,
      metricsSource: previous.metricsSource,
      notes: [...merged.notes, "المؤشرات المعروضة من آخر جلب ناجح."],
    };
  }
  if (
    next.documentsError &&
    previous.documents.length > next.documents.length
  ) {
    merged = {
      ...merged,
      documents: previous.documents,
      documentsTotalReported: previous.documentsTotalReported,
      documentsRetrieved: previous.documentsRetrieved,
      documentsTruncated: previous.documentsTruncated,
      notes: [...merged.notes, "قائمة الوثائق المعروضة من آخر جلب ناجح."],
    };
  }
  return merged;
}

export type SettledWrite = {
  status: string;
  payload: SourcePayload | Record<string, never>;
  errorCode: string | null;
  errorMessage: string | null;
  fetchedAt: Date | null;
  expiresAt: Date | null;
  keptPrevious: boolean;
};

/** يقرر ما يُحفظ بعد محاولة الجلب: فشل التحديث لا يمحو بيانات صالحة أبداً. */
export function settleOutcome(args: {
  outcome: FetchOutcome;
  previousRow: PreviousRow | null;
  previousPayload: SourcePayload | null;
  now: Date;
  ttlMs: number;
}): SettledWrite {
  const { outcome, previousRow, previousPayload, now, ttlMs } = args;

  if (outcome.status !== "READY" && previousPayload && previousRow) {
    return {
      status: "READY",
      payload: previousPayload,
      errorCode: outcome.errorCode ?? "REFRESH_FAILED",
      errorMessage: `${outcome.errorMessage ?? "تعذر تحديث المصدر."} تُعرض آخر بيانات ناجحة.`,
      fetchedAt: previousRow.fetchedAt,
      expiresAt: previousRow.expiresAt ?? now,
      keptPrevious: true,
    };
  }

  const payload =
    outcome.payload?.source === "SCOPUS" && previousPayload?.source === "SCOPUS"
      ? fillScopusGaps(outcome.payload, previousPayload)
      : outcome.payload?.source === "GOOGLE_SCHOLAR" &&
          previousPayload?.source === "GOOGLE_SCHOLAR"
        ? fillScholarGaps(outcome.payload, previousPayload)
        : outcome.payload;

  return {
    status: outcome.status,
    payload: payload ?? {},
    errorCode: outcome.errorCode,
    errorMessage: outcome.errorMessage,
    fetchedAt: payload ? now : null,
    expiresAt:
      outcome.status === "READY" ? new Date(now.getTime() + ttlMs) : null,
    keptPrevious: false,
  };
}

const RETRYABLE_ERRORS = new Set([
  "RATE_LIMITED",
  "HTTP_ERROR",
  "ORCID_FETCH_FAILED",
  "OPENALEX_FETCH_FAILED",
  "OPENALEX_NO_MATCH",
  "SCOPUS_UNAVAILABLE",
  "NO_PUBLIC_API",
]);

function isJunkScholarPayload(payload: unknown): boolean {
  const p = payload as Partial<GoogleScholarPayload> | null;
  return (
    p?.source === "GOOGLE_SCHOLAR" &&
    cleanScholarPayload(p as GoogleScholarPayload) === null
  );
}

/**
 * هل يحتاج المصدر تحديثاً تلقائياً عند فتح الصفحة؟
 * بعد كل محاولة (updatedAt) ننتظر مهلة كاملة كي لا يتحول كل فتح للصفحة إلى طلب جديد
 * نحو مصدر يرفضنا.
 */
export function shouldAutoRefresh(args: {
  row: {
    externalId: string;
    status: string;
    payload: unknown;
    errorCode: string | null;
    expiresAt: Date | null;
    updatedAt: Date;
    lockExpiresAt: Date | null;
  } | null;
  externalId: string | null;
  now: Date;
  retryAfterMs: number;
}): boolean {
  const { row, externalId, now, retryAfterMs } = args;
  if (!externalId) return false;
  if (!row) return true;
  if (row.lockExpiresAt && row.lockExpiresAt > now) return false;
  if (row.externalId !== externalId) return true;
  // بيانات Scholar وهمية من إصدار سابق (نص صفحة تحقق): تُجلب من جديد فوراً.
  if (isJunkScholarPayload(row.payload)) return true;
  if (now.getTime() - row.updatedAt.getTime() < retryAfterMs) return false;

  const payload = row.payload as Partial<ScopusPayload> | null;
  const hasPayload = Boolean(payload?.source);
  if (row.expiresAt) {
    if (row.expiresAt <= now) return true;
    // وثائق Scopus موجودة لكن المؤشرات الثلاثة لم تُلتقط بعد.
    return payload?.source === "SCOPUS" && payload.metricsSource === "unavailable";
  }
  if (!hasPayload || row.status === "STALE" || row.status === "SYNCING") {
    return row.status !== "MISSING_LINK";
  }
  return RETRYABLE_ERRORS.has(row.errorCode ?? "");
}
