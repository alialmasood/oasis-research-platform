import { spawn } from "node:child_process";
import { mkdir, readdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { buildWebOfScienceProfileUrl } from "@/lib/research/externalProfileMetrics";
import {
  classifyHttpStatus,
  createRunId,
  logCaptureEvent,
} from "./captureRuntime";
import type {
  ClarivateCoreMetrics,
  ClarivateDocument,
  ClarivatePayload,
  ClarivateProfileSummary,
  NullableMetric,
} from "./types";
import { parseWosProfileText, type ParsedWosProfile } from "./wosTextParse";

export type WosDomMetrics = {
  displayName?: string | null;
  affiliation?: string | null;
  researcherId?: string | null;
  orcid?: string | null;
  profileSummary: Partial<Record<keyof ClarivateProfileSummary, number | null>>;
  core: Partial<Record<keyof ClarivateCoreMetrics, number | null>>;
  documents?: ClarivateDocument[];
  documentsTruncated?: boolean;
};

export type WosCaptureAttempt =
  | {
      ok: true;
      metrics: WosDomMetrics;
      via: "text_first" | "pipeline";
      runId: string;
    }
  | {
      ok: false;
      failure: {
        kind: string;
        detail?: string | null;
        httpStatus?: number | null;
      };
      runId: string;
    };

function asMetric(value: number | null | undefined, reason = "not_on_page"): NullableMetric {
  if (value == null || !Number.isFinite(value)) {
    return { value: null, available: false, reason };
  }
  return { value, available: true, reason: null };
}

function pocRootDir(): string {
  return path.join(process.cwd(), "scripts", "poc-wos-screenshot-ocr");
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
        const url = String(href || "").trim();
        if (!url || url.startsWith("javascript:")) return text;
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

function normalizeDocuments(raw: unknown): ClarivateDocument[] {
  if (!Array.isArray(raw)) return [];
  const out: ClarivateDocument[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    const title = typeof r.title === "string" ? r.title.trim() : "";
    if (!title || title.length < 8) continue;
    const yearRaw = r.year;
    const year =
      typeof yearRaw === "number" && Number.isFinite(yearRaw)
        ? Math.floor(yearRaw)
        : typeof yearRaw === "string" && /^\d{4}$/.test(yearRaw.trim())
          ? Number(yearRaw.trim())
          : null;
    const refsRaw = r.referencesCount;
    let referencesCount: number | null = null;
    if (typeof refsRaw === "number" && Number.isFinite(refsRaw)) {
      referencesCount = Math.floor(refsRaw);
    } else if (typeof refsRaw === "string" && refsRaw.trim()) {
      const n = Number(String(refsRaw).replace(/,/g, ""));
      referencesCount = Number.isFinite(n) ? Math.floor(n) : null;
    }
    out.push({
      title,
      authors: typeof r.authors === "string" ? r.authors.trim() : null,
      venue: typeof r.venue === "string" ? r.venue.trim() : null,
      year,
      publicationDate:
        typeof r.publicationDate === "string" ? r.publicationDate.trim() : null,
      type: typeof r.type === "string" ? r.type.trim() : null,
      url: typeof r.url === "string" ? r.url.trim() : null,
      referencesCount,
    });
  }
  return out;
}

export function metricsFromParsedWosText(
  parsed: ParsedWosProfile
): WosDomMetrics {
  return {
    displayName: parsed.displayName,
    affiliation: parsed.affiliation,
    researcherId: parsed.researcherId,
    orcid: parsed.orcid,
    profileSummary: { ...parsed.profileSummary },
    core: { ...parsed.core },
    documents: parsed.documents,
    documentsTruncated: parsed.documentsTruncated,
  };
}

function countMetricFields(metrics: WosDomMetrics): number {
  let n = 0;
  for (const group of [metrics.profileSummary, metrics.core]) {
    for (const v of Object.values(group)) {
      if (v != null && Number.isFinite(v)) n += 1;
    }
  }
  return n;
}

function hasUsableMetrics(metrics: WosDomMetrics | null): boolean {
  if (!metrics) return false;
  return (
    countMetricFields(metrics) > 0 ||
    (metrics.documents?.length || 0) > 0 ||
    Boolean(metrics.displayName)
  );
}

function mergeDomAndText(
  dom: WosDomMetrics | null,
  text: WosDomMetrics | null
): WosDomMetrics | null {
  if (!dom && !text) return null;
  if (!dom) return text;
  if (!text) return dom;
  const docs =
    (dom.documents?.length || 0) >= (text.documents?.length || 0)
      ? dom.documents
      : text.documents;
  const pick = (
    a: number | null | undefined,
    b: number | null | undefined
  ): number | null => (a != null ? a : b ?? null);
  const mergePartial = <T extends Record<string, number | null | undefined>>(
    a: T,
    b: T
  ): T => {
    const out = { ...a } as T;
    for (const key of Object.keys(b) as Array<keyof T>) {
      const av = a[key] as number | null | undefined;
      const bv = b[key] as number | null | undefined;
      (out as Record<string, number | null | undefined>)[key as string] = pick(
        av,
        bv
      );
    }
    return out;
  };
  return {
    displayName: dom.displayName || text.displayName,
    affiliation: dom.affiliation || text.affiliation,
    researcherId: dom.researcherId || text.researcherId,
    orcid: dom.orcid || text.orcid,
    profileSummary: mergePartial(dom.profileSummary, text.profileSummary),
    core: mergePartial(dom.core, text.core),
    documents: docs || [],
    documentsTruncated: Boolean(
      dom.documentsTruncated || text.documentsTruncated
    ),
  };
}

async function tryWosTextFirst(
  authorId: string,
  runId: string
): Promise<WosCaptureAttempt | null> {
  const url = buildWebOfScienceProfileUrl(authorId);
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
      logCaptureEvent("wos_capture", "text_first_denied", {
        runId,
        author: authorId,
        httpStatus: res.status,
        kind: denied.kind,
      });
      return { ok: false, failure: denied, runId };
    }
    if (!res.ok) return null;
    const html = await res.text();
    const text = stripHtmlToText(html);
    const parsed = parseWosProfileText(text);
    if (!parsed) return null;
    const metrics = metricsFromParsedWosText(parsed);
    if (!hasUsableMetrics(metrics)) return null;
    // Free-view HTML often has metrics but not document bodies — still accept metrics.
    logCaptureEvent("wos_capture", "text_first_ok", {
      runId,
      author: authorId,
      docs: metrics.documents?.length ?? 0,
      fields: countMetricFields(metrics),
    });
    return { ok: true, via: "text_first", runId, metrics };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logCaptureEvent("wos_capture", "text_first_error", {
      runId,
      author: authorId,
      detail: msg.slice(0, 180),
    });
    return null;
  }
}

function parseMetricsPayload(raw: unknown): WosDomMetrics | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as {
    ok?: boolean;
    metrics?: WosDomMetrics;
    bodyText?: unknown;
    documents?: unknown;
  };

  let fromText: WosDomMetrics | null = null;
  if (typeof obj.bodyText === "string" && obj.bodyText.trim()) {
    const parsed = parseWosProfileText(obj.bodyText);
    if (parsed) fromText = metricsFromParsedWosText(parsed);
  }

  let fromDom: WosDomMetrics | null = null;
  if (obj.metrics && typeof obj.metrics === "object") {
    const m = obj.metrics;
    const documents = normalizeDocuments(
      m.documents ?? (Array.isArray(obj.documents) ? obj.documents : [])
    );
    fromDom = {
      displayName: typeof m.displayName === "string" ? m.displayName : null,
      affiliation: typeof m.affiliation === "string" ? m.affiliation : null,
      researcherId: typeof m.researcherId === "string" ? m.researcherId : null,
      orcid: typeof m.orcid === "string" ? m.orcid : null,
      profileSummary: m.profileSummary || {},
      core: m.core || {},
      documents,
      documentsTruncated: Boolean(m.documentsTruncated),
    };
    if (!hasUsableMetrics(fromDom)) fromDom = null;
  }

  return mergeDomAndText(fromDom, fromText);
}

export function mergeWosDomMetrics(
  base: ClarivatePayload,
  metrics: WosDomMetrics
): ClarivatePayload {
  const note =
    "مؤشرات ومستندات Web of Science من نص/DOM صفحة الباحث (مسار TXT — بدون اعتماد على الصورة).";
  const apiNotes = base.apiNotes.includes(note)
    ? base.apiNotes
    : [...base.apiNotes, note];

  const core: ClarivateCoreMetrics = {
    hIndex: asMetric(metrics.core.hIndex ?? null),
    publications: asMetric(metrics.core.publications ?? null),
    sumTimesCited: asMetric(metrics.core.sumTimesCited ?? null),
    citingArticles: asMetric(metrics.core.citingArticles ?? null),
    sumTimesCitedWithoutSelf: asMetric(
      metrics.core.sumTimesCitedWithoutSelf ?? null
    ),
    citingArticlesWithoutSelf: asMetric(
      metrics.core.citingArticlesWithoutSelf ?? null
    ),
    sumTimesCitedByPatents: asMetric(
      metrics.core.sumTimesCitedByPatents ?? null
    ),
    citingPatents: asMetric(metrics.core.citingPatents ?? null),
    sumTimesCitedByPolicy: asMetric(metrics.core.sumTimesCitedByPolicy ?? null),
    citingPolicyDocuments: asMetric(
      metrics.core.citingPolicyDocuments ?? null
    ),
  };

  const profileSummary: ClarivateProfileSummary = {
    totalDocuments: asMetric(metrics.profileSummary.totalDocuments ?? null),
    publicationsIndexedInWos: asMetric(
      metrics.profileSummary.publicationsIndexedInWos ?? null
    ),
    coreCollectionPublications: asMetric(
      metrics.profileSummary.coreCollectionPublications ?? null
    ),
    preprints: asMetric(metrics.profileSummary.preprints ?? null),
    dissertationsOrTheses: asMetric(
      metrics.profileSummary.dissertationsOrTheses ?? null
    ),
    nonIndexedPublications: asMetric(
      metrics.profileSummary.nonIndexedPublications ?? null
    ),
    verifiedPeerReviews: asMetric(
      metrics.profileSummary.verifiedPeerReviews ?? null
    ),
    verifiedEditorRecords: asMetric(
      metrics.profileSummary.verifiedEditorRecords ?? null
    ),
    awardedGrants: asMetric(metrics.profileSummary.awardedGrants ?? null),
  };

  const documents = normalizeDocuments(metrics.documents);

  return {
    ...base,
    displayName: metrics.displayName?.trim() || base.displayName,
    affiliation: metrics.affiliation?.trim() || base.affiliation || null,
    researcherId: metrics.researcherId?.trim() || base.researcherId || null,
    orcid: metrics.orcid?.trim() || base.orcid || null,
    core,
    profileSummary,
    documents,
    documentsRetrieved: documents.length,
    documentsTruncated: Boolean(metrics.documentsTruncated),
    metricsSource: "screenshot_dom",
    apiNotes,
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

async function runWosPipeline(authorId: string): Promise<WosDomMetrics | null> {
  const cwd = pocRootDir();
  const result = await new Promise<{
    code: number | null;
    stdout: string;
  }>((resolve) => {
    const child = spawn(
      process.execPath,
      ["pipeline.mjs", "--authorId", authorId, "--cleanup", "--no-wait-human"],
      {
        cwd,
        env: {
          ...process.env,
          WOS_POC_ALLOW_AUTOMATED: "1",
          WOS_OCR_CLEANUP: "1",
          WOS_WAIT_HUMAN: "0",
        },
        windowsHide: false,
        stdio: ["ignore", "pipe", "pipe"],
      }
    );
    let stdout = "";
    const timer = setTimeout(() => child.kill(), 150_000);
    child.stdout.on("data", (c: Buffer) => {
      stdout += c.toString("utf8");
    });
    child.stderr.on("data", (c: Buffer) => {
      process.stderr.write(c);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout });
    });
    child.on("error", () => {
      clearTimeout(timer);
      resolve({ code: 1, stdout });
    });
  });

  let parsed: unknown = null;
  const jsonLine = result.stdout
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .reverse()
    .find((l) => l.startsWith("{") && (l.includes('"metrics"') || l.includes('"bodyText"')));
  if (jsonLine) {
    try {
      parsed = JSON.parse(jsonLine);
    } catch {
      parsed = null;
    }
  }
  if (!parsed) {
    try {
      parsed = JSON.parse(
        await readFile(path.join(pocOutputDir(), "pipeline-result.json"), "utf8")
      );
    } catch {
      parsed = null;
    }
  }

  await sweepPngs(pocOutputDir());
  return parseMetricsPayload(parsed);
}

/**
 * Open WoS author page and extract Profile summary + Core metrics + documents.
 * Prefer TXT/HTTP first; fall back to Playwright DOM (+ bodyText parse).
 */
export async function runWosScreenshotDom(
  authorId: string
): Promise<WosDomMetrics | null> {
  const id = authorId.trim();
  if (!id) return null;

  const runId = createRunId();
  const textFirst = await tryWosTextFirst(id, runId);
  if (textFirst?.ok) {
    // Prefer metrics-only text_first when documents are missing — browser may enrich.
    // Still return immediately if we already have enough fields (free view).
    if (
      countMetricFields(textFirst.metrics) >= 3 ||
      (textFirst.metrics.documents?.length || 0) > 0
    ) {
      return textFirst.metrics;
    }
  }

  return withLock(async () => {
    const fromPipeline = await runWosPipeline(id);
    if (fromPipeline && textFirst?.ok) {
      return mergeDomAndText(fromPipeline, textFirst.metrics);
    }
    if (fromPipeline) return fromPipeline;
    if (textFirst?.ok) return textFirst.metrics;
    return null;
  });
}

export function emptyClarivatePayload(
  externalId: string,
  reason: string
): ClarivatePayload {
  const m = (r: string): NullableMetric => ({
    value: null,
    available: false,
    reason: r,
  });
  return {
    source: "WEB_OF_SCIENCE",
    externalId,
    profileUrl: buildWebOfScienceProfileUrl(externalId),
    displayName: null,
    affiliation: null,
    researcherId: null,
    orcid: null,
    metricsSource: "unavailable",
    core: {
      hIndex: m(reason),
      publications: m(reason),
      sumTimesCited: m(reason),
      citingArticles: m(reason),
      sumTimesCitedWithoutSelf: m(reason),
      citingArticlesWithoutSelf: m(reason),
      sumTimesCitedByPatents: m(reason),
      citingPatents: m(reason),
      sumTimesCitedByPolicy: m(reason),
      citingPolicyDocuments: m(reason),
    },
    profileSummary: {
      totalDocuments: m(reason),
      publicationsIndexedInWos: m(reason),
      coreCollectionPublications: m(reason),
      preprints: m(reason),
      dissertationsOrTheses: m(reason),
      nonIndexedPublications: m(reason),
      verifiedPeerReviews: m(reason),
      verifiedEditorRecords: m(reason),
      awardedGrants: m(reason),
    },
    documents: [],
    documentsRetrieved: 0,
    documentsTruncated: false,
    apiNotes: [],
  };
}
