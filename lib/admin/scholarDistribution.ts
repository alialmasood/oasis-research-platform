import { prisma } from "@/lib/db";
import { FACULTY_BASE_WHERE } from "@/lib/admin/facultyRepo";
import {
  buildGoogleScholarProfileUrl,
  extractGoogleScholarUserId,
} from "@/lib/research/externalProfileMetrics";
import { writeSourceCache } from "@/lib/research/sourceProfiles/cache";
import {
  emptyGoogleScholarPayload,
  mergeGoogleScholarDomMetrics,
  runGoogleScholarScreenshotDomAttempt,
} from "@/lib/research/sourceProfiles/googleScholarScreenshot";
import { isScholarDistributionScanEnabled } from "@/lib/research/sourceProfiles/flags";
import {
  matchScholarAccount,
  metricValue,
  payloadFromScholarExport,
  type ScholarLinkExportRow,
  type ScholarMatchUser,
  type ScholarMetricExportRow,
  type ScholarPublicationExportRow,
  type ScholarScanResult,
} from "./scholarDistributionShared";

export type ScholarScanJobStatus = {
  running: boolean;
  scanEnabled: boolean;
  total: number;
  done: number;
  currentName: string | null;
  results: ScholarScanResult[];
  error: string | null;
};

type ScanJob = ScholarScanJobStatus & {
  rows: ScholarLinkExportRow[];
};

let scanJob: ScanJob | null = null;

function displayName(user: {
  fullNameAr: string | null;
  fullNameEn: string | null;
  email: string;
}): string {
  return user.fullNameAr?.trim() || user.fullNameEn?.trim() || user.email;
}

export async function loadScholarMatchUsers(): Promise<ScholarMatchUser[]> {
  const users = await prisma.user.findMany({
    where: FACULTY_BASE_WHERE,
    select: {
      id: true,
      email: true,
      fullNameAr: true,
      fullNameEn: true,
      researcherLinks: { select: { googleScholar: true } },
    },
  });
  return users.map((user) => ({
    id: user.id,
    name: displayName(user),
    email: user.email,
    googleScholar: user.researcherLinks?.googleScholar ?? null,
  }));
}

function emptyScanResult(
  row: ScholarLinkExportRow,
  status: string,
  error: string
): ScholarScanResult {
  const scholarUserId = extractGoogleScholarUserId(row.scholarUrl) || "";
  return {
    name: row.name,
    email: row.email,
    scholarUrl: row.scholarUrl,
    scholarUserId,
    displayName: "",
    affiliation: "",
    verifiedEmail: "",
    interests: "",
    citationsAll: null,
    citationsRecent: null,
    hIndexAll: null,
    hIndexRecent: null,
    i10IndexAll: null,
    i10IndexRecent: null,
    citationsByYear: "",
    publicationsCount: 0,
    status,
    error,
    publications: [],
  };
}

async function scanOne(row: ScholarLinkExportRow): Promise<ScholarScanResult> {
  const scholarUserId = extractGoogleScholarUserId(row.scholarUrl);
  if (!scholarUserId) {
    return emptyScanResult(row, "رابط غير صالح", "تعذّر قراءة معرّف Google Scholar من الرابط.");
  }
  const attempt = await runGoogleScholarScreenshotDomAttempt(scholarUserId);
  if (!attempt.ok) {
    return emptyScanResult(
      row,
      "فشل الجلب",
      attempt.failure.detail || attempt.failure.kind
    );
  }
  const payload = mergeGoogleScholarDomMetrics(
    emptyGoogleScholarPayload(scholarUserId, "pending_capture"),
    attempt.metrics
  );
  return {
    name: row.name,
    email: row.email,
    scholarUrl: row.scholarUrl || buildGoogleScholarProfileUrl(scholarUserId),
    scholarUserId,
    displayName: payload.displayName || "",
    affiliation: payload.affiliation || "",
    verifiedEmail: payload.verifiedEmail || "",
    interests: payload.interests.join(" | "),
    citationsAll: metricValue(payload.citationsAll),
    citationsRecent: metricValue(payload.citationsRecent),
    hIndexAll: metricValue(payload.hIndexAll),
    hIndexRecent: metricValue(payload.hIndexRecent),
    i10IndexAll: metricValue(payload.i10IndexAll),
    i10IndexRecent: metricValue(payload.i10IndexRecent),
    citationsByYear: JSON.stringify(payload.citationsByYear || {}),
    publicationsCount: payload.publications.length,
    status: "تم الجلب",
    error: "",
    publications: payload.publications,
  };
}

async function runScanJob(): Promise<void> {
  if (!scanJob) return;
  for (const row of scanJob.rows) {
    if (!scanJob.running) return;
    scanJob.currentName = row.name || row.email || row.scholarUrl;
    try {
      const result = await scanOne(row);
      scanJob.results.push(result);
    } catch (err) {
      scanJob.results.push(
        emptyScanResult(
          row,
          "فشل الجلب",
          err instanceof Error ? err.message.slice(0, 180) : "scan_failed"
        )
      );
    }
    scanJob.done += 1;
  }
  scanJob.running = false;
  scanJob.currentName = null;
}

export function getScholarScanStatus(): ScholarScanJobStatus {
  return {
    running: Boolean(scanJob?.running),
    scanEnabled: isScholarDistributionScanEnabled(),
    total: scanJob?.total ?? 0,
    done: scanJob?.done ?? 0,
    currentName: scanJob?.currentName ?? null,
    results: scanJob?.results ?? [],
    error: scanJob?.error ?? null,
  };
}

export function startScholarScan(rows: ScholarLinkExportRow[]): ScholarScanJobStatus {
  if (!isScholarDistributionScanEnabled()) {
    return {
      ...getScholarScanStatus(),
      error: "فحص روابط سكولار يتم في بيئة التطوير فقط.",
    };
  }
  if (scanJob?.running) return getScholarScanStatus();
  const usable = rows.filter((row) => row.scholarUrl.trim());
  scanJob = {
    running: true,
    scanEnabled: true,
    total: usable.length,
    done: 0,
    currentName: null,
    results: [],
    error: usable.length ? null : "لا توجد روابط سكولار في الملف.",
    rows: usable,
  };
  if (!usable.length) {
    scanJob.running = false;
    return getScholarScanStatus();
  }
  void runScanJob().catch((err) => {
    if (!scanJob) return;
    scanJob.running = false;
    scanJob.error = err instanceof Error ? err.message.slice(0, 180) : "scan_failed";
  });
  return getScholarScanStatus();
}

export async function distributeScholarResults(args: {
  metrics: ScholarMetricExportRow[];
  publications: ScholarPublicationExportRow[];
}): Promise<{
  matched: number;
  skipped: number;
  failed: number;
  rows: Array<{ name: string; email: string; status: string }>;
}> {
  const users = await loadScholarMatchUsers();
  const pubsByKey = new Map<string, ScholarPublicationExportRow[]>();
  for (const pub of args.publications) {
    const key = `${pub.email.trim().toLowerCase()}|${pub.scholarUserId || pub.scholarUrl}`;
    const list = pubsByKey.get(key) ?? [];
    list.push(pub);
    pubsByKey.set(key, list);
  }

  const rows: Array<{ name: string; email: string; status: string }> = [];
  let matched = 0;
  let skipped = 0;
  let failed = 0;

  for (const metric of args.metrics) {
    if (metric.status && metric.status !== "تم الجلب") {
      skipped += 1;
      rows.push({
        name: metric.name,
        email: metric.email,
        status: metric.error || metric.status || "لم يُجلب",
      });
      continue;
    }
    const user = matchScholarAccount(metric, users);
    if (!user) {
      skipped += 1;
      rows.push({
        name: metric.name,
        email: metric.email,
        status: "لا يوجد حساب مطابق",
      });
      continue;
    }
    const externalId =
      extractGoogleScholarUserId(user.googleScholar) ||
      extractGoogleScholarUserId(metric.scholarUserId) ||
      extractGoogleScholarUserId(metric.scholarUrl);
    if (!externalId) {
      skipped += 1;
      rows.push({
        name: metric.name,
        email: metric.email,
        status: "لا يوجد معرّف سكولار للحساب",
      });
      continue;
    }
    const key = `${metric.email.trim().toLowerCase()}|${metric.scholarUserId || metric.scholarUrl}`;
    const pubs = pubsByKey.get(key) ?? [];
    try {
      const payload = payloadFromScholarExport(metric, pubs, externalId);
      await writeSourceCache({
        userId: user.id,
        source: "GOOGLE_SCHOLAR",
        externalId,
        status: "READY",
        payload,
        errorCode: null,
        errorMessage: null,
        fetchedAt: new Date(),
        expiresAt: null,
        lockOwnerToken: "",
      });
      matched += 1;
      rows.push({
        name: metric.name,
        email: metric.email,
        status: "تم التوزيع",
      });
    } catch (err) {
      failed += 1;
      rows.push({
        name: metric.name,
        email: metric.email,
        status: err instanceof Error ? err.message.slice(0, 120) : "فشل التوزيع",
      });
    }
  }

  return { matched, skipped, failed, rows };
}
