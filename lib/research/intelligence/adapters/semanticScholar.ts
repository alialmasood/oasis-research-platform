import { parseAndValidateOrcid } from "../orcid";
import { normalizeDoi } from "../normalize";
import { decideAuthorIdentityLink } from "../authorIdentity";
import { adapterFetchJson, withRetries, AdapterHttpError } from "./http";
import type { SourceAdapterInput, SourceAdapterResult, AdapterWork } from "./types";

const HARD_CAP = 1000;

export async function fetchSemanticScholarAdapter(
  input: SourceAdapterInput
): Promise<SourceAdapterResult> {
  const fetchedAt = new Date().toISOString();
  const maxWorks = Math.min(input.maxWorks ?? HARD_CAP, HARD_CAP);

  const authorKey = resolveAuthorKey(input);
  if (!authorKey) {
    return empty(
      "UNAVAILABLE",
      "MISSING_AUTHOR_KEY",
      "Semantic Scholar requires ORCID or author id",
      fetchedAt
    );
  }

  try {
    const profile = await withRetries(() =>
      adapterFetchJson<{
        authorId?: string;
        name?: string;
        url?: string;
        hIndex?: number;
        citationCount?: number;
        paperCount?: number;
        externalIds?: { ORCID?: string[] };
      }>(
        `https://api.semanticscholar.org/graph/v1/author/${authorKey}?fields=name,url,hIndex,citationCount,paperCount,authorId,externalIds`
      )
    );

    const { works, truncated } = await withRetries(() =>
      fetchPapers(authorKey, maxWorks)
    );

    const researcherOrcid = parseAndValidateOrcid(input.orcid).formatted;
    const candidateOrcid =
      profile.externalIds?.ORCID?.[0] ??
      (authorKey.startsWith("ORCID:") ? researcherOrcid : null);
    const doiHits = works.filter((w) => w.doi).length;
    const identity = decideAuthorIdentityLink({
      researcherOrcid,
      researcherNames: input.researcherDisplayNames ?? [],
      candidate: {
        orcid: candidateOrcid,
        displayName: profile.name ?? null,
        worksSharedWithResearcherDois: doiHits,
        externalIdsAgree: Boolean(candidateOrcid && researcherOrcid),
      },
    });

    const listMismatch =
      typeof profile.paperCount === "number" &&
      works.length < profile.paperCount &&
      !truncated;

    return {
      source: "SEMANTIC_SCHOLAR",
      availability:
        truncated || listMismatch || identity.needsReview
          ? "PARTIAL"
          : "AVAILABLE",
      author: {
        externalAuthorId: identity.accept ? profile.authorId ?? null : null,
        displayName: profile.name ?? null,
        orcid: researcherOrcid,
        source: "SEMANTIC_SCHOLAR",
      },
      providerReported: identity.accept
        ? {
            publicationsCount:
              typeof profile.paperCount === "number" ? profile.paperCount : null,
            citationsCount:
              typeof profile.citationCount === "number"
                ? profile.citationCount
                : null,
            hIndex: typeof profile.hIndex === "number" ? profile.hIndex : null,
            i10Index: null,
          }
        : null,
      works: identity.accept ? works : [],
      truncationStatus: truncated ? "TRUNCATED" : "NOT_TRUNCATED",
      completeness:
        !identity.accept
          ? "UNAVAILABLE"
          : truncated || listMismatch
            ? "PARTIAL"
            : "FULL",
      listCompleteness: truncated
        ? "LOWER_BOUND"
        : listMismatch
          ? "PARTIAL"
          : identity.accept
            ? "FULL"
            : "UNAVAILABLE",
      providerWorksCount:
        typeof profile.paperCount === "number" ? profile.paperCount : null,
      retrievedWorksCount: identity.accept ? works.length : 0,
      identityConfidence: identity.confidence,
      identityStatus: identity.accept
        ? "VERIFIED"
        : identity.needsReview
          ? "NEEDS_REVIEW"
          : "INSUFFICIENT",
      errorCode: !identity.accept
        ? "IDENTITY_NEEDS_REVIEW"
        : truncated
          ? "TRUNCATED"
          : listMismatch
            ? "LIST_PROVIDER_MISMATCH"
            : null,
      sanitizedError: !identity.accept
        ? identity.reason
        : truncated
          ? "Semantic Scholar truncated at safety cap"
          : listMismatch
            ? `list_vs_provider_mismatch retrieved=${works.length} provider=${profile.paperCount}`
            : null,
      retryAfter: null,
      fetchedAt,
      sourcePagesComplete: !truncated,
    };
  } catch (err) {
    const e = err instanceof AdapterHttpError ? err : null;
    return empty(
      e?.code === "RATE_LIMITED" ? "RATE_LIMITED" : "ERROR",
      e?.code ?? "ERROR",
      e?.message ?? "Semantic Scholar fetch failed",
      fetchedAt,
      e?.retryAfterMs
    );
  }
}

function resolveAuthorKey(input: SourceAdapterInput): string | null {
  if (input.semanticScholarAuthorId?.trim()) {
    return input.semanticScholarAuthorId.trim();
  }
  const parsed = parseAndValidateOrcid(input.orcid);
  if (parsed.ok && parsed.formatted) return `ORCID:${parsed.formatted}`;
  return null;
}

async function fetchPapers(
  authorKey: string,
  maxWorks: number
): Promise<{ works: AdapterWork[]; truncated: boolean }> {
  const works: AdapterWork[] = [];
  let offset = 0;
  const limit = 100;

  while (works.length < maxWorks) {
    const url =
      `https://api.semanticscholar.org/graph/v1/author/${authorKey}/papers` +
      `?fields=paperId,title,year,citationCount,externalIds,url,venue,publicationTypes,authors,openAccessPdf&limit=${limit}&offset=${offset}`;
    const data = await adapterFetchJson<{
      data?: Array<{
        paperId?: string;
        title?: string;
        year?: number | null;
        citationCount?: number;
        url?: string;
        venue?: string;
        publicationTypes?: string[];
        openAccessPdf?: { url?: string } | null;
        authors?: Array<{ name?: string }>;
        externalIds?: { DOI?: string };
      }>;
      next?: number | null;
    }>(url);

    const batch = data.data ?? [];
    if (!batch.length) break;

    for (const paper of batch) {
      if (!paper.title?.trim()) continue;
      works.push({
        title: paper.title.trim(),
        year: typeof paper.year === "number" ? paper.year : null,
        doi: normalizeDoi(paper.externalIds?.DOI ?? null),
        citations:
          typeof paper.citationCount === "number" ? paper.citationCount : null,
        url: paper.url ?? null,
        venue: paper.venue ?? null,
        publicationType: paper.publicationTypes?.[0] ?? null,
        authors: (paper.authors ?? [])
          .map((a) => a.name?.trim())
          .filter((x): x is string => Boolean(x)),
        isOpenAccess: paper.openAccessPdf ? true : null,
        openAlexWorkId: null,
        semanticScholarPaperId: paper.paperId ?? null,
        orcidPutCode: null,
        scopusEid: null,
      });
      if (works.length >= maxWorks) break;
    }

    if (data.next == null || batch.length < limit) break;
    offset = data.next;
  }

  return { works, truncated: works.length >= maxWorks };
}

function empty(
  availability: SourceAdapterResult["availability"],
  errorCode: string,
  sanitizedError: string,
  fetchedAt: string,
  retryAfterMs?: number | null
): SourceAdapterResult {
  return {
    source: "SEMANTIC_SCHOLAR",
    availability,
    author: {
      externalAuthorId: null,
      displayName: null,
      orcid: null,
      source: "SEMANTIC_SCHOLAR",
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
