import { extractGoogleScholarUserId } from "@/lib/research/externalProfileMetrics";
import type {
  GoogleScholarPayload,
  GoogleScholarPublication,
  NullableMetric,
} from "@/lib/research/sourceProfiles/types";

export type ScholarLinkExportRow = {
  name: string;
  email: string;
  scholarUrl: string;
};

export type ScholarMetricExportRow = {
  name: string;
  email: string;
  scholarUrl: string;
  scholarUserId: string;
  displayName: string;
  affiliation: string;
  verifiedEmail: string;
  interests: string;
  citationsAll: number | null;
  citationsRecent: number | null;
  hIndexAll: number | null;
  hIndexRecent: number | null;
  i10IndexAll: number | null;
  i10IndexRecent: number | null;
  citationsByYear: string;
  publicationsCount: number;
  status: string;
  error: string;
};

export type ScholarPublicationExportRow = {
  email: string;
  scholarUrl: string;
  scholarUserId: string;
  title: string;
  authors: string;
  venue: string;
  year: number | null;
  citedBy: number | null;
  url: string;
};

export type ScholarScanResult = ScholarMetricExportRow & {
  publications: GoogleScholarPublication[];
};

export type ScholarMatchUser = {
  id: string;
  name: string;
  email: string;
  googleScholar: string | null;
};

export function normalizeScholarEmail(value: string | null | undefined): string {
  return String(value || "")
    .trim()
    .toLowerCase();
}

export function normalizeScholarName(value: string | null | undefined): string {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function metricValue(metric: NullableMetric | null | undefined): number | null {
  if (!metric || metric.value == null || !Number.isFinite(metric.value)) return null;
  return metric.value;
}

export function scholarLinkRowsFromUnknown(
  rows: Array<Record<string, unknown>>
): ScholarLinkExportRow[] {
  const out: ScholarLinkExportRow[] = [];
  for (const row of rows) {
    const name = String(row["الاسم"] ?? row.name ?? "").trim();
    const email = String(row["البريد الإلكتروني"] ?? row["البريد الالكتروني"] ?? row.email ?? "").trim();
    const scholarUrl = String(
      row["رابط سكولار"] ?? row["Google Scholar"] ?? row.scholarUrl ?? ""
    ).trim();
    if (!name && !email && !scholarUrl) continue;
    out.push({ name, email, scholarUrl });
  }
  return out;
}

export function scholarMetricRowsFromUnknown(
  rows: Array<Record<string, unknown>>
): ScholarMetricExportRow[] {
  return rows.map((row) => ({
    name: String(row["الاسم"] ?? row.name ?? "").trim(),
    email: String(row["البريد الإلكتروني"] ?? row["البريد الالكتروني"] ?? row.email ?? "").trim(),
    scholarUrl: String(row["رابط سكولار"] ?? row.scholarUrl ?? "").trim(),
    scholarUserId: String(row["معرف سكولار"] ?? row.scholarUserId ?? "").trim(),
    displayName: String(row["الاسم في سكولار"] ?? row.displayName ?? "").trim(),
    affiliation: String(row["الانتماء"] ?? row.affiliation ?? "").trim(),
    verifiedEmail: String(row["البريد الموثق"] ?? row.verifiedEmail ?? "").trim(),
    interests: String(row["الاهتمامات"] ?? row.interests ?? "").trim(),
    citationsAll: asNumber(row["Citations All"] ?? row.citationsAll),
    citationsRecent: asNumber(row["Citations Recent"] ?? row.citationsRecent),
    hIndexAll: asNumber(row["h-index All"] ?? row.hIndexAll),
    hIndexRecent: asNumber(row["h-index Recent"] ?? row.hIndexRecent),
    i10IndexAll: asNumber(row["i10-index All"] ?? row.i10IndexAll),
    i10IndexRecent: asNumber(row["i10-index Recent"] ?? row.i10IndexRecent),
    citationsByYear: String(row["الاستشهادات حسب السنة"] ?? row.citationsByYear ?? "").trim(),
    publicationsCount: asNumber(row["عدد البحوث"] ?? row.publicationsCount) ?? 0,
    status: String(row["الحالة"] ?? row.status ?? "").trim(),
    error: String(row["الخطأ"] ?? row.error ?? "").trim(),
  }));
}

export function scholarPublicationRowsFromUnknown(
  rows: Array<Record<string, unknown>>
): ScholarPublicationExportRow[] {
  return rows
    .map((row) => ({
      email: String(row["البريد الإلكتروني"] ?? row["البريد الالكتروني"] ?? row.email ?? "").trim(),
      scholarUrl: String(row["رابط سكولار"] ?? row.scholarUrl ?? "").trim(),
      scholarUserId: String(row["معرف سكولار"] ?? row.scholarUserId ?? "").trim(),
      title: String(row["العنوان"] ?? row.title ?? "").trim(),
      authors: String(row["المؤلفون"] ?? row.authors ?? "").trim(),
      venue: String(row["المصدر"] ?? row.venue ?? "").trim(),
      year: asNumber(row["السنة"] ?? row.year),
      citedBy: asNumber(row["الاستشهادات"] ?? row.citedBy),
      url: String(row["الرابط"] ?? row.url ?? "").trim(),
    }))
    .filter((row) => row.title);
}

function asNumber(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(String(value).replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

export function matchScholarAccount(
  row: { name: string; email: string; scholarUrl: string; scholarUserId?: string },
  users: ScholarMatchUser[]
): ScholarMatchUser | null {
  const email = normalizeScholarEmail(row.email);
  if (email) {
    const hits = users.filter((user) => normalizeScholarEmail(user.email) === email);
    if (hits.length === 1) return hits[0]!;
  }
  const scholarId =
    extractGoogleScholarUserId(row.scholarUserId || "") ||
    extractGoogleScholarUserId(row.scholarUrl);
  if (scholarId) {
    const hits = users.filter(
      (user) => extractGoogleScholarUserId(user.googleScholar) === scholarId
    );
    if (hits.length === 1) return hits[0]!;
  }
  const name = normalizeScholarName(row.name);
  if (name) {
    const hits = users.filter((user) => normalizeScholarName(user.name) === name);
    if (hits.length === 1) return hits[0]!;
  }
  return null;
}

function asMetric(value: number | null): NullableMetric {
  if (value == null || !Number.isFinite(value)) {
    return { value: null, available: false, reason: "not_on_page" };
  }
  return { value, available: true, reason: null };
}

export function payloadFromScholarExport(
  metric: ScholarMetricExportRow,
  publications: ScholarPublicationExportRow[],
  externalId: string
): GoogleScholarPayload {
  let citationsByYear: Record<string, number> = {};
  if (metric.citationsByYear) {
    try {
      const parsed = JSON.parse(metric.citationsByYear) as Record<string, unknown>;
      for (const [year, count] of Object.entries(parsed)) {
        const n = asNumber(count);
        if (/^(19|20)\d{2}$/.test(year) && n != null) citationsByYear[year] = n;
      }
    } catch {
      citationsByYear = {};
    }
  }
  const pubs: GoogleScholarPublication[] = publications.map((pub) => ({
    title: pub.title,
    authors: pub.authors || null,
    venue: pub.venue || null,
    year: pub.year,
    citedBy: pub.citedBy,
    url: pub.url || null,
  }));
  return {
    source: "GOOGLE_SCHOLAR",
    externalId,
    profileUrl: metric.scholarUrl || `https://scholar.google.com/citations?user=${externalId}&hl=en`,
    displayName: metric.displayName || metric.name || null,
    affiliation: metric.affiliation || null,
    verifiedEmail: metric.verifiedEmail || null,
    interests: metric.interests
      ? metric.interests.split("|").map((item) => item.trim()).filter(Boolean)
      : [],
    citationsAll: asMetric(metric.citationsAll),
    citationsRecent: asMetric(metric.citationsRecent),
    hIndexAll: asMetric(metric.hIndexAll),
    hIndexRecent: asMetric(metric.hIndexRecent),
    i10IndexAll: asMetric(metric.i10IndexAll),
    i10IndexRecent: asMetric(metric.i10IndexRecent),
    citationsByYear,
    publications: pubs,
    publicationsRetrieved: pubs.length,
    publicationsTruncated: false,
    metricsSource: "screenshot_dom",
    notes: ["وُزعت مؤشرات وبحوث Google Scholar من ملف الإدارة."],
  };
}
