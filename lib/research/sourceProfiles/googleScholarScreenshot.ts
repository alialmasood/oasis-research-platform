import { spawn } from "node:child_process";
import { access, mkdir, readdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { buildGoogleScholarProfileUrl } from "@/lib/research/externalProfileMetrics";
import {
  classifyHttpStatus,
  classifyPipelineFailure,
  createIsolatedRunDir,
  createRunId,
  isRetryableCaptureFailure,
  logCaptureEvent,
  removeRunDir,
  shouldUseHeadlessBrowser,
  type CaptureFailure,
} from "./captureRuntime";
import type {
  GoogleScholarPayload,
  GoogleScholarPublication,
  NullableMetric,
} from "./types";

export type GoogleScholarDomMetrics = {
  displayName?: string | null;
  affiliation?: string | null;
  interests?: string[];
  citationsAll: number | null;
  citationsRecent: number | null;
  hIndexAll: number | null;
  hIndexRecent: number | null;
  i10IndexAll: number | null;
  i10IndexRecent: number | null;
  citationsByYear?: Record<string, number>;
  publications?: GoogleScholarPublication[];
  publicationsTruncated?: boolean;
};

export type GoogleScholarCaptureAttempt =
  | {
      ok: true;
      metrics: GoogleScholarDomMetrics;
      via: "text_first" | "pipeline";
      runId: string;
    }
  | { ok: false; failure: CaptureFailure; runId: string };

function asMetric(
  value: number | null | undefined,
  reason = "not_on_page"
): NullableMetric {
  if (value == null || !Number.isFinite(value)) {
    return { value: null, available: false, reason };
  }
  return { value, available: true, reason: null };
}

function normalizePubs(raw: unknown): GoogleScholarPublication[] {
  if (!Array.isArray(raw)) return [];
  const out: GoogleScholarPublication[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    const title = typeof r.title === "string" ? r.title.trim() : "";
    if (!title) continue;
    const yearRaw = r.year;
    const year =
      typeof yearRaw === "number" && Number.isFinite(yearRaw)
        ? Math.floor(yearRaw)
        : null;
    const citedRaw = r.citedBy;
    let citedBy: number | null = null;
    if (typeof citedRaw === "number" && Number.isFinite(citedRaw)) {
      citedBy = citedRaw;
    } else if (typeof citedRaw === "string" && citedRaw.trim()) {
      const n = Number(String(citedRaw).replace(/,/g, ""));
      citedBy = Number.isFinite(n) ? n : null;
    }
    out.push({
      title,
      authors: typeof r.authors === "string" ? r.authors.trim() : null,
      venue: typeof r.venue === "string" ? r.venue.trim() : null,
      year,
      citedBy,
      url: typeof r.url === "string" ? r.url.trim() : null,
    });
  }
  return out;
}

function normalizeYearMap(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== "object") return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const year = String(k).trim();
    if (!/^(19|20)\d{2}$/.test(year)) continue;
    const n = typeof v === "number" ? v : Number(v);
    if (Number.isFinite(n) && n >= 0) out[year] = Math.floor(n);
  }
  return out;
}

function stripHtmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function parseScholarBodyText(text: string): GoogleScholarDomMetrics | null {
  const body = String(text || "");
  const num = (raw: string | undefined | null): number | null => {
    if (!raw) return null;
    const n = Number(String(raw).replace(/,/g, "").trim());
    return Number.isFinite(n) && n >= 0 ? n : null;
  };

  const citationsAll = num(body.match(/\bCited\s*by\s*([0-9][0-9,]*)\b/i)?.[1]);
  const hIndexAll = num(body.match(/\bh-?\s*index\s*([0-9][0-9,]*)\b/i)?.[1]);
  const i10IndexAll = num(body.match(/\bi10-?\s*index\s*([0-9][0-9,]*)\b/i)?.[1]);

  // Optional "since YYYY" values (if present in text)
  const citationsRecent = num(
    body.match(/\bCited\s*by\s*[0-9][0-9,]*\s+([0-9][0-9,]*)\b/i)?.[1]
  );
  const hIndexRecent = num(
    body.match(/\bh-?\s*index\s*[0-9][0-9,]*\s+([0-9][0-9,]*)\b/i)?.[1]
  );
  const i10IndexRecent = num(
    body.match(/\bi10-?\s*index\s*[0-9][0-9,]*\s+([0-9][0-9,]*)\b/i)?.[1]
  );

  if (citationsAll == null && hIndexAll == null && i10IndexAll == null) {
    return null;
  }

  return {
    citationsAll,
    citationsRecent,
    hIndexAll,
    hIndexRecent,
    i10IndexAll,
    i10IndexRecent,
    publications: [],
    publicationsTruncated: false,
    citationsByYear: {},
    interests: [],
  };
}

async function tryGoogleScholarTextFirst(
  userId: string,
  runId: string
): Promise<GoogleScholarCaptureAttempt | null> {
  const url = buildGoogleScholarProfileUrl(userId);
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25_000);
    const res = await fetch(url, {
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "user-agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
        accept: "text/html,application/xhtml+xml",
      },
    });
    clearTimeout(timer);
    const denied = classifyHttpStatus(res.status);
    if (denied) {
      logCaptureEvent("gs_capture", "text_first_denied", {
        runId,
        user: userId,
        httpStatus: res.status,
        kind: denied.kind,
      });
      return { ok: false, failure: denied, runId };
    }
    if (!res.ok) return null;
    const html = await res.text();
    const text = stripHtmlToText(html);
    const metrics = parseScholarBodyText(text);
    if (!metrics) return null;
    logCaptureEvent("gs_capture", "text_first_ok", { runId, user: userId });
    return { ok: true, via: "text_first", runId, metrics };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logCaptureEvent("gs_capture", "text_first_error", {
      runId,
      user: userId,
      detail: msg.slice(0, 180),
    });
    return null;
  }
}

function pocRootDir(): string {
  return path.join(process.cwd(), "scripts", "poc-google-scholar-screenshot");
}

function pocOutputDir(): string {
  return path.join(pocRootDir(), "output");
}

async function sweepPngs(dir: string): Promise<void> {
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    await Promise.all(
      entries.map(async (ent) => {
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) {
          await sweepPngs(full);
          return;
        }
        if (!/\.(png|jpg|jpeg|webp)$/i.test(ent.name)) return;
        try {
          await unlink(full);
        } catch {
          // ignore
        }
      })
    );
  } catch {
    // ignore
  }
}

function parseMetricsPayload(raw: unknown): GoogleScholarDomMetrics | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as { ok?: boolean; metrics?: GoogleScholarDomMetrics };
  if (obj.ok !== true || !obj.metrics) return null;
  const m = obj.metrics;
  const publications = normalizePubs(m.publications);
  if (
    m.citationsAll == null &&
    m.hIndexAll == null &&
    m.i10IndexAll == null &&
    publications.length === 0
  ) {
    return null;
  }
  return {
    ...m,
    interests: Array.isArray(m.interests)
      ? m.interests.filter((x): x is string => typeof x === "string")
      : [],
    citationsByYear: normalizeYearMap(m.citationsByYear),
    publications,
    publicationsTruncated: Boolean(m.publicationsTruncated),
  };
}

export function mergeGoogleScholarDomMetrics(
  base: GoogleScholarPayload,
  metrics: GoogleScholarDomMetrics
): GoogleScholarPayload {
  const note =
    "مؤشرات ومنشورات Google Scholar من صفحة Citations (التقاط صفحة).";
  const notes = base.notes.includes(note) ? base.notes : [...base.notes, note];
  const publications = normalizePubs(metrics.publications);
  return {
    ...base,
    displayName: metrics.displayName?.trim() || base.displayName,
    affiliation: metrics.affiliation?.trim() || base.affiliation,
    interests:
      Array.isArray(metrics.interests) && metrics.interests.length
        ? metrics.interests
        : base.interests,
    citationsAll: asMetric(metrics.citationsAll ?? null),
    citationsRecent: asMetric(metrics.citationsRecent ?? null),
    hIndexAll: asMetric(metrics.hIndexAll ?? null),
    hIndexRecent: asMetric(metrics.hIndexRecent ?? null),
    i10IndexAll: asMetric(metrics.i10IndexAll ?? null),
    i10IndexRecent: asMetric(metrics.i10IndexRecent ?? null),
    citationsByYear: normalizeYearMap(metrics.citationsByYear),
    publications,
    publicationsRetrieved: publications.length,
    publicationsTruncated: Boolean(metrics.publicationsTruncated),
    metricsSource: "screenshot_dom",
    notes,
  };
}

export function emptyGoogleScholarPayload(
  externalId: string,
  reason: string
): GoogleScholarPayload {
  const m = (r: string): NullableMetric => ({
    value: null,
    available: false,
    reason: r,
  });
  return {
    source: "GOOGLE_SCHOLAR",
    externalId,
    profileUrl: buildGoogleScholarProfileUrl(externalId),
    displayName: null,
    affiliation: null,
    interests: [],
    citationsAll: m(reason),
    citationsRecent: m(reason),
    hIndexAll: m(reason),
    hIndexRecent: m(reason),
    i10IndexAll: m(reason),
    i10IndexRecent: m(reason),
    citationsByYear: {},
    publications: [],
    publicationsRetrieved: 0,
    publicationsTruncated: false,
    metricsSource: "unavailable",
    notes: [],
  };
}

async function withLock<T>(fn: () => Promise<T>): Promise<T | null> {
  await mkdir(pocOutputDir(), { recursive: true });
  const lockPath = path.join(pocOutputDir(), ".ocr.lock");
  const token = `${process.pid}-${Date.now()}`;
  try {
    await writeFile(lockPath, token, { flag: "wx" });
  } catch {
    try {
      const existing = await readFile(lockPath, "utf8");
      const ts = Number(String(existing).split("-").pop());
      if (Number.isFinite(ts) && Date.now() - ts > 180_000) {
        await writeFile(lockPath, token, "utf8");
      } else {
        return null;
      }
    } catch {
      return null;
    }
  }
  try {
    return await fn();
  } finally {
    try {
      const cur = await readFile(lockPath, "utf8");
      if (cur === token) await unlink(lockPath);
    } catch {
      // ignore
    }
  }
}

export async function runGoogleScholarScreenshotDomAttempt(
  scholarUserId: string
): Promise<GoogleScholarCaptureAttempt> {
  const id = scholarUserId.trim();
  const runId = createRunId();
  if (!id) {
    return {
      ok: false,
      runId,
      failure: {
        kind: "extraction_failed",
        stage: "args",
        detail: "missing_user",
        retryable: false,
      },
    };
  }

  logCaptureEvent("gs_capture", "start", {
    runId,
    user: id,
    headless: shouldUseHeadlessBrowser(),
  });

  const fromText = await tryGoogleScholarTextFirst(id, runId);
  if (fromText?.ok) return fromText;
  if (fromText && !fromText.ok && !isRetryableCaptureFailure(fromText.failure)) {
    return fromText;
  }

  const locked = await withLock(async (): Promise<GoogleScholarCaptureAttempt> => {
    try {
      await access(path.join(pocRootDir(), "pipeline.mjs"));
      await import("playwright");
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      return {
        ok: false,
        runId,
        failure: {
          kind: "missing_deps",
          stage: "deps",
          detail: detail.slice(0, 180),
          retryable: false,
        },
      };
    }

    const runDir = await createIsolatedRunDir(pocOutputDir(), runId);
    const headless = shouldUseHeadlessBrowser();
    try {
      const result = await new Promise<{
        code: number | null;
        stdout: string;
        stderr: string;
        timedOut: boolean;
      }>((resolve) => {
        const child = spawn(
          process.execPath,
          [
            "pipeline.mjs",
            "--user",
            id,
            "--cleanup",
            "--no-wait-human",
            ...(headless ? ["--headless"] : ["--headed"]),
          ],
          {
            cwd: pocRootDir(),
            env: {
              ...process.env,
              GS_POC_ALLOW_AUTOMATED: "1",
              GS_OCR_CLEANUP: "1",
              GS_WAIT_HUMAN: "0",
              GS_TEXT_ONLY: "1",
              GS_POC_OUT_DIR: runDir,
              GS_POC_RUN_ID: runId,
              GS_POC_HEADLESS: headless ? "1" : "0",
            },
            windowsHide: true,
            stdio: ["ignore", "pipe", "pipe"],
          }
        );
        let stdout = "";
        let stderr = "";
        let timedOut = false;
        const timer = setTimeout(() => {
          timedOut = true;
          child.kill();
        }, 180_000);
        child.stdout.on("data", (c: Buffer) => {
          stdout += c.toString("utf8");
        });
        child.stderr.on("data", (c: Buffer) => {
          stderr += c.toString("utf8");
        });
        child.on("close", (code) => {
          clearTimeout(timer);
          resolve({ code, stdout, stderr, timedOut });
        });
        child.on("error", (err) => {
          clearTimeout(timer);
          resolve({
            code: 1,
            stdout,
            stderr: `${stderr}\n${err instanceof Error ? err.message : String(err)}`,
            timedOut,
          });
        });
      });

      if (result.timedOut) {
        return {
          ok: false,
          runId,
          failure: {
            kind: "timeout",
            stage: "pipeline_timeout",
            detail: "capture exceeded 180s",
            retryable: true,
          },
        };
      }

      let parsed: unknown = null;
      const jsonLine = result.stdout
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .reverse()
        .find((l) => l.startsWith("{") && l.includes('"metrics"'));
      if (jsonLine) {
        try {
          parsed = JSON.parse(jsonLine);
        } catch {
          parsed = null;
        }
      }
      if (
        parsed &&
        typeof parsed === "object" &&
        typeof (parsed as { user?: unknown }).user === "string" &&
        String((parsed as { user?: string }).user).trim() !== id
      ) {
        parsed = null;
      }
      if (
        parsed &&
        typeof parsed === "object" &&
        typeof (parsed as { runId?: unknown }).runId === "string" &&
        String((parsed as { runId?: string }).runId).trim() !== runId
      ) {
        parsed = null;
      }
      if (!parsed) {
        try {
          const fileParsed = JSON.parse(
            await readFile(path.join(runDir, "pipeline-result.json"), "utf8")
          );
          if (
            fileParsed &&
            typeof fileParsed === "object" &&
            typeof (fileParsed as { user?: unknown }).user === "string" &&
            String((fileParsed as { user?: string }).user).trim() === id &&
            (typeof (fileParsed as { runId?: unknown }).runId !== "string" ||
              String((fileParsed as { runId?: string }).runId).trim() === runId)
          ) {
            parsed = fileParsed;
          }
        } catch {
          parsed = null;
        }
      }

      await sweepPngs(runDir);
      const metrics = parseMetricsPayload(parsed);
      if (metrics) {
        logCaptureEvent("gs_capture", "pipeline_ok", { runId, user: id });
        return { ok: true, via: "pipeline", runId, metrics };
      }

      const failure = classifyPipelineFailure(
        parsed || {
          stage: "fatal",
          error: result.stderr.slice(-200) || `exit_${result.code ?? "null"}`,
        }
      );
      logCaptureEvent("gs_capture", "pipeline_failed", {
        runId,
        user: id,
        kind: failure.kind,
        stage: failure.stage,
        httpStatus: failure.httpStatus ?? null,
        detail: failure.detail,
      });
      return { ok: false, runId, failure };
    } finally {
      await removeRunDir(runDir);
    }
  });

  if (!locked) {
    return {
      ok: false,
      runId,
      failure: {
        kind: "busy",
        stage: "lock",
        detail: "another capture is running",
        retryable: true,
      },
    };
  }
  return locked;
}

export async function runGoogleScholarScreenshotDom(
  scholarUserId: string
): Promise<GoogleScholarDomMetrics | null> {
  const attempt = await runGoogleScholarScreenshotDomAttempt(scholarUserId);
  return attempt.ok ? attempt.metrics : null;
}
