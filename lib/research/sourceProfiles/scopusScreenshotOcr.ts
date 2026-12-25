import { spawn } from "node:child_process";
import { access } from "node:fs/promises";
import { mkdir, readdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  classifyHttpStatus,
  classifyPipelineFailure,
  createIsolatedRunDir,
  createRunId,
  isRetryableCaptureFailure,
  logCaptureEvent,
  removeRunDir,
  resolveCaptureProcess,
  shouldUseHeadlessBrowser,
  type CaptureFailure,
} from "./captureRuntime";
import { isScopusOcrImageFallbackEnabled } from "./flags";
import type { ScopusPayload } from "./types";

export type ScopusOcrMetrics = {
  citations: number;
  documents: number;
  hIndex: number;
  /** From Preview label "Citations by N documents" when available. */
  citingDocuments?: number | null;
  screenshotPath?: string | null;
  elapsedMs?: number | null;
  /** How the capture pipeline obtained the digits. */
  extraction?: "body_text" | "dom" | "ocr" | "mixed" | null;
};

export type ScopusCaptureAttempt =
  | {
      ok: true;
      metrics: ScopusOcrMetrics;
      via: "text_first" | "pipeline";
      runId: string;
    }
  | {
      ok: false;
      failure: CaptureFailure;
      runId: string;
    };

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

/**
 * Parse Scopus Preview author page text (as in browser "Save as TXT").
 * Layout-independent — works for desktop and mobile page renderings.
 */
export function parseScopusPreviewBodyText(bodyText: string): {
  citations: number | null;
  documents: number | null;
  hIndex: number | null;
  citingDocuments: number | null;
} {
  const text = String(bodyText || "")
    .replace(/\u00a0/g, " ")
    .replace(/\r\n/g, "\n")
    // فواصل الآلاف: "1,234 Citations" كانت تُقرأ 234
    .replace(/\b\d{1,3}(?:,\d{3})+\b/g, (n) => n.replace(/,/g, ""));

  let citations: number | null = null;
  let documents: number | null = null;
  let hIndex: number | null = null;
  let citingDocuments: number | null = null;

  const citBy = text.match(
    /(\d{1,7})\s*(?:\n+\s*|\s+)Citations\s+by\s+\*?(\d{1,7})\*?\s+documents/i
  );
  if (citBy) {
    citations = Number(citBy[1]);
    citingDocuments = Number(citBy[2]);
  }
  if (citations == null) {
    const cit = text.match(/(\d{1,7})\s*(?:\n+\s*|\s+)Citations\b(?!\s+by)/i);
    if (cit) citations = Number(cit[1]);
  }

  // استبعد "Citations by N documents" — ذلك عدد الوثائق المستشهِدة لا وثائق الباحث.
  const docsBlock = text
    .replace(/Citations\s+by\s+\*?\d{1,7}\*?\s+documents/gi, "Citations")
    .match(/(\d{1,7})\s*(?:\n+\s*|\s+)Documents\b/i);
  if (docsBlock) documents = Number(docsBlock[1]);
  if (documents == null) {
    const tab = text.match(/\bDocuments\s*\((\d{1,7})\)/i);
    if (tab) documents = Number(tab[1]);
  }

  const h = text.match(/(\d{1,7})\s*(?:\n+\s*|\s+)\/?\s*h\s*\/?\s*-?\s*index/i);
  if (h) hIndex = Number(h[1]);

  if (citingDocuments == null) {
    const cb = text.match(/\bCited\s+by\s*\((\d{1,7})\)/i);
    if (cb) citingDocuments = Number(cb[1]);
  }

  const clean = (n: number | null) =>
    n != null && Number.isFinite(n) && n >= 0 && Number.isInteger(n) ? n : null;

  return {
    citations: clean(citations),
    documents: clean(documents),
    hIndex: clean(hIndex),
    citingDocuments: clean(citingDocuments),
  };
}

async function tryScopusPreviewTextFirst(
  authorId: string,
  runId: string
): Promise<ScopusCaptureAttempt | null> {
  const id = authorId.trim();
  if (!/^\d{1,15}$/.test(id)) return null;
  const url = `https://www.scopus.com/authid/detail.uri?authorId=${encodeURIComponent(
    id
  )}`;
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
      logCaptureEvent("scopus_capture", "text_first_denied", {
        runId,
        authorId: id,
        httpStatus: res.status,
        kind: denied.kind,
      });
      return { ok: false, failure: denied, runId };
    }

    if (!res.ok) {
      logCaptureEvent("scopus_capture", "text_first_http_error", {
        runId,
        authorId: id,
        httpStatus: res.status,
      });
      return null; // allow pipeline fallback
    }

    const html = await res.text();
    const text = stripHtmlToText(html);
    const parsed = parseScopusPreviewBodyText(text);
    if (
      parsed.citations == null ||
      parsed.documents == null ||
      parsed.hIndex == null
    ) {
      logCaptureEvent("scopus_capture", "text_first_incomplete", {
        runId,
        authorId: id,
        httpStatus: res.status,
      });
      return null;
    }

    logCaptureEvent("scopus_capture", "text_first_ok", {
      runId,
      authorId: id,
      extraction: "body_text",
    });
    return {
      ok: true,
      via: "text_first",
      runId,
      metrics: {
        citations: parsed.citations,
        documents: parsed.documents,
        hIndex: parsed.hIndex,
        citingDocuments: parsed.citingDocuments,
        screenshotPath: null,
        elapsedMs: null,
        extraction: "body_text",
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const kind = /abort|timeout/i.test(msg) ? "timeout" : "network";
    logCaptureEvent("scopus_capture", "text_first_error", {
      runId,
      authorId: id,
      kind,
      detail: msg.slice(0, 180),
    });
    return null;
  }
}

function asFiniteInt(value: unknown): number | null {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) return null;
  return n;
}

function pocRootDir(): string {
  return path.join(process.cwd(), "scripts", "poc-scopus-screenshot-ocr");
}

function pocOutputDir(): string {
  return path.join(pocRootDir(), "output");
}

/** Only delete files inside the PoC output directory. */
function isSafePocOutputPath(filePath: string): boolean {
  const resolved = path.resolve(filePath);
  const root = path.resolve(pocOutputDir());
  return resolved === root || resolved.startsWith(root + path.sep);
}

async function sweepPocPngs(dir: string): Promise<void> {
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    await Promise.all(
      entries.map(async (ent) => {
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) {
          await sweepPocPngs(full);
          return;
        }
        if (!/\.(png|jpg|jpeg|webp)$/i.test(ent.name)) return;
        if (!isSafePocOutputPath(full)) return;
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

export async function cleanupScopusOcrArtifacts(
  paths: Array<string | null | undefined>
): Promise<void> {
  const unique = Array.from(
    new Set(
      paths
        .filter((p): p is string => typeof p === "string" && p.trim().length > 0)
        .map((p) => path.resolve(p))
    )
  );
  await Promise.all(
    unique.map(async (filePath) => {
      if (!isSafePocOutputPath(filePath)) return;
      if (!/\.(png|jpg|jpeg|webp)$/i.test(filePath)) return;
      try {
        await unlink(filePath);
      } catch {
        // ignore missing / locked files
      }
    })
  );
  await sweepPocPngs(pocOutputDir());
}

function collectArtifactPaths(
  parsed: Record<string, unknown>,
  runDir: string
): string[] {
  const paths: string[] = [];
  const screenshot = parsed.screenshot;
  if (screenshot && typeof screenshot === "object") {
    const p = (screenshot as { path?: unknown }).path;
    if (typeof p === "string") paths.push(p);
  }
  if (typeof parsed.blockedScreenshot === "string") {
    paths.push(parsed.blockedScreenshot);
  }
  const liveOcr = parsed.liveOcr;
  if (liveOcr && typeof liveOcr === "object") {
    const strip = (liveOcr as { stripPath?: unknown }).stripPath;
    if (typeof strip === "string") paths.push(strip);
    const details = (liveOcr as { details?: unknown }).details;
    if (details && typeof details === "object") {
      for (const key of Object.keys(details as object)) {
        const row = (details as Record<string, { cropPath?: unknown }>)[key];
        if (typeof row?.cropPath === "string") paths.push(row.cropPath);
        paths.push(path.join(runDir, `roi-${key}-prep.png`));
      }
    }
  }
  for (const name of [
    "roi-citations.png",
    "roi-documents.png",
    "roi-hIndex.png",
    "roi-citations-prep.png",
    "roi-documents-prep.png",
    "roi-hIndex-prep.png",
  ]) {
    paths.push(path.join(runDir, name));
  }
  return paths;
}

export function parseScopusOcrMetrics(raw: unknown): ScopusOcrMetrics | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const metrics =
    obj.metrics && typeof obj.metrics === "object"
      ? (obj.metrics as Record<string, unknown>)
      : obj;
  const citations = asFiniteInt(metrics.citations);
  const documents = asFiniteInt(metrics.documents);
  const hIndex = asFiniteInt(metrics.hIndex);
  if (citations == null || documents == null || hIndex == null) return null;
  const citingDocuments = asFiniteInt(
    metrics.citingDocuments ?? metrics.citingDocumentsCount
  );
  const screenshot =
    obj.screenshot && typeof obj.screenshot === "object"
      ? ((obj.screenshot as { path?: unknown }).path as string | undefined)
      : undefined;
  const extractionRaw =
    typeof metrics.extraction === "string"
      ? metrics.extraction
      : typeof obj.extraction === "string"
        ? obj.extraction
        : null;
  const extraction =
    extractionRaw === "body_text" ||
    extractionRaw === "dom" ||
    extractionRaw === "ocr" ||
    extractionRaw === "mixed"
      ? extractionRaw
      : null;

  return {
    citations,
    documents,
    hIndex,
    citingDocuments,
    screenshotPath: screenshot ?? null,
    elapsedMs: asFiniteInt(obj.elapsedMs),
    extraction,
  };
}

export function mergeScreenshotOcrMetrics(
  payload: ScopusPayload,
  metrics: ScopusOcrMetrics
): ScopusPayload {
  const extraction = metrics.extraction ?? "ocr";
  const fromTextOrDom = extraction === "body_text" || extraction === "dom";
  const note = fromTextOrDom
    ? "مؤشرات Citations / Documents / h-index من نص صفحة Scopus Preview (مسار TXT/DOM — بدون التقاط صورة)."
    : "مؤشرات Citations / Documents / h-index من لقطة صفحة + OCR (احتياطي صور مفعّل صراحة فقط).";
  const notes = payload.notes.includes(note)
    ? payload.notes
    : [...payload.notes, note];

  const citing =
    metrics.citingDocuments != null
      ? {
          value: metrics.citingDocuments,
          available: true as const,
          reason: null,
        }
      : payload.citingDocumentsCount.available
        ? payload.citingDocumentsCount
        : {
            value: null,
            available: false as const,
            reason: "not_in_capture",
          };

  return {
    ...payload,
    citationsCount: {
      value: metrics.citations,
      available: true,
      reason: null,
    },
    citingDocumentsCount: citing,
    documentsCount: {
      value: metrics.documents,
      available: true,
      reason: null,
    },
    hIndex: {
      value: metrics.hIndex,
      available: true,
      reason: null,
    },
    metricsSource: fromTextOrDom ? "screenshot_dom" : "screenshot_ocr",
    notes,
  };
}

function metricsFromParsed(parsed: Record<string, unknown>): ScopusOcrMetrics | null {
  if (parsed.ok !== true) return null;
  const metrics = parseScopusOcrMetrics(parsed);
  if (!metrics) return null;
  const extractionRaw =
    typeof parsed.extraction === "string"
      ? parsed.extraction
      : typeof (parsed.metrics as { extraction?: unknown } | undefined)
            ?.extraction === "string"
        ? (parsed.metrics as { extraction: string }).extraction
        : null;
  const extraction =
    extractionRaw === "body_text" ||
    extractionRaw === "dom" ||
    extractionRaw === "ocr" ||
    extractionRaw === "mixed"
      ? extractionRaw
      : null;
  return {
    citations: metrics.citations,
    documents: metrics.documents,
    hIndex: metrics.hIndex,
    citingDocuments: metrics.citingDocuments ?? null,
    screenshotPath: null,
    elapsedMs: metrics.elapsedMs,
    extraction,
  };
}

async function readPipelineResultFile(
  runDir: string,
  authorId: string,
  runId: string
): Promise<Record<string, unknown> | null> {
  try {
    const raw = await readFile(path.join(runDir, "pipeline-result.json"), "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return null;
    const obj = parsed as Record<string, unknown>;
    if (typeof obj.authorId === "string" && obj.authorId.trim() !== authorId) {
      return null;
    }
    if (typeof obj.runId === "string" && obj.runId.trim() !== runId) {
      return null;
    }
    return obj;
  } catch {
    return null;
  }
}

async function withOcrLock<T>(fn: () => Promise<T>): Promise<T | null> {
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

async function ensurePipelineReady(
  runId: string,
  allowImageOcr: boolean
): Promise<CaptureFailure | null> {
  const pipelinePath = path.join(pocRootDir(), "pipeline.mjs");
  try {
    await access(pipelinePath);
  } catch {
    return {
      kind: "missing_deps",
      stage: "deps",
      detail: "pipeline.mjs missing",
      retryable: false,
    };
  }
  // lib-ocr.mjs is only required for the optional screenshot OCR path.
  if (allowImageOcr) {
    const helperPath = path.join(pocRootDir(), "lib-ocr.mjs");
    try {
      await access(helperPath);
    } catch {
      return {
        kind: "missing_deps",
        stage: "deps",
        detail: "lib-ocr.mjs missing",
        retryable: false,
      };
    }
  }
  try {
    await import("playwright");
  } catch {
    logCaptureEvent("scopus_capture", "missing_playwright", { runId });
    return {
      kind: "missing_deps",
      stage: "deps",
      detail: "playwright not installed",
      retryable: false,
    };
  }
  return null;
}

/**
 * Detailed capture attempt (preferred by sync).
 */
export async function runScopusScreenshotOcrAttempt(
  authorId: string
): Promise<ScopusCaptureAttempt> {
  const id = authorId.trim();
  const runId = createRunId();
  if (!/^\d{1,15}$/.test(id)) {
    return {
      ok: false,
      runId,
      failure: {
        kind: "extraction_failed",
        stage: "args",
        detail: "invalid_author_id",
        retryable: false,
      },
    };
  }

  const allowImageOcr = isScopusOcrImageFallbackEnabled();
  logCaptureEvent("scopus_capture", "start", {
    runId,
    authorId: id,
    headless: shouldUseHeadlessBrowser(),
    mode: allowImageOcr ? "ocr_images" : "text_only",
  });

  const fromText = await tryScopusPreviewTextFirst(id, runId);
  if (fromText?.ok) return fromText;
  if (fromText && !fromText.ok && !isRetryableCaptureFailure(fromText.failure)) {
    return fromText;
  }

  const locked = await withOcrLock(async (): Promise<ScopusCaptureAttempt> => {
    const depsFail = await ensurePipelineReady(runId, allowImageOcr);
    if (depsFail) {
      return { ok: false, runId, failure: depsFail };
    }

    const runDir = await createIsolatedRunDir(pocOutputDir(), runId);
    const launch = resolveCaptureProcess({
      scriptArgs: [
        "pipeline.mjs",
        "--authorId",
        id,
        "--cleanup",
        ...(allowImageOcr ? ["--allow-ocr-images"] : ["--text-only"]),
      ],
    });

    logCaptureEvent("scopus_capture", "pipeline_spawn", {
      runId,
      authorId: id,
      headless: launch.headless,
      viaXvfb: launch.viaXvfb,
      mode: allowImageOcr ? "ocr_images" : "text_only",
      runDir: path.basename(runDir),
    });

    try {
      const result = await new Promise<{
        code: number | null;
        stdout: string;
        stderr: string;
        timedOut: boolean;
      }>((resolve) => {
        const child = spawn(launch.command, launch.args, {
          cwd: pocRootDir(),
          env: {
            ...process.env,
            SCOPUS_POC_ALLOW_AUTOMATED: "1",
            SCOPUS_OCR_CLEANUP: "1",
            SCOPUS_POC_OUT_DIR: runDir,
            SCOPUS_POC_RUN_ID: runId,
            SCOPUS_POC_HEADLESS: launch.headless ? "1" : "0",
            SCOPUS_OCR_IMAGE_FALLBACK: allowImageOcr ? "1" : "0",
          },
          windowsHide: true,
          stdio: ["ignore", "pipe", "pipe"],
        });

        let stdout = "";
        let stderr = "";
        let timedOut = false;
        const timer = setTimeout(() => {
          timedOut = true;
          child.kill();
        }, 150_000);

        child.stdout.on("data", (chunk: Buffer) => {
          stdout += chunk.toString("utf8");
        });
        child.stderr.on("data", (chunk: Buffer) => {
          stderr += chunk.toString("utf8");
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
        logCaptureEvent("scopus_capture", "pipeline_timeout", {
          runId,
          authorId: id,
        });
        return {
          ok: false,
          runId,
          failure: {
            kind: "timeout",
            stage: "pipeline_timeout",
            detail: "capture exceeded 150s",
            retryable: true,
          },
        };
      }

      let parsed: Record<string, unknown> | null = null;
      const jsonLine = result.stdout
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .reverse()
        .find((l) => l.startsWith("{") && l.includes('"metrics"'));

      if (jsonLine) {
        try {
          parsed = JSON.parse(jsonLine) as Record<string, unknown>;
        } catch {
          parsed = null;
        }
      }

      if (
        parsed &&
        typeof parsed.authorId === "string" &&
        parsed.authorId.trim() !== id
      ) {
        parsed = null;
      }
      if (
        parsed &&
        typeof parsed.runId === "string" &&
        parsed.runId.trim() !== runId
      ) {
        parsed = null;
      }

      if (!parsed || parsed.ok !== true) {
        const fromFile = await readPipelineResultFile(runDir, id, runId);
        if (fromFile) parsed = fromFile;
      }

      if (!parsed) {
        const stderrHint = result.stderr
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean)
          .slice(-3)
          .join(" | ")
          .slice(0, 220);
        const failure = classifyPipelineFailure({
          stage: "fatal",
          error: stderrHint || `exit_${result.code ?? "null"}`,
        });
        logCaptureEvent("scopus_capture", "pipeline_empty", {
          runId,
          authorId: id,
          exitCode: result.code,
          kind: failure.kind,
          detail: failure.detail,
        });
        return { ok: false, runId, failure };
      }

      await cleanupScopusOcrArtifacts(collectArtifactPaths(parsed, runDir));

      if (parsed.ok === true) {
        const metrics = metricsFromParsed(parsed);
        if (metrics) {
          logCaptureEvent("scopus_capture", "pipeline_ok", {
            runId,
            authorId: id,
            extraction: metrics.extraction,
            elapsedMs: metrics.elapsedMs,
          });
          return { ok: true, via: "pipeline", runId, metrics };
        }
      }

      const failure = classifyPipelineFailure(parsed);
      logCaptureEvent("scopus_capture", "pipeline_failed", {
        runId,
        authorId: id,
        stage: failure.stage,
        kind: failure.kind,
        httpStatus: failure.httpStatus ?? null,
        detail: failure.detail,
        retryable: failure.retryable,
      });
      return { ok: false, runId, failure };
    } finally {
      await removeRunDir(runDir);
    }
  });

  if (!locked) {
    logCaptureEvent("scopus_capture", "busy", { runId, authorId: id });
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

/**
 * Runs the isolated PoC pipeline (Playwright + DOM/OCR).
 * Returns null on block/failure — never invents numbers.
 */
export async function runScopusScreenshotOcr(
  authorId: string
): Promise<ScopusOcrMetrics | null> {
  const attempt = await runScopusScreenshotOcrAttempt(authorId);
  return attempt.ok ? attempt.metrics : null;
}
