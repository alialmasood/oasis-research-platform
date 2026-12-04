import { spawn } from "node:child_process";
import { mkdir, readdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { buildWebOfScienceProfileUrl } from "@/lib/research/externalProfileMetrics";
import type {
  ClarivateCoreMetrics,
  ClarivatePayload,
  ClarivateProfileSummary,
  NullableMetric,
} from "./types";

export type WosDomMetrics = {
  profileSummary: Partial<Record<keyof ClarivateProfileSummary, number | null>>;
  core: Partial<Record<keyof ClarivateCoreMetrics, number | null>>;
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

function parseMetricsPayload(raw: unknown): WosDomMetrics | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as { ok?: boolean; metrics?: WosDomMetrics };
  if (obj.ok !== true || !obj.metrics) return null;
  const { profileSummary, core } = obj.metrics;
  if (!profileSummary || !core) return null;
  return { profileSummary, core };
}

export function mergeWosDomMetrics(
  base: ClarivatePayload,
  metrics: WosDomMetrics
): ClarivatePayload {
  const note =
    "مؤشرات Web of Science من قسم Metrics في صفحة الباحث (مسار احتياطي عند تعذّر Researcher API).";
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

  return {
    ...base,
    core,
    profileSummary,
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

/**
 * Open WoS author Metrics page and extract Profile summary + Core metrics via DOM.
 * Temporary screenshot is deleted after extraction.
 */
export async function runWosScreenshotDom(
  authorId: string
): Promise<WosDomMetrics | null> {
  const id = authorId.trim();
  if (!id) return null;

  return withLock(async () => {
    const cwd = pocRootDir();
    const result = await new Promise<{
      code: number | null;
      stdout: string;
    }>((resolve) => {
      // Automated sync must not hang on CAPTCHA — use saved .browser-profile only.
      // One-time unlock: run pipeline.mjs headed with --wait-human manually.
      const child = spawn(
        process.execPath,
        ["pipeline.mjs", "--authorId", id, "--cleanup", "--no-wait-human"],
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
        // Surface gate messages in server logs without breaking JSON stdout parse.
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
    apiNotes: [],
  };
}
