import { spawn } from "node:child_process";
import { mkdir, readdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { buildResearchGateProfileUrl } from "@/lib/research/externalProfileMetrics";
import type {
  NullableMetric,
  ResearchGateItem,
  ResearchGatePayload,
} from "./types";

export type ResearchGateDomMetrics = {
  researchInterestScore: number | null;
  citations: number | null;
  hIndex: number | null;
  researchItemsCount: number | null;
  displayName?: string | null;
  items?: ResearchGateItem[];
  itemsTruncated?: boolean;
};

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
  const obj = raw as { ok?: boolean; metrics?: ResearchGateDomMetrics };
  if (obj.ok !== true || !obj.metrics) return null;
  const m = obj.metrics;
  const items = normalizeItems(m.items);
  if (
    m.researchInterestScore == null &&
    m.citations == null &&
    m.hIndex == null &&
    m.researchItemsCount == null &&
    items.length === 0
  ) {
    return null;
  }
  return {
    ...m,
    items,
    itemsTruncated: Boolean(m.itemsTruncated),
  };
}

export function mergeResearchGateDomMetrics(
  base: ResearchGatePayload,
  metrics: ResearchGateDomMetrics
): ResearchGatePayload {
  const note =
    "مؤشرات وبحوث ResearchGate من الملف الشخصي / تبويب Research (التقاط صفحة).";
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
    researchInterestScore: asMetric(metrics.researchInterestScore ?? null),
    citations: asMetric(metrics.citations ?? null),
    hIndex: asMetric(metrics.hIndex ?? null),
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
    researchInterestScore: m(reason),
    citations: m(reason),
    hIndex: m(reason),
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

/**
 * Open ResearchGate profile and extract header metrics + research items via DOM.
 * Temporary screenshot deleted after extraction.
 */
export async function runResearchGateScreenshotDom(
  profileSlug: string
): Promise<ResearchGateDomMetrics | null> {
  const id = profileSlug.trim();
  if (!id) return null;

  return withLock(async () => {
    const cwd = pocRootDir();
    const result = await new Promise<{
      code: number | null;
      stdout: string;
    }>((resolve) => {
      const child = spawn(
        process.execPath,
        ["pipeline.mjs", "--profile", id, "--cleanup", "--no-wait-human"],
        {
          cwd,
          env: {
            ...process.env,
            RG_POC_ALLOW_AUTOMATED: "1",
            RG_OCR_CLEANUP: "1",
            RG_WAIT_HUMAN: "0",
          },
          windowsHide: false,
          stdio: ["ignore", "pipe", "pipe"],
        }
      );
      let stdout = "";
      const timer = setTimeout(() => child.kill(), 180_000);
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
      .find((l) => l.startsWith("{") && l.includes('"metrics"'));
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
  });
}
