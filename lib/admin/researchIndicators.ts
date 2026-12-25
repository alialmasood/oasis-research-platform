import { prisma } from "@/lib/db";
import { FACULTY_BASE_WHERE } from "@/lib/admin/facultyRepo";
import { loadUniversityCatalog } from "@/lib/universityCatalog";
import { cleanScholarPayload } from "@/lib/research/sourceProfiles/googleScholarValidity";
import type {
  GoogleScholarPayload,
  OpenAlexPayload,
  OrcidPayload,
  ScopusPayload,
} from "@/lib/research/sourceProfiles/types";
import {
  RESEARCH_INDICATOR_META,
  RESEARCH_INDICATOR_PAGE_SIZE,
  RESEARCH_INDICATOR_SOURCES,
  type ResearchIndicatorCoverage,
  type ResearchIndicatorFilters,
  type ResearchIndicatorRow,
  type ResearchIndicatorSource,
  type ResearchIndicatorSourcePageData,
  type ResearchIndicatorStats,
  type ResearchIndicatorStatus,
  type ResearchIndicatorsOverview,
} from "@/lib/admin/researchIndicatorsShared";

export {
  RESEARCH_INDICATOR_META,
  RESEARCH_INDICATOR_PAGE_SIZE,
  RESEARCH_INDICATOR_SOURCES,
};
export type {
  ResearchIndicatorCoverage,
  ResearchIndicatorFilters,
  ResearchIndicatorRow,
  ResearchIndicatorSource,
  ResearchIndicatorSourceMeta,
  ResearchIndicatorSourcePageData,
  ResearchIndicatorStats,
  ResearchIndicatorStatus,
  ResearchIndicatorTop,
  ResearchIndicatorsOverview,
} from "@/lib/admin/researchIndicatorsShared";

const STATUS_LABEL: Record<ResearchIndicatorStatus, string> = {
  ready: "مؤشرات جاهزة",
  missing_link: "بلا رابط",
  pending: "بانتظار الجلب",
  error: "تعذر الجلب",
};

type CacheRow = {
  userId: string;
  source: string;
  status: string;
  payload: unknown;
  fetchedAt: Date | null;
  errorMessage: string | null;
};

type FacultyRow = {
  id: string;
  fullNameAr: string | null;
  fullNameEn: string | null;
  email: string;
  academicTitle: string | null;
  entity: string | null;
  department: string | null;
  isActive: boolean;
  researcherLinks: {
    orcid: string | null;
    scopus: string | null;
    googleScholar: string | null;
  } | null;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

export function metricNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const obj = asRecord(value);
  if (!obj) return null;
  if (typeof obj.value === "number" && Number.isFinite(obj.value)) return obj.value;
  return null;
}

function displayName(user: Pick<FacultyRow, "fullNameAr" | "fullNameEn" | "email">): string {
  return user.fullNameAr?.trim() || user.fullNameEn?.trim() || user.email;
}

function hasText(value: string | null | undefined): boolean {
  return Boolean(value?.trim());
}

function usableCache(row: CacheRow | undefined): boolean {
  if (!row) return false;
  return row.status === "READY" || row.status === "SYNCING" || row.status === "STALE";
}

function parseOrcid(payload: unknown): OrcidPayload | null {
  const obj = asRecord(payload);
  if (!obj || obj.source !== "ORCID") return null;
  return payload as OrcidPayload;
}

function parseScopus(payload: unknown): ScopusPayload | null {
  const obj = asRecord(payload);
  if (!obj || obj.source !== "SCOPUS") return null;
  return payload as ScopusPayload;
}

function parseScholar(payload: unknown): GoogleScholarPayload | null {
  const obj = asRecord(payload);
  if (!obj || obj.source !== "GOOGLE_SCHOLAR") return null;
  try {
    return cleanScholarPayload(payload as GoogleScholarPayload);
  } catch {
    return payload as GoogleScholarPayload;
  }
}

function parseOpenAlex(payload: unknown): OpenAlexPayload | null {
  const obj = asRecord(payload);
  if (!obj || obj.source !== "OPENALEX") return null;
  return payload as OpenAlexPayload;
}

function doiCount(works: OrcidPayload["works"] | undefined): number | null {
  if (!Array.isArray(works)) return null;
  return works.filter((work) => typeof work?.doi === "string" && work.doi.trim()).length;
}

export function extractScopusMetrics(payload: unknown): {
  hIndex: number | null;
  citations: number | null;
  publications: number | null;
  extraValue: number | null;
  profileUrl: string | null;
} {
  const parsed = parseScopus(payload);
  if (!parsed) {
    return { hIndex: null, citations: null, publications: null, extraValue: null, profileUrl: null };
  }
  const publications =
    metricNumber(parsed.documentsCount) ??
    (typeof parsed.documentsRetrieved === "number" ? parsed.documentsRetrieved : null);
  return {
    hIndex: metricNumber(parsed.hIndex),
    citations: metricNumber(parsed.citationsCount),
    publications,
    extraValue: metricNumber(parsed.citingDocumentsCount),
    profileUrl: parsed.profileUrl?.trim() || null,
  };
}

export function extractScholarMetrics(payload: unknown): {
  hIndex: number | null;
  citations: number | null;
  publications: number | null;
  extraValue: number | null;
  profileUrl: string | null;
} {
  const parsed = parseScholar(payload);
  if (!parsed) {
    return { hIndex: null, citations: null, publications: null, extraValue: null, profileUrl: null };
  }
  const publications =
    typeof parsed.publicationsRetrieved === "number"
      ? parsed.publicationsRetrieved
      : Array.isArray(parsed.publications)
        ? parsed.publications.length
        : null;
  return {
    hIndex: metricNumber(parsed.hIndexAll),
    citations: metricNumber(parsed.citationsAll),
    publications,
    extraValue: metricNumber(parsed.i10IndexAll),
    profileUrl: parsed.profileUrl?.trim() || null,
  };
}

export function extractOrcidMetrics(
  orcidPayload: unknown,
  openAlexPayload: unknown
): {
  hIndex: number | null;
  citations: number | null;
  publications: number | null;
  extraValue: number | null;
  profileUrl: string | null;
} {
  const orcid = parseOrcid(orcidPayload);
  const openAlex = parseOpenAlex(openAlexPayload);
  const works =
    typeof orcid?.totalWorks === "number"
      ? orcid.totalWorks
      : Array.isArray(orcid?.works)
        ? orcid.works.length
        : openAlex?.worksCount ?? null;
  return {
    hIndex: metricNumber(openAlex?.hIndex),
    citations: metricNumber(openAlex?.citations),
    publications: works,
    extraValue: doiCount(orcid?.works),
    profileUrl: orcid?.profileUrl?.trim() || openAlex?.profileUrl?.trim() || null,
  };
}

function primaryValue(row: Pick<ResearchIndicatorRow, "hIndex" | "citations" | "publications">): number | null {
  if (row.hIndex != null) return row.hIndex;
  if (row.citations != null) return row.citations;
  if (row.publications != null) return row.publications;
  return null;
}

function compareNullableDesc(a: number | null, b: number | null): number {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  return b - a;
}

export function compareIndicatorRows(a: ResearchIndicatorRow, b: ResearchIndicatorRow): number {
  const byH = compareNullableDesc(a.hIndex, b.hIndex);
  if (byH !== 0) return byH;
  const byCitations = compareNullableDesc(a.citations, b.citations);
  if (byCitations !== 0) return byCitations;
  const byPubs = compareNullableDesc(a.publications, b.publications);
  if (byPubs !== 0) return byPubs;
  const byExtra = compareNullableDesc(a.extraValue, b.extraValue);
  if (byExtra !== 0) return byExtra;
  return a.name.localeCompare(b.name, "ar");
}

export function rankIndicatorRows(rows: ResearchIndicatorRow[]): ResearchIndicatorRow[] {
  const ranked = [...rows].sort(compareIndicatorRows);
  let nextRank = 1;
  return ranked.map((row) => {
    if (row.primaryValue == null) return { ...row, rank: null };
    const withRank = { ...row, rank: nextRank };
    nextRank += 1;
    return withRank;
  });
}

function rowMatchesSearch(row: ResearchIndicatorRow, search: string): boolean {
  const q = search.trim().toLowerCase();
  if (!q) return true;
  return [row.name, row.email, row.academicTitle, row.entity, row.department]
    .filter(Boolean)
    .some((value) => String(value).toLowerCase().includes(q));
}

function rowMatchesCoverage(row: ResearchIndicatorRow, coverage: ResearchIndicatorCoverage): boolean {
  if (coverage === "with_metrics") return row.primaryValue != null;
  if (coverage === "missing_link") return row.status === "missing_link";
  if (coverage === "no_metrics") return row.primaryValue == null;
  return true;
}

function buildStatus(args: {
  linked: boolean;
  cache: CacheRow | undefined;
  hasMetrics: boolean;
}): ResearchIndicatorStatus {
  if (args.hasMetrics) return "ready";
  if (args.cache?.status === "ERROR" || args.cache?.status === "UNAVAILABLE") return "error";
  if (!args.linked) return "missing_link";
  return "pending";
}

function linkForSource(user: FacultyRow, source: ResearchIndicatorSource): boolean {
  if (source === "scopus") return hasText(user.researcherLinks?.scopus);
  if (source === "orcid") return hasText(user.researcherLinks?.orcid);
  return hasText(user.researcherLinks?.googleScholar);
}

function cacheSourceName(source: ResearchIndicatorSource): string {
  if (source === "scopus") return "SCOPUS";
  if (source === "orcid") return "ORCID";
  return "GOOGLE_SCHOLAR";
}

async function loadFacultyAndCaches(scopeEntity?: string): Promise<{
  users: FacultyRow[];
  cachesByUser: Map<string, Map<string, CacheRow>>;
}> {
  const [users, caches] = await Promise.all([
    prisma.user.findMany({
      where: scopeEntity ? { AND: [FACULTY_BASE_WHERE, { entity: scopeEntity }] } : FACULTY_BASE_WHERE,
      select: {
        id: true,
        fullNameAr: true,
        fullNameEn: true,
        email: true,
        academicTitle: true,
        entity: true,
        department: true,
        isActive: true,
        researcherLinks: {
          select: { orcid: true, scopus: true, googleScholar: true },
        },
      },
      orderBy: [{ fullNameAr: "asc" }, { fullNameEn: "asc" }, { email: "asc" }],
    }),
    prisma.researcherSourceProfileCache.findMany({
      where: { source: { in: ["ORCID", "SCOPUS", "GOOGLE_SCHOLAR", "OPENALEX"] } },
      select: {
        userId: true,
        source: true,
        status: true,
        payload: true,
        fetchedAt: true,
        errorMessage: true,
      },
    }),
  ]);

  const cachesByUser = new Map<string, Map<string, CacheRow>>();
  for (const cache of caches) {
    const bucket = cachesByUser.get(cache.userId) ?? new Map<string, CacheRow>();
    bucket.set(cache.source, cache);
    cachesByUser.set(cache.userId, bucket);
  }
  return { users, cachesByUser };
}

function buildRow(
  user: FacultyRow,
  source: ResearchIndicatorSource,
  caches: Map<string, CacheRow> | undefined
): ResearchIndicatorRow {
  const linked = linkForSource(user, source);
  const cache = caches?.get(cacheSourceName(source));
  const openAlex = caches?.get("OPENALEX");
  const metrics =
    source === "scopus"
      ? extractScopusMetrics(usableCache(cache) ? cache?.payload : null)
      : source === "scholar"
        ? extractScholarMetrics(usableCache(cache) ? cache?.payload : null)
        : extractOrcidMetrics(
            usableCache(cache) ? cache?.payload : null,
            usableCache(openAlex) ? openAlex?.payload : null
          );

  const draft = {
    hIndex: metrics.hIndex,
    citations: metrics.citations,
    publications: metrics.publications,
  };
  const primary = primaryValue(draft);
  const status = buildStatus({ linked, cache, hasMetrics: primary != null });
  const fetchedAt = cache?.fetchedAt ?? (source === "orcid" ? openAlex?.fetchedAt ?? null : null);

  return {
    id: user.id,
    rank: null,
    name: displayName(user),
    academicTitle: user.academicTitle?.trim() || null,
    email: user.email,
    entity: user.entity?.trim() || null,
    department: user.department?.trim() || null,
    isActive: user.isActive,
    linked,
    status,
    statusLabel: STATUS_LABEL[status],
    fetchedAt: fetchedAt ? fetchedAt.toISOString() : null,
    profileUrl: metrics.profileUrl,
    primaryValue: primary,
    hIndex: metrics.hIndex,
    citations: metrics.citations,
    publications: metrics.publications,
    extraValue: metrics.extraValue,
    extraLabel: RESEARCH_INDICATOR_META[source].extraLabel,
  };
}

function statsFromRows(rows: ResearchIndicatorRow[]): ResearchIndicatorStats {
  return {
    researchers: rows.length,
    linked: rows.filter((row) => row.linked).length,
    withMetrics: rows.filter((row) => row.primaryValue != null).length,
    missingLink: rows.filter((row) => row.status === "missing_link").length,
    errors: rows.filter((row) => row.status === "error").length,
  };
}

function applyFilters(
  rows: ResearchIndicatorRow[],
  filters: ResearchIndicatorFilters
): ResearchIndicatorRow[] {
  return rows.filter((row) => {
    if (filters.entity && row.entity !== filters.entity) return false;
    if (filters.department && row.department !== filters.department) return false;
    if (!rowMatchesSearch(row, filters.search)) return false;
    if (!rowMatchesCoverage(row, filters.coverage)) return false;
    return true;
  });
}

export async function loadResearchIndicatorsOverview(
  scopeEntity?: string
): Promise<ResearchIndicatorsOverview> {
  const { users, cachesByUser } = await loadFacultyAndCaches(scopeEntity);
  const sources = RESEARCH_INDICATOR_SOURCES.map((source) => {
    const rows = rankIndicatorRows(
      users.map((user) => buildRow(user, source, cachesByUser.get(user.id)))
    );
    return {
      ...RESEARCH_INDICATOR_META[source],
      stats: statsFromRows(rows),
      top: rows.find((row) => row.primaryValue != null) ?? null,
    };
  });
  return { researchers: users.length, sources };
}

export async function loadResearchIndicatorSourcePage(
  source: ResearchIndicatorSource,
  filters: ResearchIndicatorFilters,
  scopeEntity?: string
): Promise<ResearchIndicatorSourcePageData> {
  if (scopeEntity) filters = { ...filters, entity: scopeEntity };
  const [{ users, cachesByUser }, catalog] = await Promise.all([
    loadFacultyAndCaches(scopeEntity),
    loadUniversityCatalog(),
  ]);

  const allRows = users.map((user) => buildRow(user, source, cachesByUser.get(user.id)));
  const scopedForTop = allRows.filter((row) => {
    if (filters.entity && row.entity !== filters.entity) return false;
    if (filters.department && row.department !== filters.department) return false;
    return true;
  });
  const rankedScoped = rankIndicatorRows(scopedForTop);
  const filtered = rankIndicatorRows(applyFilters(allRows, filters));

  const fromUsers = [
    ...new Set(allRows.map((row) => row.entity).filter((name): name is string => Boolean(name))),
  ];
  const entities = [
    ...catalog.names,
    ...fromUsers.filter((name) => !catalog.names.includes(name)),
  ];
  const catalogDepartments = filters.entity ? catalog.departmentsByEntity[filters.entity] ?? [] : [];
  const fromDepartments = [
    ...new Set(
      allRows
        .filter((row) => !filters.entity || row.entity === filters.entity)
        .map((row) => row.department)
        .filter((name): name is string => Boolean(name))
    ),
  ];
  const departments = [
    ...catalogDepartments,
    ...fromDepartments.filter((name) => !catalogDepartments.includes(name)),
  ];

  const totalCount = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / RESEARCH_INDICATOR_PAGE_SIZE));
  const page = Math.min(Math.max(1, filters.page), totalPages);
  const rowOffset = (page - 1) * RESEARCH_INDICATOR_PAGE_SIZE;

  return {
    meta: RESEARCH_INDICATOR_META[source],
    filters: { ...filters, page },
    entities,
    departments,
    stats: statsFromRows(scopedForTop),
    top: rankedScoped.find((row) => row.primaryValue != null) ?? null,
    rows: filtered.slice(rowOffset, rowOffset + RESEARCH_INDICATOR_PAGE_SIZE),
    exportRows: filtered,
    pagination: {
      page,
      pageSize: RESEARCH_INDICATOR_PAGE_SIZE,
      totalCount,
      totalPages,
      rowOffset,
    },
  };
}
