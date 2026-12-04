import { fetchJson, metric, SourceHttpError, toFiniteNumber } from "../http";
import type {
  FetchOutcome,
  NullableMetric,
  ScopusDocumentRecord,
  ScopusPayload,
} from "../types";

function unavailable(reason: string): NullableMetric {
  return { value: null, available: false, reason };
}

function profileUrl(id: string): string {
  return `https://www.scopus.com/authid/detail.uri?authorId=${encodeURIComponent(id)}`;
}

function emptyMetrics(reason: string) {
  return {
    citationsCount: unavailable(reason),
    citingDocumentsCount: unavailable(reason),
    documentsCount: unavailable(reason),
    hIndex: unavailable(reason),
  };
}

function basePayload(
  id: string,
  partial: Partial<ScopusPayload> &
    Pick<
      ScopusPayload,
      | "citationsCount"
      | "citingDocumentsCount"
      | "documentsCount"
      | "hIndex"
      | "metricsSource"
    >
): ScopusPayload {
  return {
    source: "SCOPUS",
    externalId: id,
    profileUrl: profileUrl(id),
    displayName: null,
    documents: [],
    documentsTotalReported: null,
    documentsRetrieved: 0,
    documentsTruncated: false,
    documentsError: null,
    notes: [],
    ...partial,
  };
}

type SearchEntry = {
  "dc:title"?: string;
  "prism:coverDate"?: string;
  "prism:doi"?: string;
  "prism:url"?: string;
  "prism:publicationName"?: string;
  "prism:aggregationType"?: string;
  eid?: string;
  "citedby-count"?: string | number;
  link?: Array<{ "@ref"?: string; "@href"?: string }>;
};

async function fetchScopusDocuments(
  authorId: string,
  apiKey: string
): Promise<{
  documents: ScopusDocumentRecord[];
  totalReported: number | null;
  truncated: boolean;
  error: string | null;
}> {
  const pageSize = 25;
  const maxPages = 8; // hard cap 200 — protect rate limits
  const documents: ScopusDocumentRecord[] = [];
  let totalReported: number | null = null;

  try {
    for (let page = 0; page < maxPages; page += 1) {
      const start = page * pageSize;
      const data = await fetchJson<{
        "search-results"?: {
          "opensearch:totalResults"?: string;
          entry?: SearchEntry[] | SearchEntry;
        };
      }>(
        `https://api.elsevier.com/content/search/scopus?query=AU-ID(${encodeURIComponent(authorId)})&count=${pageSize}&start=${start}&sort=-coverDate`,
        {
          headers: {
            Accept: "application/json",
            "X-ELS-APIKey": apiKey,
          },
          timeoutMs: 30_000,
        }
      );

      const results = data["search-results"];
      if (page === 0) {
        totalReported = toFiniteNumber(results?.["opensearch:totalResults"]);
      }
      const raw = results?.entry;
      const entries = !raw ? [] : Array.isArray(raw) ? raw : [raw];
      if (!entries.length) break;

      for (const row of entries) {
        const title = row["dc:title"]?.trim();
        if (!title) continue;
        const coverDate = row["prism:coverDate"]?.trim() || null;
        const yearRaw = coverDate?.slice(0, 4);
        const year = yearRaw ? Number.parseInt(yearRaw, 10) : NaN;
        const doi = row["prism:doi"]?.trim() || null;
        const scopusLink =
          row.link?.find((l) => l["@ref"] === "scopus")?.["@href"] ||
          row["prism:url"] ||
          null;
        documents.push({
          title,
          year: Number.isFinite(year) ? year : null,
          coverDate,
          doi,
          eid: row.eid?.trim() || null,
          citedByCount: toFiniteNumber(row["citedby-count"]),
          publicationName: row["prism:publicationName"]?.trim() || null,
          aggregationType: row["prism:aggregationType"]?.trim() || null,
          url:
            scopusLink ||
            (doi ? `https://doi.org/${doi}` : null),
        });
      }

      if (totalReported != null && documents.length >= totalReported) break;
      if (entries.length < pageSize) break;
    }

    const truncated =
      totalReported != null && documents.length < totalReported;
    return {
      documents,
      totalReported,
      truncated,
      error: null,
    };
  } catch (err) {
    const e = err instanceof SourceHttpError ? err : null;
    return {
      documents,
      totalReported,
      truncated: false,
      error:
        e?.code === "UNAUTHORIZED"
          ? "لا صلاحية لـ Scopus Search لجلب قائمة الوثائق."
          : e?.code === "RATE_LIMITED"
            ? "تجاوز حد طلبات Scopus أثناء جلب الوثائق."
            : "تعذر جلب قائمة وثائق Scopus.",
    };
  }
}

/**
 * Scopus:
 * - Official author metrics ONLY from Author Retrieval (METRICS).
 * - Document list from Scopus Search by AU-ID (never used to invent H-Index).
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
        "مفتاح Scopus API غير مُعدّ (SCOPUS_API_KEY). لا يمكن قراءة المؤشرات أو الوثائق.",
      payload: basePayload(id, {
        ...emptyMetrics("missing_api_key"),
        metricsSource: "unavailable",
        notes: ["أضف SCOPUS_API_KEY ثم اضغط تحديث."],
      }),
    };
  }

  let metrics = emptyMetrics("pending");
  let metricsSource: ScopusPayload["metricsSource"] = "unavailable";
  let displayName: string | null = null;
  let metricsError: string | null = null;
  const notes: string[] = [];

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
      metrics = emptyMetrics("author_not_found");
      metricsError = "لم يُعثر على ملف المؤلف في Scopus Author Retrieval.";
      notes.push(metricsError);
    } else {
      const given =
        row["author-profile"]?.["preferred-name"]?.["given-name"]?.trim() || "";
      const surname =
        row["author-profile"]?.["preferred-name"]?.surname?.trim() || "";
      displayName = `${given} ${surname}`.trim() || null;
      metrics = {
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
        hIndex: metric(
          toFiniteNumber(row["h-index"]),
          "field_missing_in_metrics_view"
        ),
      };
      metricsSource = "author_retrieval";
      notes.push("المؤشرات الرسمية من Author Retrieval (METRICS).");
    }
  } catch (err) {
    const e = err instanceof SourceHttpError ? err : null;
    metrics = emptyMetrics(e?.code ?? "fetch_failed");
    metricsError =
      e?.code === "UNAUTHORIZED"
        ? "مفتاح Scopus لا يملك صلاحية Author Retrieval (METRICS). لن تُحسب مؤشرات بديلة من Search."
        : e?.code === "RATE_LIMITED"
          ? "تجاوز حد طلبات Scopus عند قراءة المؤشرات."
          : "تعذر جلب مؤشرات Scopus الرسمية.";
    notes.push(metricsError);
  }

  const docs = await fetchScopusDocuments(id, apiKey);
  if (docs.error) notes.push(docs.error);
  else if (docs.truncated) {
    notes.push(
      `تم جلب ${docs.documents.length} من أصل ${docs.totalReported} وثيقة (حد أقصى للحماية من Rate Limit).`
    );
  } else if (docs.documents.length) {
    notes.push(`تم جلب ${docs.documents.length} وثيقة من Scopus Search.`);
  }

  const hasMetrics = metricsSource === "author_retrieval";
  const hasDocs = docs.documents.length > 0;
  const status =
    hasMetrics || hasDocs
      ? "READY"
      : metricsError || docs.error
        ? "UNAVAILABLE"
        : "UNAVAILABLE";

  let errorCode: string | null = null;
  let errorMessage: string | null = null;
  if (hasMetrics && docs.error) {
    errorCode = "DOCUMENTS_PARTIAL";
    errorMessage = docs.error;
  } else if (!hasMetrics && hasDocs) {
    errorCode = "METRICS_UNAVAILABLE";
    errorMessage =
      "المؤشرات الرسمية غير متاحة بمفتاح Author Retrieval الحالي. تم جلب قائمة الوثائق من Scopus Search.";
  } else if (!hasMetrics && !hasDocs) {
    errorCode = "SCOPUS_UNAVAILABLE";
    errorMessage = metricsError || docs.error;
  }

  return {
    status,
    externalId: id,
    errorCode,
    errorMessage,
    payload: {
      source: "SCOPUS",
      externalId: id,
      profileUrl: profileUrl(id),
      displayName,
      ...metrics,
      metricsSource,
      documents: docs.documents,
      documentsTotalReported: docs.totalReported,
      documentsRetrieved: docs.documents.length,
      documentsTruncated: docs.truncated,
      documentsError: docs.error,
      notes,
    },
  };
}
