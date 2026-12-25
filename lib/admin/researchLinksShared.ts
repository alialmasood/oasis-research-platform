export const RESEARCH_LINKS_PAGE_SIZE = 50;

export const ESSENTIAL_LINK_KEYS = [
  "scopus",
  "orcid",
  "googleScholar",
  "researchGate",
  "webOfScience",
] as const;

export type EssentialLinkKey = (typeof ESSENTIAL_LINK_KEYS)[number];

export const SECONDARY_LINK_KEYS = [
  "linkedIn",
  "pubmed",
  "github",
  "personalWebsite",
] as const;

export type SecondaryLinkKey = (typeof SECONDARY_LINK_KEYS)[number];

export const ESSENTIAL_LINK_META: Record<
  EssentialLinkKey,
  { label: string; shortLabel: string }
> = {
  scopus: { label: "Scopus", shortLabel: "Scopus" },
  orcid: { label: "ORCID", shortLabel: "ORCID" },
  googleScholar: { label: "Google Scholar", shortLabel: "Google Scholar" },
  researchGate: { label: "ResearchGate", shortLabel: "ResearchGate" },
  webOfScience: { label: "Web of Science", shortLabel: "Web of Science" },
};

export const SECONDARY_LINK_META: Record<SecondaryLinkKey, { label: string }> = {
  linkedIn: { label: "LinkedIn" },
  pubmed: { label: "PubMed" },
  github: { label: "GitHub" },
  personalWebsite: { label: "الموقع الشخصي" },
};

export type ResearchLinksCoverage = "all" | "complete" | "incomplete" | "none";

export type ResearchLinksFilters = {
  page: number;
  search: string;
  entity: string;
  department: string;
  coverage: ResearchLinksCoverage;
};

export type ResearchLinkItem = {
  key: string;
  label: string;
  href: string;
  essential: boolean;
};

export type ResearchLinksRow = {
  id: string;
  name: string;
  academicTitle: string | null;
  email: string;
  entity: string | null;
  department: string | null;
  isActive: boolean;
  essential: Record<EssentialLinkKey, ResearchLinkItem | null>;
  secondary: ResearchLinkItem[];
  essentialCount: number;
  complete: boolean;
};

export type ResearchLinksFormationStat = {
  entity: string;
  researchers: number;
  complete: number;
  incomplete: number;
  completePercent: number;
  essentialLinks: number;
};

export type ResearchLinksStats = {
  researchers: number;
  complete: number;
  incomplete: number;
  withNoEssential: number;
  withSecondary: number;
  formations: number;
  completeFormations: number;
  essentialCoverage: Record<EssentialLinkKey, number>;
  topFormations: ResearchLinksFormationStat[];
  weakFormations: ResearchLinksFormationStat[];
};

export type ResearchLinksPageData = {
  filters: ResearchLinksFilters;
  entities: string[];
  departments: string[];
  stats: ResearchLinksStats;
  rows: ResearchLinksRow[];
  exportRows: ResearchLinksRow[];
  pagination: {
    page: number;
    pageSize: number;
    totalCount: number;
    totalPages: number;
    rowOffset: number;
  };
};

export function toExternalHref(raw: string | null | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  if (/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/i.test(value)) {
    return `https://orcid.org/${value}`;
  }
  return `https://${value.replace(/^\/+/, "")}`;
}

function formationStats(rows: ResearchLinksRow[]): ResearchLinksFormationStat[] {
  const groups = new Map<string, ResearchLinksRow[]>();
  for (const row of rows) {
    const entity = row.entity || "بدون تشكيل";
    const list = groups.get(entity) ?? [];
    list.push(row);
    groups.set(entity, list);
  }
  return [...groups.entries()]
    .map(([entity, members]) => {
      const complete = members.filter((row) => row.complete).length;
      return {
        entity,
        researchers: members.length,
        complete,
        incomplete: members.length - complete,
        completePercent: members.length === 0 ? 0 : Math.round((complete / members.length) * 100),
        essentialLinks: members.reduce((sum, row) => sum + row.essentialCount, 0),
      };
    })
    .sort((a, b) => {
      if (b.completePercent !== a.completePercent) return b.completePercent - a.completePercent;
      if (b.essentialLinks !== a.essentialLinks) return b.essentialLinks - a.essentialLinks;
      return a.entity.localeCompare(b.entity, "ar");
    });
}

export function buildResearchLinksStats(rows: ResearchLinksRow[]): ResearchLinksStats {
  const formations = formationStats(rows);
  const essentialCoverage = Object.fromEntries(
    ESSENTIAL_LINK_KEYS.map((key) => [key, rows.filter((row) => row.essential[key]).length])
  ) as Record<EssentialLinkKey, number>;

  return {
    researchers: rows.length,
    complete: rows.filter((row) => row.complete).length,
    incomplete: rows.filter((row) => !row.complete).length,
    withNoEssential: rows.filter((row) => row.essentialCount === 0).length,
    withSecondary: rows.filter((row) => row.secondary.length > 0).length,
    formations: formations.length,
    completeFormations: formations.filter((item) => item.researchers > 0 && item.complete === item.researchers)
      .length,
    essentialCoverage,
    topFormations: [...formations]
      .sort((a, b) => {
        if (b.essentialLinks !== a.essentialLinks) return b.essentialLinks - a.essentialLinks;
        if (b.completePercent !== a.completePercent) return b.completePercent - a.completePercent;
        return a.entity.localeCompare(b.entity, "ar");
      })
      .slice(0, 5),
    weakFormations: [...formations]
      .sort((a, b) => {
        if (a.completePercent !== b.completePercent) return a.completePercent - b.completePercent;
        return a.entity.localeCompare(b.entity, "ar");
      })
      .slice(0, 5),
  };
}

export function parseOtherLinks(value: unknown): Array<{ label: string; url: string }> {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const row = item as { label?: unknown; url?: unknown };
      const url = typeof row.url === "string" ? row.url.trim() : "";
      if (!url) return null;
      const label = typeof row.label === "string" && row.label.trim() ? row.label.trim() : "رابط إضافي";
      return { label, url };
    })
    .filter((item): item is { label: string; url: string } => Boolean(item));
}
