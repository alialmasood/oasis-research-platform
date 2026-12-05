import { spawn } from "node:child_process";
import { access, mkdir, readdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { buildResearchGateProfileUrl } from "@/lib/research/externalProfileMetrics";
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
import {
  parseResearchGateProfileText,
  parseResearchGatePublicationsFromHtml,
} from "./researchGateTextParse";
import type {
  NullableMetric,
  ResearchGateItem,
  ResearchGatePayload,
} from "./types";

export type ResearchGateDomMetrics = {
  researchInterestScore: number | null;
  citations: number | null;
  hIndex: number | null;
  reads?: number | null;
  researchItemsCount: number | null;
  displayName?: string | null;
  affiliation?: string | null;
  position?: string | null;
  verified?: boolean;
  items?: ResearchGateItem[];
  itemsTruncated?: boolean;
};

export type ResearchGateCaptureAttempt =
  | {
      ok: true;
      metrics: ResearchGateDomMetrics;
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

function normalizeItems(raw: unknown): ResearchGateItem[] {
  if (!Array.isArray(raw)) return [];
  const out: ResearchGateItem[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    const title = typeof r.title === "string" ? r.title.trim() : "";
    if (!title) continue;
    const authors = Array.isArray(r.authors)
      ? r.authors
          .filter((a): a is string => typeof a === "string")
          .map((a) => a.trim())
          .filter(Boolean)
      : [];
    const yearRaw = r.year;
    const year =
      typeof yearRaw === "number" && Number.isFinite(yearRaw)
        ? Math.floor(yearRaw)
        : null;
    const numOrNull = (v: unknown): number | null => {
      if (typeof v === "number" && Number.isFinite(v) && v >= 0) return v;
      if (typeof v === "string" && v.trim()) {
        const n = Number(v.replace(/,/g, ""));
        return Number.isFinite(n) && n >= 0 ? n : null;
      }
      return null;
    };
    out.push({
      title,
      publicationDate:
        typeof r.publicationDate === "string" ? r.publicationDate.trim() : null,
      year,
      reads: numOrNull(r.reads),
      citations: numOrNull(r.citations),
      url: typeof r.url === "string" ? r.url.trim() : null,
      type: typeof r.type === "string" ? r.type.trim() : null,
      authors,
      description:
        typeof r.description === "string" ? r.description.trim() : null,
    });
  }
  return out;
}

function absRgUrl(href: string): string {
  const h = String(href || "").trim();
  if (!h) return "";
  if (/^https?:\/\//i.test(h)) return h;
  if (h.startsWith("/")) return `https://www.researchgate.net${h}`;
  return `https://www.researchgate.net/${h}`;
}

/** Preserve anchors as `text <url>` so TXT publication parsing still works. */
function stripHtmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h\d|section)>/gi, "\n")
    .replace(
      /<a\s+[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi,
      (_m, href: string, inner: string) => {
        const text = String(inner || "")
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .trim();
        const url = absRgUrl(href);
        if (!url) return text;
        return text ? `${text} <${url}>` : `<${url}>`;
      }
    )
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function metricsFromParsedText(
  parsed: NonNullable<ReturnType<typeof parseResearchGateProfileText>>
): ResearchGateDomMetrics {
  return {
    displayName: parsed.displayName,
    affiliation: parsed.affiliation,
    position: parsed.position,
    verified: parsed.verified,
    researchInterestScore: parsed.researchInterestScore,
    citations: parsed.citations,
    hIndex: parsed.hIndex,
    reads: parsed.reads,
    researchItemsCount: parsed.researchItemsCount,
    items: parsed.items,
    itemsTruncated: parsed.itemsTruncated,
  };
}

function mergeDomAndText(
  dom: ResearchGateDomMetrics | null,
  text: ResearchGateDomMetrics | null
): ResearchGateDomMetrics | null {
  if (!dom && !text) return null;
  if (!dom) return text;
  if (!text) return dom;
  const items =
    (dom.items?.length || 0) >= (text.items?.length || 0)
      ? dom.items
      : text.items;
  return {
    displayName: dom.displayName || text.displayName,
    affiliation: dom.affiliation || text.affiliation,
    position: dom.position || text.position,
    verified: Boolean(dom.verified || text.verified),
    researchInterestScore:
      dom.researchInterestScore ?? text.researchInterestScore,
    citations: dom.citations ?? text.citations,
    hIndex: dom.hIndex ?? text.hIndex,
    reads: dom.reads ?? text.reads,
    researchItemsCount: dom.researchItemsCount ?? text.researchItemsCount,
    items: items || [],
    itemsTruncated: Boolean(dom.itemsTruncated || text.itemsTruncated),
  };
}

async function tryResearchGateTextFirst(
  profileSlug: string,
  runId: string
): Promise<ResearchGateCaptureAttempt | null> {
  const profileUrl = buildResearchGateProfileUrl(profileSlug);
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25_000);
    const res = await fetch(profileUrl, {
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
      logCaptureEvent("rg_capture", "text_first_denied", {
        runId,
        profile: profileSlug,
        httpStatus: res.status,
        kind: denied.kind,
      });
      return { ok: false, failure: denied, runId };
    }
    if (!res.ok) return null;
    const html = await res.text();
    const text = stripHtmlToText(html);
    const parsed = parseResearchGateProfileText(text);
    const htmlPubs = parseResearchGatePublicationsFromHtml(html);
    if (!parsed && htmlPubs.length === 0) return null;
    const metrics = parsed
      ? metricsFromParsedText(parsed)
      : {
          displayName: null,
          affiliation: null,
          position: null,
          verified: false,
          researchInterestScore: null,
          citations: null,
          hIndex: null,
          reads: null,
          researchItemsCount: null,
          items: [],
          itemsTruncated: false,
        };
    if (htmlPubs.length > (metrics.items?.length || 0)) {
      metrics.items = htmlPubs;
      metrics.itemsTruncated = htmlPubs.length >= 200;
      if (metrics.researchItemsCount == null) {
        metrics.researchItemsCount = htmlPubs.length;
      }
    }
    if (
      metrics.researchInterestScore == null &&
      metrics.citations == null &&
      metrics.hIndex == null &&
      metrics.reads == null &&
      metrics.researchItemsCount == null &&
      (metrics.items?.length || 0) === 0
    ) {
      return null;
    }
    logCaptureEvent("rg_capture", "text_first_ok", {
      runId,
      profile: profileSlug,
      items: metrics.items?.length ?? 0,
      citations: metrics.citations,
    });
    return { ok: true, via: "text_first", runId, metrics };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logCaptureEvent("rg_capture", "text_first_error", {
      runId,
      profile: profileSlug,
      detail: msg.slice(0, 180),
    });
    return null;
  }
}

function pocRootDir(): string {
  return path.join(process.cwd(), "scripts", "poc-researchgate-screenshot");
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

function parseMetricsPayload(raw: unknown): ResearchGateDomMetrics | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as {
    ok?: boolean;
    metrics?: ResearchGateDomMetrics;
    bodyText?: unknown;
  };
  if (obj.ok !== true || !obj.metrics) return null;
  const m = obj.metrics;
  const items = normalizeItems(m.items);
  let fromDom: ResearchGateDomMetrics | null = {
    ...m,
    reads: m.reads ?? null,
    affiliation: typeof m.affiliation === "string" ? m.affiliation : null,
    position: typeof m.position === "string" ? m.position : null,
    verified: Boolean(m.verified),
    items,
    itemsTruncated: Boolean(m.itemsTruncated),
  };
  if (
    fromDom.researchInterestScore == null &&
    fromDom.citations == null &&
    fromDom.hIndex == null &&
    fromDom.reads == null &&
    fromDom.researchItemsCount == null &&
    items.length === 0
  ) {
    fromDom = null;
  }

  let fromText: ResearchGateDomMetrics | null = null;
  if (typeof obj.bodyText === "string" && obj.bodyText.trim()) {
    const parsed = parseResearchGateProfileText(obj.bodyText);
    if (parsed) fromText = metricsFromParsedText(parsed);
  }

  return mergeDomAndText(fromDom, fromText);
}

export function mergeResearchGateDomMetrics(
  base: ResearchGatePayload,
  metrics: ResearchGateDomMetrics
): ResearchGatePayload {
  const note =
    "مؤشرات وبحوث ResearchGate من نص/DOM الملف الشخصي (مسار TXT — بدون اعتماد على الصورة).";
  const notes = base.notes.includes(note) ? base.notes : [...base.notes, note];
  const items = normalizeItems(metrics.items);
  const countFromItems = items.length;
  const reported =
    metrics.researchItemsCount != null &&
    Number.isFinite(metrics.researchItemsCount)
      ? metrics.researchItemsCount
      : countFromItems > 0
        ? countFromItems
        : null;

  return {
    ...base,
    displayName: metrics.displayName?.trim() || base.displayName,
    affiliation: metrics.affiliation?.trim() || base.affiliation || null,
    position: metrics.position?.trim() || base.position || null,
    verified: Boolean(metrics.verified || base.verified),
    researchInterestScore: asMetric(metrics.researchInterestScore ?? null),
    citations: asMetric(metrics.citations ?? null),
    hIndex: asMetric(metrics.hIndex ?? null),
    reads: asMetric(metrics.reads ?? null),
    researchItemsCount: asMetric(reported),
    items,
    itemsRetrieved: items.length,
    itemsTruncated: Boolean(
      metrics.itemsTruncated ||
        (reported != null && items.length > 0 && items.length < reported)
    ),
    metricsSource: "screenshot_dom",
    notes,
  };
}

export function emptyResearchGatePayload(
  externalId: string,
  reason: string
): ResearchGatePayload {
  const m = (r: string): NullableMetric => ({
    value: null,
    available: false,
    reason: r,
  });
  return {
    source: "RESEARCHGATE",
    externalId,
    profileUrl: buildResearchGateProfileUrl(externalId),
    displayName: null,
    affiliation: null,
    position: null,
    verified: false,
    researchInterestScore: m(reason),
    citations: m(reason),
    hIndex: m(reason),
    reads: m(reason),
    researchItemsCount: m(reason),
    items: [],
    itemsRetrieved: 0,
    itemsTruncated: false,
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

export async function runResearchGateScreenshotDomAttempt(
  profileSlug: string
): Promise<ResearchGateCaptureAttempt> {
  const id = profileSlug.trim();
  const runId = createRunId();
  if (!id) {
    return {
      ok: false,
      runId,
      failure: {
        kind: "extraction_failed",
        stage: "args",
        detail: "missing_profile",
        retryable: false,
      },
    };
  }

  logCaptureEvent("rg_capture", "start", {
    runId,
    profile: id,
    headless: shouldUseHeadlessBrowser(),
  });

  const fromText = await tryResearchGateTextFirst(id, runId);
  // Metrics-only text_first must NOT skip Playwright — HTML often lacks full items.
  if (fromText?.ok && (fromText.metrics.items?.length || 0) > 0) {
    return fromText;
  }
  // fetch()-level 403/429 must NOT abort Playwright: a headed persistent
  // browser profile may still open the page after a prior human unlock.
  if (
    fromText &&
    !fromText.ok &&
    fromText.failure.kind !== "access_denied" &&
    !isRetryableCaptureFailure(fromText.failure)
  ) {
    return fromText;
  }
  const textFallback = fromText?.ok ? fromText : null;

  const locked = await withLock(async (): Promise<ResearchGateCaptureAttempt> => {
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
    const launch = resolveCaptureProcess({
      scriptArgs: [
        "pipeline.mjs",
        "--profile",
        id,
        "--cleanup",
        "--no-wait-human",
      ],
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
            RG_POC_ALLOW_AUTOMATED: "1",
            RG_OCR_CLEANUP: "1",
            RG_WAIT_HUMAN: "0",
            RG_TEXT_ONLY: "1",
            RG_POC_OUT_DIR: runDir,
            RG_POC_RUN_ID: runId,
            RG_POC_HEADLESS: launch.headless ? "1" : "0",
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
        if (textFallback?.ok) return textFallback;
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
      const acceptResult = (raw: unknown): unknown | null => {
        if (!raw || typeof raw !== "object") return null;
        const obj = raw as { profile?: unknown; runId?: unknown };
        if (
          typeof obj.profile === "string" &&
          String(obj.profile).trim() !== id
        ) {
          return null;
        }
        if (
          typeof obj.runId === "string" &&
          String(obj.runId).trim() !== runId
        ) {
          return null;
        }
        return raw;
      };

      try {
        const fileParsed = JSON.parse(
          await readFile(path.join(runDir, "pipeline-result.json"), "utf8")
        );
        parsed = acceptResult(fileParsed);
      } catch {
        parsed = null;
      }
      if (!parsed) {
        const jsonLine = result.stdout
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean)
          .reverse()
          .find((l) => l.startsWith("{") && l.includes('"metrics"'));
        if (jsonLine) {
          try {
            parsed = acceptResult(JSON.parse(jsonLine));
          } catch {
            parsed = null;
          }
        }
      }

      await sweepPngs(runDir);
      const metrics = parseMetricsPayload(parsed);
      if (metrics) {
        const merged = mergeDomAndText(metrics, textFallback?.metrics ?? null);
        logCaptureEvent("rg_capture", "pipeline_ok", {
          runId,
          profile: id,
          items: merged?.items?.length ?? 0,
        });
        return {
          ok: true,
          via: "pipeline",
          runId,
          metrics: merged || metrics,
        };
      }

      const failure = classifyPipelineFailure(
        parsed || {
          stage: "fatal",
          error: result.stderr.slice(-200) || `exit_${result.code ?? "null"}`,
        }
      );
      logCaptureEvent("rg_capture", "pipeline_failed", {
        runId,
        profile: id,
        kind: failure.kind,
        stage: failure.stage,
        httpStatus: failure.httpStatus ?? null,
        detail: failure.detail,
      });
      if (textFallback?.ok) {
        logCaptureEvent("rg_capture", "text_fallback_after_pipeline", {
          runId,
          profile: id,
          items: textFallback.metrics.items?.length ?? 0,
        });
        return textFallback;
      }
      return { ok: false, runId, failure };
    } finally {
      await removeRunDir(runDir);
    }
  });

  if (!locked) {
    if (textFallback?.ok) return textFallback;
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
 * Open ResearchGate profile and extract header metrics + research items via DOM.
 * Temporary screenshot deleted after extraction.
 */
export async function runResearchGateScreenshotDom(
  profileSlug: string
): Promise<ResearchGateDomMetrics | null> {
  const attempt = await runResearchGateScreenshotDomAttempt(profileSlug);
  return attempt.ok ? attempt.metrics : null;
}
