import { extractOrcid } from "@/lib/research/externalProfileMetrics";
import { normalizeDoi } from "@/lib/research/intelligence/normalize";
import { fetchJson, metric, SourceHttpError, toFiniteNumber } from "../http";
import type { FetchOutcome, OpenAlexPayload, OpenAlexWorkRecord } from "../types";
import { fetchOrcidSource } from "./orcid";

const API = "https://api.openalex.org";
/** حجم الصفحة الافتراضي في OpenAlex، فتكفي صفحة واحدة لكل دفعة. */
const DOI_BATCH = 25;

type YearCount = { year?: number; cited_by_count?: number };

type AuthorRow = {
  id?: string;
  display_name?: string;
  works_count?: number;
  cited_by_count?: number;
  summary_stats?: { h_index?: number; i10_index?: number };
  counts_by_year?: YearCount[];
};

type WorkRow = {
  id?: string;
  doi?: string | null;
  display_name?: string | null;
  publication_year?: number | null;
  cited_by_count?: number;
  counts_by_year?: YearCount[];
};

function openAlexUrl(path: string, params: Record<string, string>): string {
  const query = new URLSearchParams(params);
  const key = process.env.OPENALEX_API_KEY?.trim();
  if (key) query.set("api_key", key);
  return `${API}${path}?${query}`;
}

export function computeIndexes(citedBy: readonly number[]): {
  citations: number;
  hIndex: number;
  i10Index: number;
} {
  const sorted = [...citedBy].sort((a, b) => b - a);
  return {
    citations: sorted.reduce((sum, c) => sum + c, 0),
    hIndex: sorted.filter((c, i) => c >= i + 1).length,
    i10Index: sorted.filter((c) => c >= 10).length,
  };
}

function sumByYear(rows: Array<YearCount[] | undefined>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const { year, cited_by_count: count } of rows.flatMap((r) => r ?? [])) {
    if (year && count) out[year] = (out[year] ?? 0) + count;
  }
  return out;
}

function fromAuthor(orcid: string, author: AuthorRow): OpenAlexPayload {
  const missing = "غير متوفر في OpenAlex";
  return {
    source: "OPENALEX",
    externalId: orcid,
    profileUrl: author.id ?? `https://orcid.org/${orcid}`,
    displayName: author.display_name ?? null,
    citations: metric(toFiniteNumber(author.cited_by_count), missing),
    hIndex: metric(toFiniteNumber(author.summary_stats?.h_index), missing),
    i10Index: metric(toFiniteNumber(author.summary_stats?.i10_index), missing),
    worksCount: author.works_count ?? 0,
    citationsByYear: sumByYear([author.counts_by_year]),
    metricsSource: "author",
    doisRequested: 0,
    works: [],
  };
}

async function fetchWorksByDoi(dois: string[]): Promise<OpenAlexWorkRecord[]> {
  const found = new Map<string, OpenAlexWorkRecord>();
  for (let i = 0; i < dois.length; i += DOI_BATCH) {
    const batch = dois.slice(i, i + DOI_BATCH);
    const data = await fetchJson<{ results?: WorkRow[] }>(
      openAlexUrl("/works", { filter: `doi:${batch.join("|")}` })
    );
    for (const row of data.results ?? []) {
      const doi = normalizeDoi(row.doi);
      if (!doi) continue;
      const citedBy = toFiniteNumber(row.cited_by_count) ?? 0;
      // قد يسجَّل DOI نفسه مرتين في OpenAlex: لا يُحسب إلا مرة واحدة.
      if ((found.get(doi)?.citedBy ?? -1) >= citedBy) continue;
      found.set(doi, {
        doi,
        title: row.display_name?.trim() || doi,
        year: row.publication_year ?? null,
        citedBy,
        url: `https://doi.org/${doi}`,
        citationsByYear: sumByYear([row.counts_by_year]),
      });
    }
  }
  return [...found.values()].sort((a, b) => b.citedBy - a.citedBy);
}

function failure(
  externalId: string,
  status: "MISSING_LINK" | "UNAVAILABLE" | "ERROR",
  errorCode: string,
  errorMessage: string
): FetchOutcome {
  return { status, externalId, errorCode, errorMessage, payload: null };
}

/**
 * مؤشرات الباحث من OpenAlex:
 * 1) ملف المؤلف المرتبط برقم ORCID إن وُجد.
 * 2) وإلا تُحسب من استشهادات بحوثه نفسها بأرقام DOI (من ORCID ومن Scopus).
 * لا نبحث بالاسم أبداً، فقد يعيد أرقام باحث آخر.
 */
export async function fetchOpenAlexSource(
  rawOrcid: string,
  /** تُقرأ بعد جلب ORCID كي تشمل وثائق Scopus التي وصلت أثناءه. */
  loadExtraDois: () => Promise<readonly string[]> = async () => []
): Promise<FetchOutcome> {
  const orcid = extractOrcid(rawOrcid);
  if (!orcid) {
    return failure("", "MISSING_LINK", "INVALID_ORCID", "معرّف ORCID غير صالح.");
  }

  try {
    const authors = await fetchJson<{ results?: AuthorRow[] }>(
      openAlexUrl("/authors", { filter: `orcid:${orcid}` })
    );
    const author = (authors.results ?? []).sort(
      (a, b) => (b.works_count ?? 0) - (a.works_count ?? 0)
    )[0];
    if (author?.works_count) {
      return {
        status: "READY",
        externalId: orcid,
        errorCode: null,
        errorMessage: null,
        payload: fromAuthor(orcid, author),
      };
    }

    const orcidOutcome = await fetchOrcidSource(orcid);
    if (orcidOutcome.payload?.source !== "ORCID") {
      // قائمة ناقصة تعطي مؤشرات أقل من الحقيقة، فلا نحسب منها.
      return failure(
        orcid,
        "ERROR",
        "ORCID_FETCH_FAILED",
        "تعذر جلب قائمة بحوثك من ORCID لحساب المؤشرات. أعد المحاولة لاحقاً."
      );
    }
    const extraDois = await loadExtraDois();
    const dois = [
      ...new Set(
        [...orcidOutcome.payload.works.map((w) => w.doi), ...extraDois]
          .map((d) => normalizeDoi(d))
          // الفاصلة و| رموز خاصة في صيغة فلاتر OpenAlex.
          .filter((d): d is string => Boolean(d) && !/[,|]/.test(d!))
      ),
    ];
    if (!dois.length) {
      return failure(
        orcid,
        "UNAVAILABLE",
        "OPENALEX_NO_MATCH",
        "لا يوجد في OpenAlex ملف مرتبط برقم ORCID هذا، ولا توجد في ORCID بحوث عامة لها رقم DOI. أضف بحوثك إلى ORCID واجعلها عامة (Everyone) ثم اضغط تحديث."
      );
    }

    const works = await fetchWorksByDoi(dois);
    if (!works.length) {
      return failure(
        orcid,
        "UNAVAILABLE",
        "OPENALEX_NO_MATCH",
        "لم يُعثر في OpenAlex على أي من بحوثك المسجلة بأرقام DOI."
      );
    }
    const totals = computeIndexes(works.map((w) => w.citedBy));
    const byYear: Record<string, number> = {};
    for (const work of works) {
      for (const [year, count] of Object.entries(work.citationsByYear)) {
        byYear[year] = (byYear[year] ?? 0) + count;
      }
    }
    return {
      status: "READY",
      externalId: orcid,
      errorCode: null,
      errorMessage: null,
      payload: {
        source: "OPENALEX",
        externalId: orcid,
        profileUrl: `https://orcid.org/${orcid}`,
        displayName: null,
        citations: metric(totals.citations, ""),
        hIndex: metric(totals.hIndex, ""),
        i10Index: metric(totals.i10Index, ""),
        worksCount: works.length,
        citationsByYear: byYear,
        metricsSource: "works",
        doisRequested: dois.length,
        works,
      },
    };
  } catch (err) {
    const code = err instanceof SourceHttpError ? err.code : null;
    if (code === "RATE_LIMITED") {
      return failure(
        orcid,
        "UNAVAILABLE",
        code,
        "انتهى الحد اليومي لطلبات OpenAlex. أعد المحاولة غداً."
      );
    }
    if (code === "UNAUTHORIZED") {
      return failure(
        orcid,
        "ERROR",
        code,
        "رفض OpenAlex الطلب. على إدارة المنصة التحقق من مفتاح OPENALEX_API_KEY."
      );
    }
    return failure(
      orcid,
      "ERROR",
      "OPENALEX_FETCH_FAILED",
      "تعذر الاتصال بـ OpenAlex. أعد المحاولة لاحقاً."
    );
  }
}
