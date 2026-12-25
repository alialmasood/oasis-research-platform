export const RESEARCH_INDICATOR_SOURCES = ["scopus", "orcid", "scholar"] as const;
export type ResearchIndicatorSource = (typeof RESEARCH_INDICATOR_SOURCES)[number];

export const RESEARCH_INDICATOR_PAGE_SIZE = 50;

export type ResearchIndicatorCoverage = "all" | "with_metrics" | "missing_link" | "no_metrics";

export type ResearchIndicatorFilters = {
  page: number;
  search: string;
  entity: string;
  department: string;
  coverage: ResearchIndicatorCoverage;
};

export type ResearchIndicatorStatus =
  | "ready"
  | "missing_link"
  | "pending"
  | "error";

export type ResearchIndicatorRow = {
  id: string;
  rank: number | null;
  name: string;
  academicTitle: string | null;
  email: string;
  entity: string | null;
  department: string | null;
  isActive: boolean;
  linked: boolean;
  status: ResearchIndicatorStatus;
  statusLabel: string;
  fetchedAt: string | null;
  profileUrl: string | null;
  primaryValue: number | null;
  hIndex: number | null;
  citations: number | null;
  publications: number | null;
  extraValue: number | null;
  extraLabel: string;
};

export type ResearchIndicatorSourceMeta = {
  source: ResearchIndicatorSource;
  href: string;
  label: string;
  shortLabel: string;
  primaryLabel: string;
  citationsLabel: string;
  publicationsLabel: string;
  extraLabel: string;
  rankingHint: string;
};

export type ResearchIndicatorStats = {
  researchers: number;
  linked: number;
  withMetrics: number;
  missingLink: number;
  errors: number;
};

export type ResearchIndicatorTop = ResearchIndicatorRow | null;

export type ResearchIndicatorsOverview = {
  researchers: number;
  sources: Array<
    ResearchIndicatorSourceMeta & {
      stats: ResearchIndicatorStats;
      top: ResearchIndicatorTop;
    }
  >;
};

export type ResearchIndicatorSourcePageData = {
  meta: ResearchIndicatorSourceMeta;
  filters: ResearchIndicatorFilters;
  entities: string[];
  departments: string[];
  stats: ResearchIndicatorStats;
  top: ResearchIndicatorTop;
  rows: ResearchIndicatorRow[];
  exportRows: ResearchIndicatorRow[];
  pagination: {
    page: number;
    pageSize: number;
    totalCount: number;
    totalPages: number;
    rowOffset: number;
  };
};

export const RESEARCH_INDICATOR_META: Record<ResearchIndicatorSource, ResearchIndicatorSourceMeta> = {
  scopus: {
    source: "scopus",
    href: "/admin/h-index/scopus",
    label: "مؤشرات سكوبس",
    shortLabel: "سكوبس",
    primaryLabel: "h-index",
    citationsLabel: "الاستشهادات",
    publicationsLabel: "الوثائق",
    extraLabel: "الوثائق المستشهدة",
    rankingHint: "الترتيب حسب h-index ثم الاستشهادات ثم عدد الوثائق",
  },
  orcid: {
    source: "orcid",
    href: "/admin/h-index/orcid",
    label: "مؤشرات أوركيد",
    shortLabel: "أوركيد",
    primaryLabel: "h-index",
    citationsLabel: "الاستشهادات",
    publicationsLabel: "الأعمال",
    extraLabel: "أعمال بمعرّف DOI",
    rankingHint: "الترتيب حسب h-index المحسوب من أعمال أوركيد ثم الاستشهادات ثم عدد الأعمال",
  },
  scholar: {
    source: "scholar",
    href: "/admin/h-index/scholar",
    label: "مؤشرات سكولار",
    shortLabel: "سكولار",
    primaryLabel: "h-index",
    citationsLabel: "الاستشهادات",
    publicationsLabel: "المنشورات",
    extraLabel: "i10-index",
    rankingHint: "الترتيب حسب h-index ثم الاستشهادات ثم i10-index",
  },
};
