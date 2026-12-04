import { spawn } from "node:child_process";
import { mkdir, readdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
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
    .replace(/\r\n/g, "\n");

  let citations: number | null = null;
  let documents: number | null = null;
  let hIndex: number | null = null;
  let citingDocuments: number | null = null;

  // 307\nCitations by *263* documents
  const citBy = text.match(
    /(\d{1,7})\s*(?:\n+\s*|\s+)Citations\s+by\s+\*?(\d{1,7})\*?\s+documents/i
  );
  if (citBy) {
    citations = Number(citBy[1]);
    citingDocuments = Number(citBy[2]);
  }
  if (citations == null) {
    const cit = text.match(
      /(\d{1,7})\s*(?:\n+\s*|\s+)Citations\b(?!\s+by)/i
    );
    if (cit) citations = Number(cit[1]);
  }

  // 13\nDocuments  (avoid matching "Documents (13)" tab alone as the leading digit)
  const docsBlock = text.match(
    /(\d{1,7})\s*(?:\n+\s*|\s+)Documents\b/i
  );
  if (docsBlock) documents = Number(docsBlock[1]);
  if (documents == null) {
    const tab = text.match(/\bDocuments\s*\((\d{1,7})\)/i);
    if (tab) documents = Number(tab[1]);
  }

  // 8\nh-index  or  8\n/h/-indexView… (Preview often glues "indexView")
  const h = text.match(
    /(\d{1,7})\s*(?:\n+\s*|\s+)\/?\s*h\s*\/?\s*-?\s*index/i
  );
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

async function tryScopusPreviewTextFirst(authorId: string): Promise<ScopusOcrMetrics | null> {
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
    if (!res.ok) return null;
    const html = await res.text();
    const text = stripHtmlToText(html);
    const parsed = parseScopusPreviewBodyText(text);
    if (
      parsed.citations == null ||
      parsed.documents == null ||
      parsed.hIndex == null
    ) {
      return null;
    }
    return {
      citations: parsed.citations,
      documents: parsed.documents,
      hIndex: parsed.hIndex,
      citingDocuments: parsed.citingDocuments,
      screenshotPath: null,
      elapsedMs: null,
      extraction: "body_text",
    };
  } catch {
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
  // Ensure no temporary capture images remain after metrics are extracted.
  await sweepPocPngs(pocOutputDir());
}

function collectArtifactPaths(parsed: Record<string, unknown>): string[] {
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
        paths.push(path.join(pocOutputDir(), `roi-${key}-prep.png`));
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
    paths.push(path.join(pocOutputDir(), name));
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
    ? "مؤشرات Citations / Documents / h-index من نص صفحة Scopus Preview (DOM/نص الصفحة)."
    : "مؤشرات Citations / Documents / h-index من لقطة صفحة Scopus Preview + OCR (احتياطي عند تعذّر النص).";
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

async function readPipelineResultFile(): Promise<Record<string, unknown> | null> {
  try {
    const raw = await readFile(
      path.join(pocOutputDir(), "pipeline-result.json"),
      "utf8"
    );
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * Simple cross-process lock so Next sync / heal / manual refresh don't fight.
 */
async function withOcrLock<T>(fn: () => Promise<T>): Promise<T | null> {
  await mkdir(pocOutputDir(), { recursive: true });
  const lockPath = path.join(pocOutputDir(), ".ocr.lock");
  const token = `${process.pid}-${Date.now()}`;
  try {
    await writeFile(lockPath, token, { flag: "wx" });
  } catch {
    // Lock exists — another capture is running.
    try {
      const existing = await readFile(lockPath, "utf8");
      const ts = Number(String(existing).split("-").pop());
      // Stale lock older than 3 minutes → steal.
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

/**
 * Runs the isolated PoC pipeline (headed Playwright + DOM/OCR).
 * Returns null on block/failure — never invents numbers.
 * Deletes temporary screenshot/ROI PNGs after the run (metrics only are kept).
 */
export async function runScopusScreenshotOcr(
  authorId: string
): Promise<ScopusOcrMetrics | null> {
  const id = authorId.trim();
  if (!/^\d{1,15}$/.test(id)) return null;

  // Preferred path: parse Scopus Preview text directly (works across desktop/mobile layouts).
  const fromText = await tryScopusPreviewTextFirst(id);
  if (fromText) return fromText;

  return withOcrLock(async () => {
    const cwd = pocRootDir();

    const result = await new Promise<{
      code: number | null;
      stdout: string;
      stderr: string;
    }>((resolve) => {
      const child = spawn(
        process.execPath,
        ["pipeline.mjs", "--authorId", id, "--cleanup"],
        {
          cwd,
          env: {
            ...process.env,
            SCOPUS_POC_ALLOW_AUTOMATED: "1",
            SCOPUS_OCR_CLEANUP: "1",
          },
          windowsHide: false,
          // Detach stdio buffering issues on Windows under Next.
          stdio: ["ignore", "pipe", "pipe"],
        }
      );

      let stdout = "";
      let stderr = "";
      const timer = setTimeout(() => {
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
        resolve({ code, stdout, stderr });
      });
      child.on("error", () => {
        clearTimeout(timer);
        resolve({ code: 1, stdout, stderr });
      });
    });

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

    // Fallback: pipeline always writes pipeline-result.json (survives stdout loss under Next).
    if (!parsed || parsed.ok !== true) {
      const fromFile = await readPipelineResultFile();
      if (fromFile && fromFile.authorId === id) {
        parsed = fromFile;
      }
    }

    if (!parsed) return null;

    await cleanupScopusOcrArtifacts(collectArtifactPaths(parsed));
    return metricsFromParsed(parsed);
  });
}
