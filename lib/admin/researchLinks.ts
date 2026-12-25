import { prisma } from "@/lib/db";
import { FACULTY_BASE_WHERE } from "@/lib/admin/facultyRepo";
import { loadUniversityCatalog } from "@/lib/universityCatalog";
import {
  ESSENTIAL_LINK_KEYS,
  ESSENTIAL_LINK_META,
  RESEARCH_LINKS_PAGE_SIZE,
  SECONDARY_LINK_KEYS,
  SECONDARY_LINK_META,
  buildResearchLinksStats,
  parseOtherLinks,
  toExternalHref,
  type EssentialLinkKey,
  type ResearchLinkItem,
  type ResearchLinksFilters,
  type ResearchLinksPageData,
  type ResearchLinksRow,
  type ResearchLinksStats,
} from "@/lib/admin/researchLinksShared";

export { buildResearchLinksStats };

type LinksRecord = {
  googleScholar: string | null;
  researchGate: string | null;
  webOfScience: string | null;
  scopus: string | null;
  orcid: string | null;
  linkedIn: string | null;
  pubmed: string | null;
  github: string | null;
  personalWebsite: string | null;
  otherLinks: unknown;
};

function displayName(user: {
  fullNameAr: string | null;
  fullNameEn: string | null;
  email: string;
}): string {
  return user.fullNameAr?.trim() || user.fullNameEn?.trim() || user.email;
}

function essentialItem(key: EssentialLinkKey, raw: string | null | undefined): ResearchLinkItem | null {
  const href = toExternalHref(raw);
  if (!href) return null;
  return {
    key,
    label: ESSENTIAL_LINK_META[key].label,
    href,
    essential: true,
  };
}

function buildRow(user: {
  id: string;
  fullNameAr: string | null;
  fullNameEn: string | null;
  email: string;
  academicTitle: string | null;
  entity: string | null;
  department: string | null;
  isActive: boolean;
  researcherLinks: LinksRecord | null;
}): ResearchLinksRow {
  const links = user.researcherLinks;
  const essential = {
    scopus: essentialItem("scopus", links?.scopus),
    orcid: essentialItem("orcid", links?.orcid),
    googleScholar: essentialItem("googleScholar", links?.googleScholar),
    researchGate: essentialItem("researchGate", links?.researchGate),
    webOfScience: essentialItem("webOfScience", links?.webOfScience),
  };
  const secondary: ResearchLinkItem[] = [];
  for (const key of SECONDARY_LINK_KEYS) {
    const href = toExternalHref(links?.[key]);
    if (!href) continue;
    secondary.push({
      key,
      label: SECONDARY_LINK_META[key].label,
      href,
      essential: false,
    });
  }
  for (const [index, item] of parseOtherLinks(links?.otherLinks).entries()) {
    const href = toExternalHref(item.url);
    if (!href) continue;
    secondary.push({
      key: `other-${index}`,
      label: item.label,
      href,
      essential: false,
    });
  }
  const essentialCount = ESSENTIAL_LINK_KEYS.filter((key) => essential[key]).length;
  return {
    id: user.id,
    name: displayName(user),
    academicTitle: user.academicTitle?.trim() || null,
    email: user.email,
    entity: user.entity?.trim() || null,
    department: user.department?.trim() || null,
    isActive: user.isActive,
    essential,
    secondary,
    essentialCount,
    complete: essentialCount === ESSENTIAL_LINK_KEYS.length,
  };
}

function matchesSearch(row: ResearchLinksRow, search: string): boolean {
  const q = search.trim().toLowerCase();
  if (!q) return true;
  return [row.name, row.email, row.academicTitle, row.entity, row.department]
    .filter(Boolean)
    .some((value) => String(value).toLowerCase().includes(q));
}

function matchesCoverage(row: ResearchLinksRow, coverage: ResearchLinksFilters["coverage"]): boolean {
  if (coverage === "complete") return row.complete;
  if (coverage === "incomplete") return !row.complete;
  if (coverage === "none") return row.essentialCount === 0;
  return true;
}

export async function loadResearchLinksOverview(scopeEntity?: string): Promise<ResearchLinksStats> {
  const data = await loadResearchLinksPage(
    {
      page: 1,
      search: "",
      entity: scopeEntity ?? "",
      department: "",
      coverage: "all",
    },
    scopeEntity
  );
  return data.stats;
}

export async function loadResearchLinksPage(
  filters: ResearchLinksFilters,
  scopeEntity?: string
): Promise<ResearchLinksPageData> {
  if (scopeEntity) filters = { ...filters, entity: scopeEntity };
  const [users, catalog] = await Promise.all([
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
          select: {
            googleScholar: true,
            researchGate: true,
            webOfScience: true,
            scopus: true,
            orcid: true,
            linkedIn: true,
            pubmed: true,
            github: true,
            personalWebsite: true,
            otherLinks: true,
          },
        },
      },
      orderBy: [{ fullNameAr: "asc" }, { fullNameEn: "asc" }, { email: "asc" }],
    }),
    loadUniversityCatalog(),
  ]);

  const allRows = users.map(buildRow);
  const scoped = allRows.filter((row) => {
    if (filters.entity && row.entity !== filters.entity) return false;
    if (filters.department && row.department !== filters.department) return false;
    return true;
  });
  const filtered = scoped
    .filter((row) => matchesSearch(row, filters.search) && matchesCoverage(row, filters.coverage))
    .sort((a, b) => {
      if (a.complete !== b.complete) return a.complete ? 1 : -1;
      if (b.essentialCount !== a.essentialCount) return b.essentialCount - a.essentialCount;
      return a.name.localeCompare(b.name, "ar");
    });

  const fromUsers = [
    ...new Set(allRows.map((row) => row.entity).filter((name): name is string => Boolean(name))),
  ];
  const entities = [...catalog.names, ...fromUsers.filter((name) => !catalog.names.includes(name))];
  const catalogDepartments = filters.entity ? catalog.departmentsByEntity[filters.entity] ?? [] : [];
  const fromDepartments = [
    ...new Set(
      allRows
        .filter((row) => !filters.entity || row.entity === filters.entity)
        .map((row) => row.department)
        .filter((name): name is string => Boolean(name))
    ),
  ];

  const totalCount = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / RESEARCH_LINKS_PAGE_SIZE));
  const page = Math.min(Math.max(1, filters.page), totalPages);
  const rowOffset = (page - 1) * RESEARCH_LINKS_PAGE_SIZE;

  return {
    filters: { ...filters, page },
    entities,
    departments: [
      ...catalogDepartments,
      ...fromDepartments.filter((name) => !catalogDepartments.includes(name)),
    ],
    stats: buildResearchLinksStats(scoped),
    rows: filtered.slice(rowOffset, rowOffset + RESEARCH_LINKS_PAGE_SIZE),
    exportRows: filtered,
    pagination: {
      page,
      pageSize: RESEARCH_LINKS_PAGE_SIZE,
      totalCount,
      totalPages,
      rowOffset,
    },
  };
}
