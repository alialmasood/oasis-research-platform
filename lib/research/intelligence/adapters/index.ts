import { fetchOrcidAdapter } from "./orcid";
import { fetchOpenAlexAdapter } from "./openalex";
import { fetchSemanticScholarAdapter } from "./semanticScholar";
import { fetchScopusAdapter } from "./scopus";
import type { SourceAdapterInput, SourceAdapterResult } from "./types";
import type { BibliometricSource } from "../types";

export * from "./types";
export * from "./http";
export { fetchOrcidAdapter, fetchOpenAlexAdapter, fetchSemanticScholarAdapter, fetchScopusAdapter };

const UNSUPPORTED: BibliometricSource[] = ["WEB_OF_SCIENCE", "GOOGLE_SCHOLAR"];

export function unsupportedAdapterResult(
  source: "WEB_OF_SCIENCE" | "GOOGLE_SCHOLAR"
): SourceAdapterResult {
  return {
    source,
    availability: "UNSUPPORTED",
    author: {
      externalAuthorId: null,
      displayName: null,
      orcid: null,
      source,
    },
    providerReported: null,
    works: [],
    truncationStatus: "UNKNOWN",
    completeness: "UNAVAILABLE",
    errorCode: "UNSUPPORTED",
    sanitizedError: `${source} is unsupported in Phase 2`,
    retryAfter: null,
    fetchedAt: new Date().toISOString(),
  };
}

/**
 * Fetch a single source. Prefer this in the worker so budget can be checked
 * before each network call.
 */
export async function fetchOneSourceAdapter(
  source: BibliometricSource,
  input: SourceAdapterInput
): Promise<SourceAdapterResult> {
  switch (source) {
    case "ORCID":
      return fetchOrcidAdapter(input);
    case "OPENALEX":
      return fetchOpenAlexAdapter(input);
    case "SEMANTIC_SCHOLAR":
      return fetchSemanticScholarAdapter(input);
    case "SCOPUS":
      return fetchScopusAdapter(input);
    case "WEB_OF_SCIENCE":
      return unsupportedAdapterResult("WEB_OF_SCIENCE");
    case "GOOGLE_SCHOLAR":
      return unsupportedAdapterResult("GOOGLE_SCHOLAR");
    default:
      return {
        source,
        availability: "UNSUPPORTED",
        author: {
          externalAuthorId: null,
          displayName: null,
          orcid: null,
          source,
        },
        providerReported: null,
        works: [],
        truncationStatus: "UNKNOWN",
        completeness: "UNAVAILABLE",
        errorCode: "UNSUPPORTED",
        sanitizedError: `${source} unsupported`,
        retryAfter: null,
        fetchedAt: new Date().toISOString(),
      };
  }
}

/**
 * ORCID is NOT an absolute requirement: Scopus can run on Author ID alone;
 * OpenAlex/S2 prefer ORCID but accept external author ids when provided.
 * Prefer fetchOneSourceAdapter in worker ticks for budget gating.
 */
export async function runSourceAdapters(
  input: SourceAdapterInput
): Promise<SourceAdapterResult[]> {
  const sources: BibliometricSource[] = [
    "ORCID",
    "OPENALEX",
    "SEMANTIC_SCHOLAR",
    "SCOPUS",
    "WEB_OF_SCIENCE",
    "GOOGLE_SCHOLAR",
  ];
  const results: SourceAdapterResult[] = [];
  for (const source of sources) {
    results.push(await fetchOneSourceAdapter(source, input));
  }
  return results;
}

export function isUnsupportedSource(source: BibliometricSource): boolean {
  return (UNSUPPORTED as string[]).includes(source);
}
