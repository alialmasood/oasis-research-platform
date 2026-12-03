/**
 * DOI-based enrichment: fill missing per-source WorkSource rows without
 * cross-contaminating citation counts across providers.
 */
import { normalizeDoi } from "./normalize";
import { adapterFetchJson, withRetries, AdapterHttpError } from "./adapters/http";
import type { AdapterWork } from "./adapters/types";
import {
  recordDoiEnrichment,
  recordExternalRequest,
  type SyncJobObservability,
} from "./sync/observability";
import { classifyPublicationType } from "./publicationTypes";

export type DoiEnrichmentResult = {
  doi: string;
  openAlex: AdapterWork | null;
  semanticScholar: AdapterWork | null;
  errors: string[];
};

export type DoiEnrichmentCache = Map<string, DoiEnrichmentResult>;

function mailtoParam(): string {
  const email = process.env.OPENALEX_MAILTO || "research-platform@uob.edu.iq";
  return `mailto=${encodeURIComponent(email)}`;
}

export function createDoiEnrichmentCache(): DoiEnrichmentCache {
  return new Map();
}

async function mapPool<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const out: R[] = [];
  let i = 0;
  const workers = Array.from({ length: Math.max(1, concurrency) }, async () => {
    while (i < items.length) {
      const idx = i;
      i += 1;
      out[idx] = await fn(items[idx]!);
    }
  });
  await Promise.all(workers);
  return out;
}

async function fetchOpenAlexByDoi(doi: string): Promise<AdapterWork | null> {
  const data = await adapterFetchJson<{
    id?: string;
    display_name?: string;
    title?: string;
    publication_year?: number | null;
    cited_by_count?: number;
    doi?: string | null;
    type?: string;
    is_retracted?: boolean;
    open_access?: { is_oa?: boolean };
    primary_location?: { source?: { display_name?: string } };
    authorships?: Array<{ author?: { display_name?: string } }>;
  }>(`https://api.openalex.org/works/doi:${encodeURIComponent(doi)}?${mailtoParam()}`);

  const title = (data.display_name || data.title || "").trim();
  if (!title) return null;
  return {
    title,
    year: data.publication_year ?? null,
    doi: normalizeDoi(data.doi) ?? doi,
    citations: typeof data.cited_by_count === "number" ? data.cited_by_count : null,
    url: data.id ?? `https://doi.org/${doi}`,
    venue: data.primary_location?.source?.display_name ?? null,
    publicationType: data.type ?? null,
    authors: (data.authorships ?? [])
      .map((a) => a.author?.display_name?.trim())
      .filter((x): x is string => Boolean(x)),
    isOpenAccess:
      typeof data.open_access?.is_oa === "boolean" ? data.open_access.is_oa : null,
    openAlexWorkId: data.id?.replace("https://openalex.org/", "") ?? null,
    semanticScholarPaperId: null,
    orcidPutCode: null,
    scopusEid: null,
    providerIsRetracted:
      typeof data.is_retracted === "boolean" ? data.is_retracted : null,
  };
}

async function fetchSemanticScholarByDoi(doi: string): Promise<AdapterWork | null> {
  const data = await adapterFetchJson<{
    paperId?: string;
    title?: string;
    year?: number;
    citationCount?: number;
    url?: string;
    venue?: string;
    publicationTypes?: string[];
    authors?: Array<{ name?: string }>;
    openAccessPdf?: { url?: string } | null;
    externalIds?: { DOI?: string };
  }>(
    `https://api.semanticscholar.org/graph/v1/paper/DOI:${encodeURIComponent(doi)}` +
      `?fields=paperId,title,year,citationCount,url,venue,publicationTypes,authors,openAccessPdf,externalIds`
  );

  const title = data.title?.trim();
  if (!title) return null;
  return {
    title,
    year: typeof data.year === "number" ? data.year : null,
    doi: normalizeDoi(data.externalIds?.DOI) ?? doi,
    citations: typeof data.citationCount === "number" ? data.citationCount : null,
    url: data.url ?? `https://doi.org/${doi}`,
    venue: data.venue ?? null,
    publicationType: data.publicationTypes?.[0] ?? null,
    authors: (data.authors ?? [])
      .map((a) => a.name?.trim())
      .filter((x): x is string => Boolean(x)),
    isOpenAccess: Boolean(data.openAccessPdf?.url),
    openAlexWorkId: null,
    semanticScholarPaperId: data.paperId ?? null,
    orcidPutCode: null,
    scopusEid: null,
  };
}

export async function enrichDoi(args: {
  doi: string;
  cache: DoiEnrichmentCache;
  obs?: SyncJobObservability;
  needOpenAlex?: boolean;
  needSemanticScholar?: boolean;
}): Promise<DoiEnrichmentResult> {
  const doi = normalizeDoi(args.doi);
  if (!doi) {
    return {
      doi: args.doi,
      openAlex: null,
      semanticScholar: null,
      errors: ["invalid_doi"],
    };
  }

  const cached = args.cache.get(doi);
  if (cached) {
    if (args.obs) recordDoiEnrichment(args.obs, "DOI", { cacheHit: true });
    return cached;
  }

  const needOA = args.needOpenAlex !== false;
  const needS2 = args.needSemanticScholar !== false;
  const errors: string[] = [];
  let openAlex: AdapterWork | null = null;
  let semanticScholar: AdapterWork | null = null;

  if (needOA) {
    const t0 = Date.now();
    try {
      openAlex = await withRetries(() => fetchOpenAlexByDoi(doi), {
        maxAttempts: 2,
        maxInlineDelayMs: 2_000,
        onRetry: (_err, _attempt, delayMs) => {
          if (args.obs) {
            args.obs.retries += 1;
            args.obs.retryAfterWaitMs += delayMs;
          }
        },
      });
      if (args.obs) {
        recordDoiEnrichment(args.obs, "OPENALEX", { durationMs: Date.now() - t0 });
      }
    } catch (err) {
      const e = err instanceof AdapterHttpError ? err : null;
      if (e?.code === "RATE_LIMITED" && args.obs) {
        // Count against provider.rateLimits as well (not only the global counter)
        recordExternalRequest(args.obs, "OPENALEX", {
          rateLimited: true,
          error: true,
          durationMs: Date.now() - t0,
          waitMs: e.retryAfterMs ?? undefined,
        });
      } else if (e?.code !== "NOT_FOUND" && args.obs) {
        recordExternalRequest(args.obs, "OPENALEX", {
          error: true,
          durationMs: Date.now() - t0,
        });
      }
      if (e?.code !== "NOT_FOUND") {
        errors.push(`openalex:${e?.code ?? "ERROR"}`);
      }
    }
  }

  if (needS2) {
    const t0 = Date.now();
    try {
      semanticScholar = await withRetries(() => fetchSemanticScholarByDoi(doi), {
        maxAttempts: 2,
        maxInlineDelayMs: 2_000,
        onRetry: (_err, _attempt, delayMs) => {
          if (args.obs) {
            args.obs.retries += 1;
            args.obs.retryAfterWaitMs += delayMs;
          }
        },
      });
      if (args.obs) {
        recordDoiEnrichment(args.obs, "SEMANTIC_SCHOLAR", {
          durationMs: Date.now() - t0,
        });
      }
    } catch (err) {
      const e = err instanceof AdapterHttpError ? err : null;
      if (e?.code === "RATE_LIMITED" && args.obs) {
        recordExternalRequest(args.obs, "SEMANTIC_SCHOLAR", {
          rateLimited: true,
          error: true,
          durationMs: Date.now() - t0,
          waitMs: e.retryAfterMs ?? undefined,
        });
      } else if (e?.code !== "NOT_FOUND" && args.obs) {
        recordExternalRequest(args.obs, "SEMANTIC_SCHOLAR", {
          error: true,
          durationMs: Date.now() - t0,
        });
      }
      if (e?.code !== "NOT_FOUND") {
        errors.push(`semanticscholar:${e?.code ?? "ERROR"}`);
      }
    }
  }

  const result: DoiEnrichmentResult = { doi, openAlex, semanticScholar, errors };
  args.cache.set(doi, result);
  return result;
}

export async function enrichDoisBounded(args: {
  dois: string[];
  cache: DoiEnrichmentCache;
  obs?: SyncJobObservability;
  concurrency?: number;
  needOpenAlex?: boolean;
  needSemanticScholar?: boolean;
}): Promise<DoiEnrichmentResult[]> {
  const unique = Array.from(
    new Set(
      args.dois
        .map((d) => normalizeDoi(d))
        .filter((d): d is string => Boolean(d))
    )
  );
  return mapPool(unique, args.concurrency ?? 3, (doi) =>
    enrichDoi({
      doi,
      cache: args.cache,
      obs: args.obs,
      needOpenAlex: args.needOpenAlex,
      needSemanticScholar: args.needSemanticScholar,
    })
  );
}

export function describePublicationTypeForWork(work: AdapterWork) {
  return classifyPublicationType({
    sourceNative: work.publicationType,
    title: work.title,
  });
}
