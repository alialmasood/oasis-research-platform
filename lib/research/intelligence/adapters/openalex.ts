import { parseAndValidateOrcid } from "../orcid";
import { normalizeDoi } from "../normalize";
import { decideAuthorIdentityLink } from "../authorIdentity";
import { adapterFetchJson, withRetries, AdapterHttpError } from "./http";
import type { SourceAdapterInput, SourceAdapterResult, AdapterWork } from "./types";

const PAGE_SIZE = 200;
const HARD_CAP = 1000;

function mailtoParam(): string {
  const email = process.env.OPENALEX_MAILTO || "research-platform@uob.edu.iq";
  return `mailto=${encodeURIComponent(email)}`;
}

export async function fetchOpenAlexAdapter(
  input: SourceAdapterInput
): Promise<SourceAdapterResult> {
  const fetchedAt = new Date().toISOString();
  const maxWorks = Math.min(input.maxWorks ?? HARD_CAP, HARD_CAP);

  try {
    const author = await withRetries(() => resolveOpenAlexAuthor(input));
    if (!author?.id) {
      return empty("UNAVAILABLE", "AUTHOR_NOT_FOUND", "OpenAlex author not found", fetchedAt);
    }

    const providerWorksCount =
      typeof author.works_count === "number" ? author.works_count : null;

    const { works, truncated, nextCursor, pagesFetched } = await withRetries(() =>
      fetchWorks(author.id!, maxWorks, {
        startCursor: input.pageCursor ?? "*",
        pageBudget: input.pageBudget,
      })
    );

    const listMismatch =
      providerWorksCount != null &&
      works.length < providerWorksCount &&
      !truncated;
    const listCompleteness = truncated
      ? ("LOWER_BOUND" as const)
      : listMismatch
        ? ("PARTIAL" as const)
        : ("FULL" as const);

    const identity = decideAuthorIdentityLink({
      researcherOrcid: parseAndValidateOrcid(input.orcid).formatted,
      researcherNames: input.researcherDisplayNames ?? [],
      candidate: {
        orcid: author.orcid ?? null,
        displayName: author.display_name ?? null,
        worksSharedWithResearcherDois: author._doiBridgeHits ?? 0,
        externalIdsAgree: Boolean(author.orcid),
      },
    });

    const notes: string[] = [];
    if (listMismatch) {
      notes.push(
        `list_vs_provider_mismatch retrieved=${works.length} provider=${providerWorksCount}`
      );
    }
    if (identity.needsReview) notes.push(identity.reason);

    return {
      source: "OPENALEX",
      availability:
        truncated || listMismatch || identity.needsReview ? "PARTIAL" : "AVAILABLE",
      author: {
        externalAuthorId: author.id,
        displayName: author.display_name ?? null,
        orcid: author.orcid ?? null,
        source: "OPENALEX",
      },
      providerReported: {
        publicationsCount: providerWorksCount,
        citationsCount:
          typeof author.cited_by_count === "number" ? author.cited_by_count : null,
        hIndex:
          typeof author.summary_stats?.h_index === "number"
            ? author.summary_stats.h_index
            : null,
        i10Index:
          typeof author.summary_stats?.i10_index === "number"
            ? author.summary_stats.i10_index
            : null,
      },
      works,
      truncationStatus: truncated ? "TRUNCATED" : "NOT_TRUNCATED",
      completeness: truncated || listMismatch ? "PARTIAL" : "FULL",
      listCompleteness,
      providerWorksCount,
      retrievedWorksCount: works.length,
      identityConfidence: identity.confidence,
      identityStatus: identity.accept
        ? "VERIFIED"
        : identity.needsReview
          ? "NEEDS_REVIEW"
          : "INSUFFICIENT",
      errorCode: truncated
        ? "TRUNCATED"
        : listMismatch
          ? "LIST_PROVIDER_MISMATCH"
          : null,
      sanitizedError: notes.length ? notes.join("; ") : null,
      retryAfter: null,
      fetchedAt,
      pageCursor: nextCursor,
      pageOffset: pagesFetched,
      sourcePagesComplete: !nextCursor && !truncated,
    };
  } catch (err) {
    const e = err instanceof AdapterHttpError ? err : null;
    return empty(
      e?.code === "RATE_LIMITED" ? "RATE_LIMITED" : "ERROR",
      e?.code ?? "ERROR",
      e?.message ?? "OpenAlex fetch failed",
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
    source: "OPENALEX",
    availability,
    author: {
      externalAuthorId: null,
      displayName: null,
      orcid: null,
      source: "OPENALEX",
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

type OAAuthor = {
  id?: string;
  display_name?: string;
  orcid?: string | null;
  works_count?: number;
  cited_by_count?: number;
  summary_stats?: { h_index?: number; i10_index?: number };
  _doiBridgeHits?: number;
};

async function resolveOpenAlexAuthor(input: SourceAdapterInput): Promise<OAAuthor | null> {
  if (input.openAlexAuthorId?.trim()) {
    const id = input.openAlexAuthorId.replace("https://openalex.org/", "");
    return adapterFetchJson<OAAuthor>(
      `https://api.openalex.org/authors/${encodeURIComponent(id)}?${mailtoParam()}`
    );
  }

  const parsed = parseAndValidateOrcid(input.orcid);
  if (parsed.ok && parsed.formatted) {
    const direct = await adapterFetchJson<OAAuthor>(
      `https://api.openalex.org/authors/https://orcid.org/${parsed.formatted}?${mailtoParam()}`
    ).catch(() => null);
    if (direct?.id) return direct;

    const listed = await adapterFetchJson<{ results?: OAAuthor[] }>(
      `https://api.openalex.org/authors?filter=orcid:${encodeURIComponent(parsed.formatted)}&per_page=5&${mailtoParam()}`
    ).catch(() => ({ results: [] as OAAuthor[] }));
    const results = listed.results ?? [];
    if (results.length) {
      // ORCID filter already implies orcidExactMatch; prefer highest works_count.
      const ranked = [...results].sort(
        (a, b) => (b.works_count ?? 0) - (a.works_count ?? 0)
      );
      for (const cand of ranked) {
        const decision = decideAuthorIdentityLink({
          researcherOrcid: parsed.formatted,
          researcherNames: input.researcherDisplayNames ?? [],
          candidate: {
            orcid: cand.orcid ?? `https://orcid.org/${parsed.formatted}`,
            displayName: cand.display_name ?? null,
            worksSharedWithResearcherDois: cand.works_count ?? 0,
            externalIdsAgree: true,
          },
        });
        if (decision.accept) return cand;
      }
      // Ambiguous ORCID search hits → do not auto-bind; try DOI bridge
    }

    // Some OpenAlex author records omit ORCID; recover via ORCID work DOIs.
    const bridged = await resolveAuthorViaOrcidDois(
      parsed.formatted,
      input.researcherDisplayNames ?? []
    );
    if (bridged?.id) return bridged;
  }

  return null;
}

function nameOverlapScore(a: string, b: string): number {
  const tok = (s: string) =>
    new Set(
      s
        .toLowerCase()
        .normalize("NFKD")
        .replace(/[^\p{L}\p{N}\s]/gu, " ")
        .split(/\s+/)
        .filter((x) => x.length > 1)
    );
  const A = tok(a);
  const B = tok(b);
  if (!A.size || !B.size) return 0;
  let hit = 0;
  for (const t of A) if (B.has(t)) hit += 1;
  return hit / Math.max(A.size, B.size);
}

async function resolveAuthorViaOrcidDois(
  orcid: string,
  researcherNames: string[] = []
): Promise<OAAuthor | null> {
  const person = await adapterFetchJson<{
    name?: {
      "given-names"?: { value?: string };
      "family-name"?: { value?: string };
    };
  }>(`https://pub.orcid.org/v3.0/${orcid}/person`, {
    headers: { Accept: "application/vnd.orcid+json" },
  }).catch(() => null);
  const orcidName = [
    person?.name?.["given-names"]?.value,
    person?.name?.["family-name"]?.value,
  ]
    .filter(Boolean)
    .join(" ");
  const names = [
    ...researcherNames,
    ...(orcidName ? [orcidName] : []),
  ];

  const orcidWorks = await adapterFetchJson<{
    group?: Array<{
      "work-summary"?: Array<{
        "external-ids"?: {
          "external-id"?: Array<{
            "external-id-type"?: string;
            "external-id-value"?: string;
          }>;
        };
      }>;
    }>;
  }>(`https://pub.orcid.org/v3.0/${orcid}/works`, {
    headers: { Accept: "application/vnd.orcid+json" },
  }).catch(() => null);

  const dois: string[] = [];
  for (const g of orcidWorks?.group ?? []) {
    const summary = g["work-summary"]?.[0];
    const ids = summary?.["external-ids"]?.["external-id"] ?? [];
    const doi = ids.find((x) => x["external-id-type"]?.toLowerCase() === "doi")
      ?.["external-id-value"];
    const normalized = normalizeDoi(doi ?? null);
    if (normalized) dois.push(normalized);
  }
  if (!dois.length) return null;

  const counts = new Map<
    string,
    { id: string; name: string; n: number; firstAuthorHits: number }
  >();
  for (const doi of dois.slice(0, 10)) {
    const work = await adapterFetchJson<{
      authorships?: Array<{
        author?: { id?: string; display_name?: string; orcid?: string | null };
        author_position?: string;
      }>;
    }>(
      `https://api.openalex.org/works/doi:${encodeURIComponent(doi)}?${mailtoParam()}`
    ).catch(() => null);
    for (const a of work?.authorships ?? []) {
      const id = a.author?.id?.replace("https://openalex.org/", "");
      if (!id) continue;
      const prev = counts.get(id) ?? {
        id,
        name: a.author?.display_name || id,
        n: 0,
        firstAuthorHits: 0,
      };
      prev.n += 1;
      if (a.author_position === "first") prev.firstAuthorHits += 1;
      counts.set(id, prev);
    }
  }

  const ranked = [...counts.values()].sort((a, b) => {
    const scoreA =
      a.n * 10 +
      a.firstAuthorHits * 5 +
      nameOverlapScore(orcidName, a.name) * 20;
    const scoreB =
      b.n * 10 +
      b.firstAuthorHits * 5 +
      nameOverlapScore(orcidName, b.name) * 20;
    return scoreB - scoreA;
  });
  const top = ranked[0];
  if (!top || top.n < 1) return null;

  const decision = decideAuthorIdentityLink({
    researcherOrcid: orcid,
    researcherNames: names,
    candidate: {
      orcid: null,
      displayName: top.name,
      worksSharedWithResearcherDois: top.n,
      externalIdsAgree: false,
    },
  });
  // Ambiguous DOI-bridge candidates stay unbound (NEEDS_REVIEW via UNAVAILABLE author)
  if (!decision.accept) {
    return null;
  }

  const profile = await adapterFetchJson<OAAuthor>(
    `https://api.openalex.org/authors/${encodeURIComponent(top.id)}?${mailtoParam()}`
  ).catch(() => ({
    id: `https://openalex.org/${top.id}`,
    display_name: top.name,
    orcid: null as string | null,
  }));
  return { ...profile, _doiBridgeHits: top.n };
}

async function fetchWorks(
  authorId: string,
  maxWorks: number,
  opts?: { startCursor?: string | null; pageBudget?: number }
): Promise<{
  works: AdapterWork[];
  truncated: boolean;
  nextCursor: string | null;
  pagesFetched: number;
}> {
  const id = authorId.replace("https://openalex.org/", "");
  const works: AdapterWork[] = [];
  let cursor: string | null = opts?.startCursor ?? "*";
  let pages = 0;
  const maxPages = Math.min(
    opts?.pageBudget ?? Math.ceil(maxWorks / PAGE_SIZE) + 1,
    Math.ceil(maxWorks / PAGE_SIZE) + 1
  );

  type OAWorkRow = {
    id?: string;
    title?: string;
    display_name?: string;
    publication_year?: number | null;
    cited_by_count?: number;
    doi?: string | null;
    type?: string;
    is_retracted?: boolean;
    open_access?: { is_oa?: boolean };
    primary_location?: { source?: { display_name?: string } };
    authorships?: Array<{ author?: { display_name?: string } }>;
  };

  while (cursor && works.length < maxWorks && pages < maxPages) {
    pages += 1;
    const currentCursor: string = cursor;
    const url: string =
      `https://api.openalex.org/works?filter=author.id:${encodeURIComponent(id)}` +
      `&sort=publication_year:desc&per_page=${PAGE_SIZE}` +
      `&cursor=${encodeURIComponent(currentCursor)}&${mailtoParam()}`;

    const data: { results?: OAWorkRow[]; meta?: { next_cursor?: string | null } } =
      await adapterFetchJson(url);

    const batch = data.results ?? [];
    if (!batch.length) break;

    for (const w of batch) {
      const title = (w.display_name || w.title || "").trim();
      if (!title) continue;
      works.push({
        title,
        year: w.publication_year ?? null,
        doi: normalizeDoi(w.doi),
        citations: typeof w.cited_by_count === "number" ? w.cited_by_count : null,
        url: w.id ?? null,
        venue: w.primary_location?.source?.display_name ?? null,
        publicationType: w.type ?? null,
        authors: (w.authorships ?? [])
          .map((a: { author?: { display_name?: string } }) => a.author?.display_name?.trim())
          .filter((x: string | undefined): x is string => Boolean(x)),
        isOpenAccess:
          typeof w.open_access?.is_oa === "boolean" ? w.open_access.is_oa : null,
        openAlexWorkId: w.id?.replace("https://openalex.org/", "") ?? null,
        semanticScholarPaperId: null,
        orcidPutCode: null,
        scopusEid: null,
        providerIsRetracted:
          typeof w.is_retracted === "boolean" ? w.is_retracted : null,
      });
      if (works.length >= maxWorks) break;
    }

    const next: string | null = data.meta?.next_cursor ?? null;
    cursor = next && next.length > 0 ? next : null;
  }

  const truncated = Boolean(cursor) || works.length >= maxWorks;
  return {
    works,
    truncated,
    nextCursor: cursor,
    pagesFetched: pages,
  };
}
