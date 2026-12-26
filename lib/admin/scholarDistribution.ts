import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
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

type ScanRuntime = {
  job: ScanJob | null;
  loop: boolean;
  restored: boolean;
};

const scanRuntime: ScanRuntime = (() => {
  const g = globalThis as typeof globalThis & { __uobScholarScan?: ScanRuntime };
  if (!g.__uobScholarScan) {
    g.__uobScholarScan = { job: null, loop: false, restored: false };
  }
  return g.__uobScholarScan;
})();

function scanJobFile() {
  return path.join(process.cwd(), ".next", "scholar-scan-job.json");
}

async function persistScanJob() {
  try {
    await mkdir(path.dirname(scanJobFile()), { recursive: true });
    await writeFile(scanJobFile(), JSON.stringify(scanRuntime.job), "utf8");
  } catch {
    // التقدم يبقى في الذاكرة حتى لو تعذّر حفظ الملف
  }
}

async function restoreScanJob() {
  if (scanRuntime.restored || scanRuntime.job) {
    scanRuntime.restored = true;
    return;
  }
  scanRuntime.restored = true;
  try {
    const raw = await readFile(scanJobFile(), "utf8");
    const parsed = JSON.parse(raw) as ScanJob | null;
    if (parsed && Array.isArray(parsed.rows)) {
      scanRuntime.job = parsed;
    }
  } catch {
    // لا توجد مهمة محفوظة
  }
}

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
  const attempt = await runGoogleScholarScreenshotDomAttempt(scholarUserId, {
    bulk: true,
  });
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
  if (scanRuntime.loop) return;
  scanRuntime.loop = true;
  try {
    while (scanRuntime.job?.running) {
      const job = scanRuntime.job;
      const row = job.rows[job.done];
      if (!row) break;
      job.currentName = row.name || row.email || row.scholarUrl;
      await persistScanJob();
      try {
        const result = await scanOne(row);
        job.results.push(result);
      } catch (err) {
        job.results.push(
          emptyScanResult(
            row,
            "فشل الجلب",
            err instanceof Error ? err.message.slice(0, 180) : "scan_failed"
          )
        );
      }
      job.done += 1;
      await persistScanJob();
    }
    if (scanRuntime.job) {
      scanRuntime.job.running = false;
      scanRuntime.job.currentName = null;
      await persistScanJob();
    }
  } finally {
    scanRuntime.loop = false;
  }
}

function summarizeResults(
  results: ScholarScanResult[],
  includePublications: boolean
): ScholarScanResult[] {
  if (includePublications) return results;
  return results.map((row) => ({ ...row, publications: [] }));
}

export async function getScholarScanStatus(options?: {
  includePublications?: boolean;
}): Promise<ScholarScanJobStatus> {
  await restoreScanJob();
  const job = scanRuntime.job;
  return {
    running: Boolean(job?.running),
    scanEnabled: isScholarDistributionScanEnabled(),
    total: job?.total ?? 0,
    done: job?.done ?? 0,
    currentName: job?.currentName ?? null,
    results: summarizeResults(job?.results ?? [], Boolean(options?.includePublications)),
    error: job?.error ?? null,
  };
}

export async function startScholarScan(
  rows: ScholarLinkExportRow[]
): Promise<ScholarScanJobStatus> {
  await restoreScanJob();
  if (!isScholarDistributionScanEnabled()) {
    return {
      ...(await getScholarScanStatus()),
      error: "فحص روابط سكولار يتم في بيئة التطوير فقط.",
    };
  }
  if (scanRuntime.job?.running || scanRuntime.loop) {
    return getScholarScanStatus();
  }
  const usable = rows.filter((row) => row.scholarUrl.trim());
  scanRuntime.job = {
    running: true,
    scanEnabled: true,
    total: usable.length,
    done: 0,
    currentName: usable[0]
      ? usable[0].name || usable[0].email || usable[0].scholarUrl
      : null,
    results: [],
    error: usable.length ? null : "لا توجد روابط سكولار في الملف.",
    rows: usable,
  };
  await persistScanJob();
  if (!usable.length) {
    scanRuntime.job.running = false;
    await persistScanJob();
    return getScholarScanStatus();
  }
  void runScanJob().catch((err) => {
    if (!scanRuntime.job) return;
    scanRuntime.job.running = false;
    scanRuntime.job.error =
      err instanceof Error ? err.message.slice(0, 180) : "scan_failed";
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
