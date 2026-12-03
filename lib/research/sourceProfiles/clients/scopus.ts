import { fetchJson, metric, SourceHttpError, toFiniteNumber } from "../http";
import type { FetchOutcome, NullableMetric } from "../types";

function unavailable(reason: string): NullableMetric {
  return { value: null, available: false, reason };
}

/**
 * Official Scopus Author Retrieval metrics only.
 * Does NOT fall back to Search API or local H-Index calculation.
 */
export async function fetchScopusSource(
  authorId: string
): Promise<FetchOutcome> {
  const id = authorId.trim();
  if (!id) {
    return {
      status: "MISSING_LINK",
      externalId: "",
      errorCode: "MISSING_SCOPUS_AUTHOR_ID",
      errorMessage: "لم تتم إضافة Scopus Author ID في الروابط البحثية.",
      payload: null,
    };
  }

  const apiKey =
    process.env.SCOPUS_API_KEY?.trim() || process.env.ELSEVIER_API_KEY?.trim();
  if (!apiKey) {
    return {
      status: "UNAVAILABLE",
      externalId: id,
      errorCode: "MISSING_API_KEY",
      errorMessage:
        "مفتاح Scopus API غير مُعدّ (SCOPUS_API_KEY). لا يمكن قراءة المؤشرات الرسمية.",
      payload: {
        source: "SCOPUS",
        externalId: id,
        profileUrl: `https://www.scopus.com/authid/detail.uri?authorId=${encodeURIComponent(id)}`,
        displayName: null,
        citationsCount: unavailable("missing_api_key"),
        citingDocumentsCount: unavailable("missing_api_key"),
        documentsCount: unavailable("missing_api_key"),
        hIndex: unavailable("missing_api_key"),
      },
    };
  }

  try {
    const data = await fetchJson<{
      "author-retrieval-response"?: Array<{
        "h-index"?: string | number;
        coredata?: {
          "citation-count"?: string | number;
          "cited-by-count"?: string | number;
          "document-count"?: string | number;
        };
        "author-profile"?: {
          "preferred-name"?: { "given-name"?: string; surname?: string };
        };
      }>;
    }>(
      `https://api.elsevier.com/content/author/author_id/${encodeURIComponent(id)}?view=METRICS`,
      {
        headers: {
          Accept: "application/json",
          "X-ELS-APIKey": apiKey,
        },
      }
    );

    const row = data["author-retrieval-response"]?.[0];
    if (!row) {
      return {
        status: "UNAVAILABLE",
        externalId: id,
        errorCode: "AUTHOR_NOT_FOUND",
        errorMessage: "لم يُعثر على ملف المؤلف في Scopus Author Retrieval.",
        payload: {
          source: "SCOPUS",
          externalId: id,
          profileUrl: `https://www.scopus.com/authid/detail.uri?authorId=${encodeURIComponent(id)}`,
          displayName: null,
          citationsCount: unavailable("author_not_found"),
          citingDocumentsCount: unavailable("author_not_found"),
          documentsCount: unavailable("author_not_found"),
          hIndex: unavailable("author_not_found"),
        },
      };
    }

    const given =
      row["author-profile"]?.["preferred-name"]?.["given-name"]?.trim() || "";
    const surname =
      row["author-profile"]?.["preferred-name"]?.surname?.trim() || "";

    return {
      status: "READY",
      externalId: id,
      errorCode: null,
      errorMessage: null,
      payload: {
        source: "SCOPUS",
        externalId: id,
        profileUrl: `https://www.scopus.com/authid/detail.uri?authorId=${encodeURIComponent(id)}`,
        displayName: `${given} ${surname}`.trim() || null,
        citationsCount: metric(
          toFiniteNumber(row.coredata?.["citation-count"]),
          "field_missing_in_metrics_view"
        ),
        citingDocumentsCount: metric(
          toFiniteNumber(row.coredata?.["cited-by-count"]),
          "field_missing_in_metrics_view"
        ),
        documentsCount: metric(
          toFiniteNumber(row.coredata?.["document-count"]),
          "field_missing_in_metrics_view"
        ),
        hIndex: metric(toFiniteNumber(row["h-index"]), "field_missing_in_metrics_view"),
      },
    };
  } catch (err) {
    const e = err instanceof SourceHttpError ? err : null;
    const unauthorized = e?.code === "UNAUTHORIZED";
    const reason = unauthorized
      ? "مفتاح Scopus لا يملك صلاحية Author Retrieval (METRICS). ظهر سابقاً HTTP 401 بينما Search قد ينجح — لا تُعرض مؤشرات بديلة كرسمية."
      : e?.code === "RATE_LIMITED"
        ? "تجاوز حد طلبات Scopus. أعد المحاولة لاحقاً."
        : "تعذر جلب مؤشرات Scopus الرسمية.";

    return {
      status: "UNAVAILABLE",
      externalId: id,
      errorCode: e?.code ?? "SCOPUS_FETCH_FAILED",
      errorMessage: reason,
      payload: {
        source: "SCOPUS",
        externalId: id,
        profileUrl: `https://www.scopus.com/authid/detail.uri?authorId=${encodeURIComponent(id)}`,
        displayName: null,
        citationsCount: unavailable(e?.code ?? "fetch_failed"),
        citingDocumentsCount: unavailable(e?.code ?? "fetch_failed"),
        documentsCount: unavailable(e?.code ?? "fetch_failed"),
        hIndex: unavailable(e?.code ?? "fetch_failed"),
      },
    };
  }
}
