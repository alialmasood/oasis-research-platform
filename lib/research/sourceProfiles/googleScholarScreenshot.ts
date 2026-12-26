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
  resolveCaptureProcess,
  shouldUseHeadlessBrowser,
  type CaptureFailure,
} from "./captureRuntime";
import { shouldWaitForScholarVerification } from "./flags";
import { parseScholarAccessibilityDump } from "./googleScholarAccessibilityParse";
import {
  isScholarChallengePage,
  killScholarProcessTree,
  readScholarProfileWithSystemChrome,
} from "./googleScholarChrome";
import { isScholarVerifyRunning } from "./googleScholarVerify";
import { parseGoogleScholarProfileText } from "./googleScholarTextParse";
import {
  hasScholarMetrics,
  isRealScholarPublication,
  isScholarProfileHtml,
} from "./googleScholarValidity";
import type {
  GoogleScholarPayload,
  GoogleScholarPublication,
  NullableMetric,
} from "./types";

export type GoogleScholarDomMetrics = {
  displayName?: string | null;
  affiliation?: string | null;
  verifiedEmail?: string | null;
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
      via: "text_first" | "trusted_chrome" | "pipeline";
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

function absScholarUrl(href: string): string {
  const h = String(href || "").trim();
  if (!h) return "";
  if (/^https?:\/\//i.test(h)) return h;
  if (h.startsWith("/")) return `https://scholar.google.com${h}`;
  return `https://scholar.google.com/${h}`;
}

/** صفحة الملف الافتراضية تعرض 20 بحثاً فقط؛ 100 هو أقصى ما تعرضه الصفحة الواحدة. */
const SCHOLAR_PAGE_SIZE = 100;

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&#x([\da-f]{1,6});/gi, (m, hex: string) => codePoint(m, parseInt(hex, 16)))
    .replace(/&#(\d{1,7});/g, (m, dec: string) => codePoint(m, Number(dec)))
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&amp;/gi, "&");
}

function codePoint(original: string, code: number): string {
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : original;
}

function htmlCellText(value: string | undefined): string {
  return decodeHtmlEntities(String(value || "").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

/** Preserve anchors as `text <url>` so TXT publication parsing still works. */
function stripHtmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h\d)>/gi, "\n")
    .replace(
      /<a\s+[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi,
      (_m, href: string, inner: string) => {
        const text = String(inner || "")
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .trim();
        const url = absScholarUrl(href);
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

/** Direct HTML row scrape — reliable when CSS classes are present. */
export function parsePublicationsFromHtml(html: string): GoogleScholarPublication[] {
  const out: GoogleScholarPublication[] = [];
  const rowRe = /class=["']gsc_a_tr["'][^>]*>([\s\S]*?)<\/tr>/gi;
  let rowMatch: RegExpExecArray | null;
  while ((rowMatch = rowRe.exec(html)) && out.length < 200) {
    const row = rowMatch[1] || "";
    const titleM = row.match(
      /class=["']gsc_a_at["'][^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i
    ) || row.match(
      /href=["']([^"']*view_op=view_citation[^"']*)["'][^>]*class=["']gsc_a_at["'][^>]*>([\s\S]*?)<\/a>/i
    );
    if (!titleM) continue;
    const title = htmlCellText(titleM[2]);
    if (!title) continue;
    const url = absScholarUrl(decodeHtmlEntities(titleM[1] || ""));
    const gray = [...row.matchAll(/class=["']gs_gray["'][^>]*>([\s\S]*?)<\/div>/gi)].map(
      (m) => htmlCellText(m[1])
    );
    const citedM =
      row.match(/class=["']gsc_a_ac["'][^>]*>([\s\S]*?)<\/a>/i) ||
      row.match(/class=["']gsc_a_c["'][^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i);
    const citedRaw = citedM
      ? String(citedM[1] || "")
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .trim()
      : "";
    const citedN = Number(citedRaw.replace(/,/g, ""));
    const citedBy =
      citedRaw && Number.isFinite(citedN) ? Math.floor(citedN) : null;
    const yearM =
      row.match(/class=["']gsc_a_h[^"']*["'][^>]*>([\s\S]*?)<\/span>/i) ||
      row.match(/class=["']gsc_a_y["'][^>]*>([\s\S]*?)<\/td>/i);
    const yearRaw = yearM
      ? String(yearM[1] || "")
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .trim()
      : "";
    const yearN = Number(yearRaw);
    const year =
      yearRaw && Number.isFinite(yearN) && yearN >= 1900 && yearN <= 2100
        ? Math.floor(yearN)
        : null;
    out.push({
      title,
      authors: gray[0] || null,
      venue: gray[1] || null,
      year,
      citedBy,
      url: url || null,
    });
  }
  return out;
}

/**
 * جدول المؤشرات (#gsc_rsb_st): ستة أرقام مرتبة — Citations ثم h-index ثم i10-index،
 * ولكل منها "All" ثم "Since". الترتيب ثابت مهما كانت لغة الصفحة.
 */
export function parseMetricsFromHtml(
  html: string
): Pick<
  GoogleScholarDomMetrics,
  | "citationsAll"
  | "citationsRecent"
  | "hIndexAll"
  | "hIndexRecent"
  | "i10IndexAll"
  | "i10IndexRecent"
> | null {
  const cells = [
    ...html.matchAll(/class=["']?gsc_rsb_std["']?[^>]*>([\s\S]*?)<\/td>/gi),
  ].map((m) => {
    const digits = htmlCellText(m[1]).replace(/[^\d]/g, "");
    return digits ? Number(digits) : null;
  });
  if (cells.length < 6) return null;
  return {
    citationsAll: cells[0]!,
    citationsRecent: cells[1]!,
    hIndexAll: cells[2]!,
    hIndexRecent: cells[3]!,
    i10IndexAll: cells[4]!,
    i10IndexRecent: cells[5]!,
  };
}

function metricsFromParsedText(
  parsed: NonNullable<ReturnType<typeof parseGoogleScholarProfileText>>
): GoogleScholarDomMetrics {
  return {
    displayName: parsed.displayName,
    affiliation: parsed.affiliation,
    verifiedEmail: parsed.verifiedEmail,
    interests: parsed.interests,
    citationsAll: parsed.citationsAll,
    citationsRecent: parsed.citationsRecent,
    hIndexAll: parsed.hIndexAll,
    hIndexRecent: parsed.hIndexRecent,
    i10IndexAll: parsed.i10IndexAll,
    i10IndexRecent: parsed.i10IndexRecent,
    citationsByYear: parsed.citationsByYear,
    publications: parsed.publications,
    publicationsTruncated: parsed.publicationsTruncated,
  };
}

function mergeDomAndText(
  dom: GoogleScholarDomMetrics | null,
  text: GoogleScholarDomMetrics | null
): GoogleScholarDomMetrics | null {
  if (!dom && !text) return null;
  if (!dom) return text;
  if (!text) return dom;
  const pubs =
    (dom.publications?.length || 0) >= (text.publications?.length || 0)
      ? dom.publications
      : text.publications;
  const years =
    Object.keys(dom.citationsByYear || {}).length >=
    Object.keys(text.citationsByYear || {}).length
      ? dom.citationsByYear
      : text.citationsByYear;
  return {
    displayName: dom.displayName || text.displayName,
    affiliation: dom.affiliation || text.affiliation,
    verifiedEmail: dom.verifiedEmail || text.verifiedEmail,
    interests:
      Array.isArray(dom.interests) && dom.interests.length
        ? dom.interests
        : text.interests,
    citationsAll: dom.citationsAll ?? text.citationsAll,
    citationsRecent: dom.citationsRecent ?? text.citationsRecent,
    hIndexAll: dom.hIndexAll ?? text.hIndexAll,
    hIndexRecent: dom.hIndexRecent ?? text.hIndexRecent,
    i10IndexAll: dom.i10IndexAll ?? text.i10IndexAll,
    i10IndexRecent: dom.i10IndexRecent ?? text.i10IndexRecent,
    citationsByYear: years || {},
    publications: pubs || [],
    publicationsTruncated: Boolean(
      dom.publicationsTruncated || text.publicationsTruncated
    ),
  };
}

async function tryGoogleScholarTrustedChrome(
  userId: string,
  runId: string
): Promise<GoogleScholarCaptureAttempt | null> {
  if (process.platform !== "win32") return null;
  const script = path.join(pocRootDir(), "read-trusted-chrome.ps1");
  try {
    await access(script);
  } catch {
    return null;
  }

  const url = `${buildGoogleScholarProfileUrl(userId)}&pagesize=${SCHOLAR_PAGE_SIZE}`;
  const outFile = path.join(
    pocOutputDir(),
    `trusted-${runId.replace(/[^\w.-]+/g, "_")}.json`
  );
  await mkdir(pocOutputDir(), { recursive: true });

  const timeoutMs = shouldWaitForScholarVerification() ? 120_000 : 30_000;
  const exitCode = await new Promise<number>((resolve) => {
    const child = spawn(
      "powershell.exe",
      [
        "-NoProfile",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        script,
        "-Url",
        url,
        "-TimeoutSec",
        String(Math.ceil(timeoutMs / 1000)),
        "-OutFile",
        outFile,
      ],
      { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }
    );
    const timer = setTimeout(() => {
      child.kill();
      resolve(1);
    }, timeoutMs + 5_000);
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve(code ?? 1);
    });
    child.on("error", () => {
      clearTimeout(timer);
      resolve(1);
    });
  });

  try {
    const raw = (await readFile(outFile, "utf8")).replace(/^\uFEFF/, "");
    const dump = JSON.parse(raw) as {
      ok?: boolean;
      text?: string;
      links?:
        | Array<{ name?: string; value?: string }>
        | { name?: string; value?: string };
    };
    const links = Array.isArray(dump.links)
      ? dump.links
      : dump.links
        ? [dump.links]
        : [];
    const metrics = parseScholarAccessibilityDump({
      text: dump.text || "",
      links: links.map((link) => ({
        name: String(link.name || ""),
        value: String(link.value || ""),
      })),
    });
    if (
      dump.ok &&
      metrics &&
      hasScholarMetrics(metrics) &&
      (metrics.publications?.length || 0) > 0
    ) {
      logCaptureEvent("gs_capture", "trusted_chrome_ok", {
        runId,
        user: userId,
        pubs: metrics.publications?.length ?? 0,
        citationsAll: metrics.citationsAll,
      });
      return { ok: true, via: "trusted_chrome", runId, metrics };
    }
    logCaptureEvent("gs_capture", "trusted_chrome_failed", {
      runId,
      user: userId,
      exitCode,
    });
    return null;
  } catch (err) {
    logCaptureEvent("gs_capture", "trusted_chrome_failed", {
      runId,
      user: userId,
      exitCode,
      detail: err instanceof Error ? err.message.slice(0, 180) : "parse_failed",
    });
    return null;
  } finally {
    await unlink(outFile).catch(() => undefined);
  }
}

export function metricsFromScholarHtml(html: string): GoogleScholarDomMetrics | null {
  const text = stripHtmlToText(html);
  const parsed = parseGoogleScholarProfileText(text);
  const htmlPubs = parsePublicationsFromHtml(html);
  if (!parsed && htmlPubs.length === 0 && !parseMetricsFromHtml(html)) return null;
  const metrics = parsed
    ? metricsFromParsedText(parsed)
    : {
        displayName: null,
        affiliation: null,
        verifiedEmail: null,
        interests: [],
        citationsAll: null,
        citationsRecent: null,
        hIndexAll: null,
        hIndexRecent: null,
        i10IndexAll: null,
        i10IndexRecent: null,
        citationsByYear: {},
        publications: [],
        publicationsTruncated: false,
      };
  Object.assign(metrics, parseMetricsFromHtml(html) ?? {});
  if (htmlPubs.length >= (metrics.publications?.length || 0)) {
    metrics.publications = htmlPubs;
    metrics.publicationsTruncated = htmlPubs.length >= SCHOLAR_PAGE_SIZE;
  }
  if (
    metrics.citationsAll == null &&
    metrics.hIndexAll == null &&
    metrics.i10IndexAll == null &&
    (metrics.publications?.length || 0) === 0
  ) {
    return null;
  }
  return metrics;
}

async function tryGoogleScholarSystemChrome(
  userId: string,
  runId: string
): Promise<GoogleScholarCaptureAttempt | null> {
  if (process.platform !== "linux") return null;
  if (isScholarVerifyRunning()) {
    return {
      ok: false,
      runId,
      failure: {
        kind: "busy",
        stage: "verify",
        detail: "scholar verification is running",
        retryable: true,
      },
    };
  }
  try {
    const state = await readScholarProfileWithSystemChrome(userId);
    if (state.httpStatus === 429) {
      return {
        ok: false,
        runId,
        failure: {
          kind: "access_denied",
          stage: "system_chrome",
          detail: `HTTP 429 retry_after=${state.retryAfter || "unspecified"}`,
          httpStatus: 429,
          retryable: false,
        },
      };
    }
    if (state.profileVisible) {
      const metrics = metricsFromScholarHtml(state.html);
      if (
        metrics &&
        hasScholarMetrics(metrics) &&
        (metrics.publications?.length || 0) > 0
      ) {
        logCaptureEvent("gs_capture", "system_chrome_ok", {
          runId,
          user: userId,
          pubs: metrics.publications?.length ?? 0,
          citationsAll: metrics.citationsAll,
        });
        return { ok: true, via: "trusted_chrome", runId, metrics };
      }
      logCaptureEvent("gs_capture", "system_chrome_partial", {
        runId,
        user: userId,
      });
      return null;
    }
    if (
      state.challengeVisible ||
      isScholarChallengePage({
        url: state.url,
        title: state.title,
        html: state.html,
        text: state.text,
      })
    ) {
      logCaptureEvent("gs_capture", "system_chrome_challenge", {
        runId,
        user: userId,
      });
      return {
        ok: false,
        runId,
        failure: {
          kind: "access_denied",
          stage: "system_chrome",
          detail: "CAPTCHA / unusual traffic",
          retryable: false,
        },
      };
    }
    logCaptureEvent("gs_capture", "system_chrome_failed", {
      runId,
      user: userId,
      title: state.title.slice(0, 80),
    });
    return null;
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    logCaptureEvent("gs_capture", "system_chrome_error", {
      runId,
      user: userId,
      detail: detail.slice(0, 180),
    });
    if (/http_429/.test(detail)) {
      return {
        ok: false,
        runId,
        failure: {
          kind: "access_denied",
          stage: "system_chrome",
          detail: detail.slice(0, 180),
          httpStatus: 429,
          retryable: false,
        },
      };
    }
    if (/scholar_browser_busy/.test(detail)) {
      return {
        ok: false,
        runId,
        failure: {
          kind: "busy",
          stage: "system_chrome",
          detail: detail.slice(0, 180),
          retryable: true,
        },
      };
    }
    if (/chrome_not_found|chrome_launch_failed|cannot open display|sandbox/i.test(detail)) {
      return {
        ok: false,
        runId,
        failure: {
          kind: "browser_launch",
          stage: "system_chrome",
          detail: detail.slice(0, 180),
          retryable: true,
        },
      };
    }
    return null;
  }
}

async function tryGoogleScholarTextFirst(
  userId: string,
  runId: string
): Promise<GoogleScholarCaptureAttempt | null> {
  const url = `${buildGoogleScholarProfileUrl(userId)}&pagesize=${SCHOLAR_PAGE_SIZE}`;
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
      const retryAfter = res.headers.get("retry-after");
      if (res.status === 429 && retryAfter) {
        denied.detail = `rate_limited retry_after=${retryAfter}`;
      }
      logCaptureEvent("gs_capture", "text_first_denied", {
        runId,
        user: userId,
        httpStatus: res.status,
        kind: denied.kind,
        retryAfter,
      });
      return { ok: false, failure: denied, runId };
    }
    if (!res.ok) return null;
    const html = await res.text();
    // Google تعيد أحياناً صفحة تحقق برمز 200؛ لا تُقرأ كملف باحث بل يُكمل المتصفح.
    if (!isScholarProfileHtml(html)) {
      logCaptureEvent("gs_capture", "text_first_not_a_profile", {
        runId,
        user: userId,
      });
      return null;
    }
    const metrics = metricsFromScholarHtml(html);
    if (!metrics) return null;
    logCaptureEvent("gs_capture", "text_first_ok", {
      runId,
      user: userId,
      pubs: metrics.publications?.length ?? 0,
      citationsAll: metrics.citationsAll,
    });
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
  const obj = raw as {
    ok?: boolean;
    metrics?: GoogleScholarDomMetrics;
    bodyText?: unknown;
  };
  if (obj.ok !== true || !obj.metrics) return null;
  const m = obj.metrics;
  const publications = normalizePubs(m.publications).filter(
    isRealScholarPublication
  );
  let fromDom: GoogleScholarDomMetrics | null = {
    ...m,
    verifiedEmail:
      typeof m.verifiedEmail === "string" ? m.verifiedEmail : null,
    interests: Array.isArray(m.interests)
      ? m.interests.filter((x): x is string => typeof x === "string")
      : [],
    citationsByYear: normalizeYearMap(m.citationsByYear),
    publications,
    publicationsTruncated: Boolean(m.publicationsTruncated),
  };
  if (
    fromDom.citationsAll == null &&
    fromDom.hIndexAll == null &&
    fromDom.i10IndexAll == null &&
    publications.length === 0
  ) {
    fromDom = null;
  }

  let fromText: GoogleScholarDomMetrics | null = null;
  if (typeof obj.bodyText === "string" && obj.bodyText.trim()) {
    const parsed = parseGoogleScholarProfileText(obj.bodyText);
    if (parsed) fromText = metricsFromParsedText(parsed);
  }

  return mergeDomAndText(fromDom, fromText);
}

export function mergeGoogleScholarDomMetrics(
  base: GoogleScholarPayload,
  metrics: GoogleScholarDomMetrics
): GoogleScholarPayload {
  const note =
    "مؤشرات ومنشورات Google Scholar من نص/DOM صفحة Citations (مسار TXT — بدون اعتماد على الصورة).";
  const notes = base.notes.includes(note) ? base.notes : [...base.notes, note];
  const publications = normalizePubs(metrics.publications);
  return {
    ...base,
    displayName: metrics.displayName?.trim() || base.displayName,
    affiliation: metrics.affiliation?.trim() || base.affiliation,
    verifiedEmail:
      metrics.verifiedEmail?.trim() || base.verifiedEmail || null,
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
    verifiedEmail: null,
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
      const [ownerPidRaw, tsRaw] = String(existing).split("-");
      const ownerPid = Number(ownerPidRaw);
      const ts = Number(tsRaw);
      let ownerAlive = false;
      if (Number.isFinite(ownerPid) && ownerPid > 0) {
        try {
          process.kill(ownerPid, 0);
          ownerAlive = true;
        } catch {
          ownerAlive = false;
        }
      }
      const stale = Number.isFinite(ts) && Date.now() - ts > 240_000;
      if (stale || !ownerAlive) {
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
  scholarUserId: string,
  options?: { bulk?: boolean }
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
  // The direct request is enough only when it has BOTH the metrics table and the
  // publication rows; a partial page must still go through the browser pipeline.
  if (
    fromText?.ok &&
    hasScholarMetrics(fromText.metrics) &&
    (fromText.metrics.publications?.length || 0) > 0
  ) {
    return fromText;
  }
  // 429: أوقف المحاولات واحترم Retry-After، مع الإبقاء على المؤشرات السابقة لاحقاً.
  if (fromText && !fromText.ok && fromText.failure.httpStatus === 429) {
    return fromText;
  }
  // fetch()-level 403 must NOT abort Playwright (headed session may work).
  if (
    fromText &&
    !fromText.ok &&
    fromText.failure.kind !== "access_denied" &&
    !isRetryableCaptureFailure(fromText.failure)
  ) {
    return fromText;
  }
  const textFallback = fromText?.ok ? fromText : null;

  // Dedicated/automated Chrome is often stopped by Google's robot check.
  // The signed-in desktop Chrome session can still open the public profile.
  // Bulk admin scans skip this path: it waits up to two minutes and opens the
  // operator's Chrome once per researcher.
  const fromTrusted = options?.bulk
    ? null
    : await tryGoogleScholarTrustedChrome(id, runId);
  if (
    fromTrusted?.ok &&
    hasScholarMetrics(fromTrusted.metrics) &&
    (fromTrusted.metrics.publications?.length || 0) > 0
  ) {
    return fromTrusted;
  }

  const locked = await withLock(async (): Promise<GoogleScholarCaptureAttempt> => {
    const fromSystem = await tryGoogleScholarSystemChrome(id, runId);
    if (
      fromSystem?.ok &&
      hasScholarMetrics(fromSystem.metrics) &&
      (fromSystem.metrics.publications?.length || 0) > 0
    ) {
      return fromSystem;
    }
    if (fromSystem && !fromSystem.ok && fromSystem.failure.kind === "busy") {
      return fromSystem;
    }
    if (fromSystem && !fromSystem.ok && fromSystem.failure.kind === "access_denied") {
      return fromSystem;
    }
    if (fromSystem && !fromSystem.ok && fromSystem.failure.httpStatus === 429) {
      return fromSystem;
    }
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
    const waitHuman =
      shouldWaitForScholarVerification() && !shouldUseHeadlessBrowser();
    const launch = resolveCaptureProcess({
      scriptArgs: [
        "pipeline.mjs",
        "--user",
        id,
        "--cleanup",
        ...(waitHuman
          ? ["--wait-human", "--wait-human-ms", "120000"]
          : ["--no-wait-human"]),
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
              GS_POC_ALLOW_AUTOMATED: "1",
              GS_OCR_CLEANUP: "1",
              GS_WAIT_HUMAN: waitHuman ? "1" : "0",
              GS_TEXT_ONLY: "1",
              GS_POC_OUT_DIR: runDir,
              GS_POC_RUN_ID: runId,
              GS_POC_HEADLESS: launch.headless ? "1" : "0",
            },
            windowsHide: false,
            detached: process.platform !== "win32",
            stdio: ["ignore", "pipe", "pipe"],
          }
        );
        let stdout = "";
        let stderr = "";
        let timedOut = false;
        const timer = setTimeout(() => {
          timedOut = true;
          killScholarProcessTree(child);
        }, 210_000);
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
            detail: "capture exceeded 210s",
            retryable: true,
          },
        };
      }

      let parsed: unknown = null;
      const acceptResult = (raw: unknown): unknown | null => {
        if (!raw || typeof raw !== "object") return null;
        const obj = raw as { user?: unknown; runId?: unknown };
        if (
          typeof obj.user === "string" &&
          String(obj.user).trim() !== id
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

      // Prefer on-disk result: stdout omits bodyText for size, and that text
      // is what recovers publications when DOM selectors miss rows.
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
      } else if (
        parsed &&
        typeof parsed === "object" &&
        typeof (parsed as { bodyText?: unknown }).bodyText !== "string"
      ) {
        // Rare: file missing bodyText — try merge from stdout if present.
        const jsonLine = result.stdout
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean)
          .reverse()
          .find((l) => l.startsWith("{") && l.includes('"bodyText"'));
        if (jsonLine) {
          try {
            const fromOut = acceptResult(JSON.parse(jsonLine));
            if (
              fromOut &&
              typeof (fromOut as { bodyText?: unknown }).bodyText === "string"
            ) {
              (parsed as { bodyText?: string }).bodyText = (
                fromOut as { bodyText: string }
              ).bodyText;
            }
          } catch {
            // ignore
          }
        }
      }

      await sweepPngs(runDir);
      const metrics = parseMetricsPayload(parsed);
      if (metrics) {
        const merged = mergeDomAndText(
          metrics,
          textFallback?.metrics ?? null
        );
        logCaptureEvent("gs_capture", "pipeline_ok", {
          runId,
          user: id,
          pubs: merged?.publications?.length ?? 0,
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
      logCaptureEvent("gs_capture", "pipeline_failed", {
        runId,
        user: id,
        kind: failure.kind,
        stage: failure.stage,
        httpStatus: failure.httpStatus ?? null,
        detail: failure.detail,
        page: (parsed as { page?: unknown } | null)?.page,
        finalUrl: (parsed as { finalUrl?: unknown } | null)?.finalUrl,
      });
      // Prefer metrics-only text fallback over total failure.
      if (textFallback?.ok) {
        logCaptureEvent("gs_capture", "text_fallback_after_pipeline", {
          runId,
          user: id,
          pubs: textFallback.metrics.publications?.length ?? 0,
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

export async function runGoogleScholarScreenshotDom(
  scholarUserId: string
): Promise<GoogleScholarDomMetrics | null> {
  const attempt = await runGoogleScholarScreenshotDomAttempt(scholarUserId);
  return attempt.ok ? attempt.metrics : null;
}
