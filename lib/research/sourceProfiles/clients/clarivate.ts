import { fetchJson, metric, SourceHttpError, toFiniteNumber } from "../http";
import type {
  ClarivateCoreMetrics,
  ClarivateProfileSummary,
  FetchOutcome,
  NullableMetric,
} from "../types";

function unavailable(reason: string): NullableMetric {
  return { value: null, available: false, reason };
}

function emptyCore(reason: string): ClarivateCoreMetrics {
  return {
    hIndex: unavailable(reason),
    publications: unavailable(reason),
    sumTimesCited: unavailable(reason),
    citingArticles: unavailable(reason),
    sumTimesCitedWithoutSelf: unavailable(reason),
    citingArticlesWithoutSelf: unavailable(reason),
    sumTimesCitedByPatents: unavailable(reason),
    citingPatents: unavailable(reason),
    sumTimesCitedByPolicy: unavailable(reason),
    citingPolicyDocuments: unavailable(reason),
  };
}

function emptySummary(reason: string): ClarivateProfileSummary {
  return {
    totalDocuments: unavailable(reason),
    publicationsIndexedInWos: unavailable(reason),
    coreCollectionPublications: unavailable(reason),
    preprints: unavailable(reason),
    dissertationsOrTheses: unavailable(reason),
    nonIndexedPublications: unavailable(reason),
    verifiedPeerReviews: unavailable(reason),
    verifiedEditorRecords: unavailable(reason),
    awardedGrants: unavailable(reason),
  };
}

function clarivateApiKey(): string | null {
  return (
    process.env.CLARIVATE_API_KEY?.trim() ||
    process.env.WOS_RESEARCHER_API_KEY?.trim() ||
    process.env.WEB_OF_SCIENCE_API_KEY?.trim() ||
    null
  );
}

/**
 * Web of Science Researcher API (Clarivate).
 * Maps only fields actually returned; website-only Profile Summary fields stay unavailable.
 */
export async function fetchClarivateSource(
  researcherId: string
): Promise<FetchOutcome> {
  const rid = researcherId.trim().toUpperCase();
  if (!rid) {
    return {
      status: "MISSING_LINK",
      externalId: "",
      errorCode: "MISSING_RESEARCHER_ID",
      errorMessage: "لم تتم إضافة ResearcherID لـ Web of Science في الروابط.",
      payload: null,
    };
  }

  const profileUrl = `https://www.webofscience.com/wos/author/rid/${encodeURIComponent(rid)}`;
  const apiKey = clarivateApiKey();
  if (!apiKey) {
    return {
      status: "UNAVAILABLE",
      externalId: rid,
      errorCode: "MISSING_API_KEY",
      errorMessage:
        "مفتاح Clarivate Researcher API غير مُعدّ (CLARIVATE_API_KEY). الاشتراك والترخيص مطلوبان.",
      payload: {
        source: "WEB_OF_SCIENCE",
        externalId: rid,
        profileUrl,
        displayName: null,
        core: emptyCore("missing_api_key"),
        profileSummary: emptySummary("missing_api_key"),
        apiNotes: [
          "واجهة Web of Science Researcher API مدفوعة وتتطلب ترخيصاً من Clarivate.",
          "لا تُستخدم OpenAlex أو مصادر بديلة لتعويض بيانات Clarivate.",
        ],
      },
    };
  }

  try {
    const data = await fetchJson<Record<string, unknown>>(
      `https://api.clarivate.com/apis/wos-researcher/researchers/${encodeURIComponent(rid)}`,
      {
        headers: {
          Accept: "application/json",
          "X-ApiKey": apiKey,
        },
      }
    );

    const metrics =
      (data.metrics as Record<string, unknown> | undefined) ||
      (data.Metrics as Record<string, unknown> | undefined) ||
      {};
    const counts =
      (data.counts as Record<string, unknown> | undefined) ||
      (data.documentCounts as Record<string, unknown> | undefined) ||
      {};

    const pick = (...keys: string[]): number | null => {
      for (const key of keys) {
        const v = toFiniteNumber(metrics[key] ?? counts[key] ?? data[key]);
        if (v != null) return v;
      }
      return null;
    };

    const missingApi = "not_returned_by_researcher_api";
    const core: ClarivateCoreMetrics = {
      hIndex: metric(pick("hIndex", "h-index", "hindex"), missingApi),
      publications: metric(
        pick("documents", "publications", "publicationCount", "totalDocuments"),
        missingApi
      ),
      sumTimesCited: metric(
        pick("timesCited", "totalTimesCited", "sumTimesCited", "citations"),
        missingApi
      ),
      citingArticles: metric(
        pick("citingArticles", "citingPublications", "totalCitingPublications"),
        missingApi
      ),
      sumTimesCitedWithoutSelf: metric(
        pick(
          "timesCitedWithoutSelfCitations",
          "timesCitedExcludingSelf",
          "sumTimesCitedWithoutSelf"
        ),
        missingApi
      ),
      citingArticlesWithoutSelf: metric(
        pick(
          "citingArticlesWithoutSelfCitations",
          "citingPublicationsWithoutSelf",
          "citingArticlesExcludingSelf"
        ),
        missingApi
      ),
      sumTimesCitedByPatents: metric(
        pick("timesCitedByPatents", "sumTimesCitedByPatents"),
        missingApi
      ),
      citingPatents: metric(pick("citingPatents"), missingApi),
      sumTimesCitedByPolicy: metric(
        pick("timesCitedByPolicy", "sumTimesCitedByPolicy"),
        missingApi
      ),
      citingPolicyDocuments: metric(
        pick("citingPolicyDocuments", "citingPolicy"),
        missingApi
      ),
    };

    const profileSummary: ClarivateProfileSummary = {
      totalDocuments: metric(
        pick("totalDocuments", "documents", "publicationCount"),
        missingApi
      ),
      publicationsIndexedInWos: metric(
        pick("wosPublications", "publicationsIndexedInWos", "documents"),
        missingApi
      ),
      coreCollectionPublications: metric(
        pick("coreCollectionPublications", "coreCollectionDocuments"),
        missingApi
      ),
      // Website Profile Summary extras are often not exposed via Researcher API.
      preprints: unavailable("not_documented_in_researcher_api"),
      dissertationsOrTheses: unavailable("not_documented_in_researcher_api"),
      nonIndexedPublications: unavailable("not_documented_in_researcher_api"),
      verifiedPeerReviews: metric(
        pick("peerReviews", "verifiedPeerReviews"),
        "not_documented_in_researcher_api"
      ),
      verifiedEditorRecords: metric(
        pick("editorRecords", "verifiedEditorRecords"),
        "not_documented_in_researcher_api"
      ),
      awardedGrants: metric(
        pick("awardedGrants", "grants"),
        "not_documented_in_researcher_api"
      ),
    };

    const displayName =
      (typeof data.fullName === "string" && data.fullName) ||
      (typeof data.name === "string" && data.name) ||
      null;

    return {
      status: "READY",
      externalId: rid,
      errorCode: null,
      errorMessage: null,
      payload: {
        source: "WEB_OF_SCIENCE",
        externalId: rid,
        profileUrl,
        displayName,
        core,
        profileSummary,
        apiNotes: [
          "تُعرض فقط الحقول التي أعادتها Researcher API فعلياً.",
          "مؤشرات براءات الاختراع والسياسات ومكوّنات Profile Summary الإضافية قد تتطلب اشتراكاً/حقولاً غير متاحة في الخطة الحالية.",
        ],
      },
    };
  } catch (err) {
    const e = err instanceof SourceHttpError ? err : null;
    const reason =
      e?.code === "UNAUTHORIZED"
        ? "مفتاح Clarivate غير مخوّل أو الاشتراك لا يشمل Researcher API."
        : e?.code === "NOT_FOUND"
          ? "لم يُعثر على ResearcherID في Web of Science."
          : e?.code === "RATE_LIMITED"
            ? "تجاوز حد طلبات Clarivate. أعد المحاولة لاحقاً."
            : "تعذر جلب بيانات Web of Science.";

    return {
      status: "UNAVAILABLE",
      externalId: rid,
      errorCode: e?.code ?? "CLARIVATE_FETCH_FAILED",
      errorMessage: reason,
      payload: {
        source: "WEB_OF_SCIENCE",
        externalId: rid,
        profileUrl,
        displayName: null,
        core: emptyCore(e?.code ?? "fetch_failed"),
        profileSummary: emptySummary(e?.code ?? "fetch_failed"),
        apiNotes: [reason],
      },
    };
  }
}
