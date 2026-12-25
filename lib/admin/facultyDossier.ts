import { getFullCvData, type CvListItem } from "@/lib/cv/getFullCvData";
import { buildPublicCvPath } from "@/lib/cv/slug";
import { getComparisonData } from "@/lib/comparisonRepo";
import { readIndependentSourceProfiles } from "@/lib/research/sourceProfiles/reader";
import type {
  NullableMetric,
  SourcePayload,
  SourceProfileView,
} from "@/lib/research/sourceProfiles/types";

export type DossierLink = { label: string; url: string };

export type DossierActivitySection = {
  key: string;
  label: string;
  totalCount: number;
  items: CvListItem[];
};

export type DossierPublication = {
  title: string;
  year: number | null;
  detail: string | null;
  url: string | null;
};

export type DossierMetric = { label: string; value: number | null };

export type DossierSource = {
  source: string;
  label: string;
  statusLabel: string;
  profileUrl: string | null;
  note: string | null;
  metrics: DossierMetric[];
  publications: DossierPublication[];
  publicationsTotal: number;
};

export type DossierPeer = {
  id: string;
  name: string;
  department: string;
  points: number;
};

export type DossierComparison = {
  year: number;
  totalPoints: number;
  universityRank: number;
  collegeRank: number;
  departmentRank: number;
  totalResearchers: number;
  collegeAveragePoints: number;
  departmentAveragePoints: number;
  researchCount: number;
  activitiesCount: number;
  categories: Array<{
    label: string;
    total: number;
    metrics: Array<{ label: string; count: number; points: number }>;
  }>;
  metricRanks: Array<{ label: string; value: number; rank: number }>;
  badges: Array<{ label: string; description: string | null }>;
  similar: Array<{
    userId: string;
    name: string;
    department: string;
    points: number;
    pointDiff: number;
    sharedTags: string[];
  }>;
  collegePeers: DossierPeer[];
  departmentPeers: DossierPeer[];
};

export type AdminFacultyDossier = {
  cvPath: string | null;
  cvPublicEnabled: boolean;
  headline: string | null;
  bio: string | null;
  links: DossierLink[];
  languages: Array<{ name: string; level: string }>;
  skills: Array<{ name: string; level: string }>;
  experiences: Array<{
    title: string;
    organization: string | null;
    period: string;
    description: string | null;
  }>;
  activities: DossierActivitySection[];
  sources: DossierSource[];
  comparison: DossierComparison | null;
};

const ACTIVITY_META: Array<{
  key: keyof NonNullable<Awaited<ReturnType<typeof getFullCvData>>>["activities"];
  label: string;
}> = [
  { key: "research", label: "البحوث المسجّلة" },
  { key: "conferences", label: "المؤتمرات" },
  { key: "journals", label: "عضويات المجلات" },
  { key: "reviewing", label: "التقويم العلمي" },
  { key: "supervision", label: "الإشراف" },
  { key: "courses", label: "الدورات" },
  { key: "seminars", label: "الندوات" },
  { key: "workshops", label: "ورش العمل" },
  { key: "committees", label: "اللجان" },
  { key: "positions", label: "المناصب" },
  { key: "assignments", label: "التكليفات" },
  { key: "certificates", label: "شهادات المشاركة" },
  { key: "thanks", label: "كتب الشكر" },
  { key: "volunteering", label: "الأعمال الطوعية" },
  { key: "fieldVisits", label: "الزيارات الميدانية" },
];

const COUNT_KEY: Record<string, string> = {
  research: "researchCount",
  conferences: "conferencesCount",
  journals: "journalsCount",
  reviewing: "reviewingCount",
  supervision: "supervisionCount",
  courses: "coursesCount",
  seminars: "seminarsCount",
  workshops: "workshopsCount",
  committees: "committeesCount",
  positions: "positionsCount",
  assignments: "assignmentsCount",
  certificates: "certificatesCount",
  thanks: "thanksCount",
  volunteering: "volunteeringCount",
  fieldVisits: "fieldVisitsCount",
};

const SOURCE_LABELS: Record<string, string> = {
  ORCID: "ORCID",
  SCOPUS: "Scopus",
  GOOGLE_SCHOLAR: "Google Scholar",
  OPENALEX: "OpenAlex",
  RESEARCHGATE: "ResearchGate",
  WEB_OF_SCIENCE: "Web of Science",
};

const STATUS_LABELS: Record<string, string> = {
  READY: "بيانات جاهزة",
  MISSING_LINK: "لا يوجد رابط",
  UNAVAILABLE: "غير متاح",
  ERROR: "تعذّر الجلب",
  SYNCING: "قيد التحديث",
  STALE: "بيانات غير محدّثة",
};

const PUBLICATION_CAP = 40;

function metricValue(metric: NullableMetric | null | undefined): number | null {
  if (!metric || !metric.available || metric.value == null || !Number.isFinite(metric.value)) {
    return null;
  }
  return metric.value;
}

function pushMetric(metrics: DossierMetric[], label: string, value: number | null) {
  metrics.push({ label, value });
}

function summarizePayload(payload: SourcePayload | null): {
  metrics: DossierMetric[];
  publications: DossierPublication[];
  publicationsTotal: number;
} {
  const metrics: DossierMetric[] = [];
  const publications: DossierPublication[] = [];
  if (!payload) return { metrics, publications, publicationsTotal: 0 };

  if (payload.source === "SCOPUS") {
    pushMetric(metrics, "معامل h", metricValue(payload.hIndex));
    pushMetric(metrics, "الاستشهادات", metricValue(payload.citationsCount));
    pushMetric(metrics, "الوثائق", metricValue(payload.documentsCount));
    pushMetric(metrics, "الوثائق المستشهَد بها", metricValue(payload.citingDocumentsCount));
    for (const doc of payload.documents) {
      publications.push({
        title: doc.title,
        year: doc.year,
        detail: [doc.publicationName, doc.citedByCount != null ? `${doc.citedByCount} استشهاد` : null]
          .filter(Boolean)
          .join(" · ") || null,
        url: doc.url,
      });
    }
    return {
      metrics,
      publications: publications.slice(0, PUBLICATION_CAP),
      publicationsTotal: payload.documentsTotalReported ?? payload.documents.length,
    };
  }

  if (payload.source === "ORCID") {
    pushMetric(metrics, "الأعمال", payload.totalWorks);
    for (const work of payload.works) {
      publications.push({
        title: work.title,
        year: work.year,
        detail: work.journal,
        url: work.url,
      });
    }
    return {
      metrics,
      publications: publications.slice(0, PUBLICATION_CAP),
      publicationsTotal: payload.totalWorks,
    };
  }

  if (payload.source === "OPENALEX") {
    pushMetric(metrics, "معامل h", metricValue(payload.hIndex));
    pushMetric(metrics, "الاستشهادات", metricValue(payload.citations));
    pushMetric(metrics, "i10", metricValue(payload.i10Index));
    pushMetric(metrics, "البحوث", payload.worksCount);
    for (const work of payload.works) {
      publications.push({
        title: work.title,
        year: work.year,
        detail: `${work.citedBy} استشهاد`,
        url: work.url,
      });
    }
    return {
      metrics,
      publications: publications.slice(0, PUBLICATION_CAP),
      publicationsTotal: payload.works.length,
    };
  }

  if (payload.source === "GOOGLE_SCHOLAR") {
    pushMetric(metrics, "معامل h", metricValue(payload.hIndexAll));
    pushMetric(metrics, "معامل h حديث", metricValue(payload.hIndexRecent));
    pushMetric(metrics, "الاستشهادات", metricValue(payload.citationsAll));
    pushMetric(metrics, "i10", metricValue(payload.i10IndexAll));
    for (const pub of payload.publications) {
      publications.push({
        title: pub.title,
        year: pub.year,
        detail: [pub.venue, pub.citedBy != null ? `${pub.citedBy} استشهاد` : null]
          .filter(Boolean)
          .join(" · ") || null,
        url: pub.url,
      });
    }
    return {
      metrics,
      publications: publications.slice(0, PUBLICATION_CAP),
      publicationsTotal: payload.publicationsRetrieved,
    };
  }

  if (payload.source === "RESEARCHGATE") {
    pushMetric(metrics, "معامل h", metricValue(payload.hIndex));
    pushMetric(metrics, "الاستشهادات", metricValue(payload.citations));
    pushMetric(metrics, "مؤشر الاهتمام", metricValue(payload.researchInterestScore));
    pushMetric(metrics, "القراءات", metricValue(payload.reads));
    for (const item of payload.items) {
      publications.push({
        title: item.title,
        year: item.year,
        detail: item.citations != null ? `${item.citations} استشهاد` : item.type,
        url: item.url,
      });
    }
    return {
      metrics,
      publications: publications.slice(0, PUBLICATION_CAP),
      publicationsTotal: metricValue(payload.researchItemsCount) ?? payload.items.length,
    };
  }

  pushMetric(metrics, "معامل h", metricValue(payload.core.hIndex));
  pushMetric(metrics, "المنشورات", metricValue(payload.core.publications));
  pushMetric(metrics, "مرات الاستشهاد", metricValue(payload.core.sumTimesCited));
  for (const doc of payload.documents) {
    publications.push({
      title: doc.title,
      year: doc.year,
      detail: doc.venue,
      url: doc.url,
    });
  }
  return {
    metrics,
    publications: publications.slice(0, PUBLICATION_CAP),
    publicationsTotal: payload.documentsRetrieved,
  };
}

function summarizeSource(view: SourceProfileView): DossierSource {
  const summary = summarizePayload(view.payload);
  return {
    source: view.source,
    label: SOURCE_LABELS[view.source] ?? view.source,
    statusLabel: STATUS_LABELS[view.status] ?? view.status,
    profileUrl: view.profileUrl,
    note: view.payload ? null : view.errorMessage,
    metrics: summary.metrics,
    publications: summary.publications,
    publicationsTotal: summary.publicationsTotal,
  };
}

function collectLinks(
  links: NonNullable<Awaited<ReturnType<typeof getFullCvData>>>["links"]
): DossierLink[] {
  if (!links) return [];
  const pairs: Array<[string, string | null]> = [
    ["Google Scholar", links.googleScholar],
    ["Scopus", links.scopus],
    ["ORCID", links.orcid],
    ["ResearchGate", links.researchGate],
    ["Web of Science", links.webOfScience],
    ["PubMed", links.pubmed],
    ["LinkedIn", links.linkedIn],
    ["GitHub", links.github],
    ["الموقع الشخصي", links.personalWebsite],
  ];
  const result: DossierLink[] = [];
  for (const [label, url] of pairs) {
    if (url?.trim()) result.push({ label, url: url.trim() });
  }
  for (const extra of links.otherLinks) {
    if (extra.url?.trim()) result.push({ label: extra.label, url: extra.url.trim() });
  }
  return result;
}

export async function getAdminFacultyDossier(userId: string): Promise<AdminFacultyDossier> {
  const year = new Date().getFullYear();

  const [cv, sourcesResult, comparisonResult] = await Promise.all([
    getFullCvData(userId, "ar").catch(() => null),
    readIndependentSourceProfiles(userId).catch(() => null),
    getComparisonData(userId, { year, period: "all", metric: "all" }).catch(() => null),
  ]);

  const counts = comparisonResult?.currentUser;
  const countRecord: Record<string, number> = counts
    ? {
        researchCount: counts.researchCount,
        conferencesCount: counts.conferencesCount,
        journalsCount: counts.journalsCount,
        reviewingCount: counts.reviewingCount,
        supervisionCount: counts.supervisionCount,
        coursesCount: counts.coursesCount,
        seminarsCount: counts.seminarsCount,
        workshopsCount: counts.workshopsCount,
        committeesCount: counts.committeesCount,
        positionsCount: counts.positionsCount,
        assignmentsCount: counts.assignmentsCount,
        certificatesCount: counts.certificatesCount,
        thanksCount: counts.thanksCount,
        volunteeringCount: counts.volunteeringCount,
        fieldVisitsCount: counts.fieldVisitsCount,
      }
    : {};

  const activities: DossierActivitySection[] = ACTIVITY_META.map((section) => {
    const items = cv?.activities[section.key] ?? [];
    const countField = COUNT_KEY[section.key];
    const totalCount = countField && countRecord[countField] != null ? countRecord[countField] : items.length;
    return {
      key: section.key,
      label: section.label,
      totalCount: Number.isFinite(totalCount) ? totalCount : items.length,
      items,
    };
  }).filter((section) => section.totalCount > 0 || section.items.length > 0);

  const comparison: DossierComparison | null = comparisonResult
    ? {
        year,
        totalPoints: comparisonResult.currentUser.totalPoints,
        universityRank: comparisonResult.ranks.universityRank,
        collegeRank: comparisonResult.ranks.collegeRank,
        departmentRank: comparisonResult.ranks.departmentRank,
        totalResearchers: comparisonResult.overview.totalResearchers,
        collegeAveragePoints: comparisonResult.overview.collegeAveragePoints,
        departmentAveragePoints: comparisonResult.overview.departmentAveragePoints,
        researchCount: comparisonResult.currentUser.researchCount,
        activitiesCount: comparisonResult.currentUser.activitiesCount,
        categories: comparisonResult.categories.map((category) => ({
          label: category.label,
          total: category.total,
          metrics: category.metrics.map((metric) => ({
            label: metric.label,
            count: metric.value,
            points: metric.value * metric.weight,
          })),
        })),
        metricRanks: comparisonResult.metricTabs.map((tab) => ({
          label: tab.label,
          value: tab.myValue,
          rank: tab.myRank,
        })),
        badges: comparisonResult.badges.map((badge) => ({
          label: badge.label,
          description: badge.description ?? null,
        })),
        similar: comparisonResult.similar.slice(0, 8).map((entry) => ({
          userId: entry.userId,
          name: entry.name,
          department: entry.department,
          points: entry.score,
          pointDiff: entry.pointDiff,
          sharedTags: entry.sharedTags,
        })),
        collegePeers: comparisonResult.top5College.slice(0, 5).map((peer) => ({
          id: peer.id,
          name: peer.fullName,
          department: peer.departmentName,
          points: peer.totalPoints,
        })),
        departmentPeers: comparisonResult.top3Department.slice(0, 3).map((peer) => ({
          id: peer.id,
          name: peer.fullName,
          department: peer.departmentName,
          points: peer.totalPoints,
        })),
      }
    : null;

  return {
    cvPath: cv?.cvPublicEnabled && cv.profileSlug ? buildPublicCvPath(cv.profileSlug) : null,
    cvPublicEnabled: Boolean(cv?.cvPublicEnabled),
    headline: cv?.identity.headline ?? null,
    bio: cv?.identity.bio ?? null,
    links: collectLinks(cv?.links ?? null),
    languages: cv?.languages ?? [],
    skills: cv?.skills ?? [],
    experiences: cv?.experiences ?? [],
    activities,
    sources: (sourcesResult?.sources ?? []).map(summarizeSource),
    comparison,
  };
}
