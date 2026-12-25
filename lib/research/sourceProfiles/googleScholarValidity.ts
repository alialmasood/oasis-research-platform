import type { GoogleScholarPayload, GoogleScholarPublication } from "./types";

/**
 * نصوص واجهة Google Scholar وصفحات التحقق ("Please enable JavaScript…") ليست بحوثاً.
 * كل بحث في صفحة الباحث يحمل رابط اقتباس، أو سنة، أو عدد استشهادات.
 */
export function isRealScholarPublication(p: GoogleScholarPublication): boolean {
  if (!p.title?.trim()) return false;
  return (
    /view_op=view_citation|citation_for_view=/i.test(p.url ?? "") ||
    p.year != null ||
    p.citedBy != null
  );
}

/** هل هذه صفحة ملف باحث فعلاً، أم صفحة تحقق/خطأ أعادتها Google برمز 200؟ */
export function isScholarProfileHtml(html: string): boolean {
  return /id=["']?(gsc_prf_in|gsc_rsb_st)["'\s>]/i.test(html);
}

export function hasScholarMetrics(m: {
  citationsAll: unknown;
  hIndexAll: unknown;
  i10IndexAll: unknown;
}): boolean {
  return [m.citationsAll, m.hIndexAll, m.i10IndexAll].some((v) =>
    v !== null && typeof v === "object"
      ? (v as { value?: unknown }).value != null
      : v != null
  );
}

/**
 * ينظّف بيانات محفوظة سابقاً: يحذف السجلات الوهمية، ويعيد null إن لم يبقَ
 * أي مؤشر أو بحث حقيقي (أي أن الجلب السابق لم ينجح أصلاً).
 */
export function cleanScholarPayload(
  payload: GoogleScholarPayload
): GoogleScholarPayload | null {
  if (payload.metricsSource === "unavailable") return payload;
  const all = Array.isArray(payload.publications) ? payload.publications : [];
  const publications = all.filter(isRealScholarPublication);
  if (publications.length === 0 && !hasScholarMetrics(payload)) return null;
  if (publications.length === all.length) return payload;
  return {
    ...payload,
    publications,
    publicationsRetrieved: publications.length,
  };
}
