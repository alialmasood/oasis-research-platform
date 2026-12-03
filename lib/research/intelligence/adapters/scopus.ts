import { adapterFetchJson, withRetries, AdapterHttpError } from "./http";
import type { SourceAdapterInput, SourceAdapterResult } from "./types";

/**
 * Scopus Author Retrieval (metrics). Publications list API is optional/heavier;
 * Phase 2 persists provider-reported author metrics. Works list may be empty
 * when only metrics endpoint is available.
 */
export async function fetchScopusAdapter(
  input: SourceAdapterInput
): Promise<SourceAdapterResult> {
  const fetchedAt = new Date().toISOString();
  const authorId = input.scopusAuthorId?.trim() || null;
  const apiKey =
    process.env.SCOPUS_API_KEY?.trim() || process.env.ELSEVIER_API_KEY?.trim();

  if (!authorId) {
    return empty(
      "UNAVAILABLE",
      "MISSING_SCOPUS_AUTHOR_ID",
      "Scopus Author ID required",
      fetchedAt
    );
  }

  if (!apiKey) {
    return empty(
      "UNAVAILABLE",
      "MISSING_API_KEY",
      "SCOPUS_API_KEY / ELSEVIER_API_KEY not configured",
      fetchedAt
    );
  }

  const toNum = (value: string | number | undefined | null): number | null => {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string" && value.trim() !== "") {
      const n = Number(value);
      return Number.isFinite(n) ? n : null;
    }
    return null;
  };

  try {
    const data = await withRetries(() =>
      adapterFetchJson<{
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
        `https://api.elsevier.com/content/author/author_id/${encodeURIComponent(authorId)}?view=METRICS`,
        {
          headers: {
            Accept: "application/json",
            "X-ELS-APIKey": apiKey,
          },
        }
      )
    );

    const row = data["author-retrieval-response"]?.[0];
    if (!row) {
      return empty("UNAVAILABLE", "AUTHOR_NOT_FOUND", "Scopus author not found", fetchedAt);
    }

    const given = row["author-profile"]?.["preferred-name"]?.["given-name"]?.trim() || "";
    const surname = row["author-profile"]?.["preferred-name"]?.surname?.trim() || "";

    return {
      source: "SCOPUS",
      availability: "AVAILABLE",
      author: {
        externalAuthorId: authorId,
        displayName: `${given} ${surname}`.trim() || null,
        orcid: null,
        source: "SCOPUS",
      },
      providerReported: {
        publicationsCount: toNum(row.coredata?.["document-count"]),
        citationsCount:
          toNum(row.coredata?.["citation-count"]) ??
          toNum(row.coredata?.["cited-by-count"]),
        hIndex: toNum(row["h-index"]),
        i10Index: null,
      },
      works: [],
      truncationStatus: "NOT_TRUNCATED",
      completeness: "FULL",
      errorCode: null,
      sanitizedError: null,
      retryAfter: null,
      fetchedAt,
    };
  } catch (err) {
    const e = err instanceof AdapterHttpError ? err : null;
    // Author Retrieval often unauthorized on limited keys — fall back to Scopus Search.
    if (e?.code === "UNAUTHORIZED" || e?.status === 401 || e?.status === 403) {
      try {
        const search = await withRetries(() =>
          adapterFetchJson<{
            "search-results"?: {
              "opensearch:totalResults"?: string;
              entry?: Array<{
                "dc:title"?: string;
                "prism:coverDate"?: string;
                "prism:doi"?: string;
                "citedby-count"?: string;
              }>;
            };
          }>(
            `https://api.elsevier.com/content/search/scopus?query=AU-ID(${encodeURIComponent(authorId)})&count=25`,
            {
              headers: {
                Accept: "application/json",
                "X-ELS-APIKey": apiKey,
              },
            }
          )
        );
        const total = toNum(search["search-results"]?.["opensearch:totalResults"]);
        const entries = search["search-results"]?.entry ?? [];
        const works = entries
          .map((row) => {
            const title = row["dc:title"]?.trim();
            if (!title) return null;
            const yearRaw = row["prism:coverDate"]?.slice(0, 4);
            const year = yearRaw ? Number.parseInt(yearRaw, 10) : null;
            return {
              title,
              year: Number.isFinite(year as number) ? year : null,
              doi: row["prism:doi"] ?? null,
              citations: toNum(row["citedby-count"]),
              url: row["prism:doi"]
                ? `https://doi.org/${row["prism:doi"]}`
                : null,
              venue: null,
              publicationType: null,
              authors: [] as string[],
              isOpenAccess: null,
              openAlexWorkId: null,
              semanticScholarPaperId: null,
              orcidPutCode: null,
              scopusEid: null,
            };
          })
          .filter((w): w is NonNullable<typeof w> => Boolean(w));

        const truncated =
          total != null && works.length < total;
        return {
          source: "SCOPUS",
          availability: "PARTIAL",
          author: {
            externalAuthorId: authorId,
            displayName: null,
            orcid: null,
            source: "SCOPUS",
          },
          // Official Author Retrieval failed — do not invent provider H/citations
          providerReported: {
            publicationsCount: total,
            citationsCount: null,
            hIndex: null,
            i10Index: null,
          },
          works,
          truncationStatus: truncated ? "TRUNCATED" : "NOT_TRUNCATED",
          completeness: "PARTIAL",
          listCompleteness: truncated ? "LOWER_BOUND" : "PARTIAL",
          providerWorksCount: total,
          retrievedWorksCount: works.length,
          errorCode: "AUTHOR_RETRIEVAL_UNAUTHORIZED_SEARCH_FALLBACK",
          sanitizedError:
            "Scopus Author Retrieval unauthorized; Search fallback only — provider H-Index/citations unavailable; local metrics from Search sample are not official",
          retryAfter: null,
          fetchedAt,
          sourcePagesComplete: !truncated,
        };
      } catch (searchErr) {
        const se = searchErr instanceof AdapterHttpError ? searchErr : null;
        return empty(
          se?.code === "RATE_LIMITED" ? "RATE_LIMITED" : "ERROR",
          se?.code ?? "ERROR",
          se?.message ?? "Scopus search fallback failed",
          fetchedAt,
          se?.retryAfterMs
        );
      }
    }
    return empty(
      e?.code === "RATE_LIMITED" ? "RATE_LIMITED" : "ERROR",
      e?.code ?? "ERROR",
      e?.message ?? "Scopus fetch failed",
      fetchedAt,
      e?.retryAfterMs
    );
  }
}

function empty(
  availability: SourceAdapterResult["availability"],
  errorCode: string,
  sanitizedError: string,
  fetchedAt: string,
  retryAfterMs?: number | null
): SourceAdapterResult {
  return {
    source: "SCOPUS",
    availability,
    author: {
      externalAuthorId: null,
      displayName: null,
      orcid: null,
      source: "SCOPUS",
    },
    providerReported: null,
    works: [],
    truncationStatus: "UNKNOWN",
    completeness: "UNAVAILABLE",
    errorCode,
    sanitizedError,
    retryAfter: retryAfterMs
      ? new Date(Date.now() + retryAfterMs).toISOString()
      : null,
    fetchedAt,
  };
}
