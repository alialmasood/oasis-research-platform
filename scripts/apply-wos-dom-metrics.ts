/**
 * Apply WoS Metrics (from live pipeline, TXT, or --from-pipeline JSON) into source cache.
 *
 *   tsx scripts/apply-wos-dom-metrics.ts --authorId 3597319 --from-pipeline
 *   tsx scripts/apply-wos-dom-metrics.ts --userId cml489… --from-txt path/to/profile.txt
 *   tsx scripts/apply-wos-dom-metrics.ts --authorId MIT-7472-2025
 */
import "dotenv/config";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/db";
import { extractWebOfScienceResearcherId } from "@/lib/research/externalProfileMetrics";
import { getWosScreenshotOcrTtlMs } from "@/lib/research/sourceProfiles/flags";
import {
  readSourceCache,
  writeSourceCache,
} from "@/lib/research/sourceProfiles/cache";
import {
  emptyClarivatePayload,
  mergeWosDomMetrics,
  metricsFromParsedWosText,
  runWosScreenshotDom,
  type WosDomMetrics,
} from "@/lib/research/sourceProfiles/wosScreenshotOcr";
import { parseWosProfileText } from "@/lib/research/sourceProfiles/wosTextParse";
import type { ClarivatePayload } from "@/lib/research/sourceProfiles/types";

function parseArgs(argv: string[]) {
  const out = {
    authorId: null as string | null,
    userId: null as string | null,
    fromPipeline: false,
    fromTxt: null as string | null,
  };
  for (let i = 2; i < argv.length; i += 1) {
    if (argv[i] === "--authorId") out.authorId = argv[++i] ?? null;
    if (argv[i] === "--userId") out.userId = argv[++i] ?? null;
    if (argv[i] === "--from-pipeline") out.fromPipeline = true;
    if (argv[i] === "--from-txt") out.fromTxt = argv[++i] ?? null;
  }
  return out;
}

function normalizeWosId(raw: string | null | undefined): string | null {
  if (!raw?.trim()) return null;
  return extractWebOfScienceResearcherId(raw.trim()) ?? raw.trim().toUpperCase();
}

function idsMatch(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  return a.trim().toUpperCase() === b.trim().toUpperCase();
}

async function loadFromPipelineFile(): Promise<{
  metrics: WosDomMetrics;
  authorId: string | null;
} | null> {
  const file = path.join(
    process.cwd(),
    "scripts",
    "poc-wos-screenshot-ocr",
    "output",
    "pipeline-result.json"
  );
  try {
    const raw = JSON.parse(await readFile(file, "utf8")) as {
      ok?: boolean;
      authorId?: string;
      metrics?: WosDomMetrics;
    };
    if (raw.ok !== true || !raw.metrics) return null;
    return {
      metrics: raw.metrics,
      authorId: normalizeWosId(raw.authorId ?? null),
    };
  } catch {
    return null;
  }
}

async function loadFromTxt(txtPath: string): Promise<WosDomMetrics | null> {
  const raw = await readFile(path.resolve(txtPath), "utf8");
  const parsed = parseWosProfileText(raw);
  if (!parsed) return null;
  return metricsFromParsedWosText(parsed);
}

async function main() {
  const args = parseArgs(process.argv);
  let pipelineAuthorId: string | null = null;
  let metrics: WosDomMetrics | null = null;

  if (args.fromTxt) {
    console.error("[apply-wos] parsing TXT…", args.fromTxt);
    metrics = await loadFromTxt(args.fromTxt);
  } else if (args.fromPipeline) {
    const loaded = await loadFromPipelineFile();
    metrics = loaded?.metrics ?? null;
    pipelineAuthorId = loaded?.authorId ?? null;
  } else {
    const liveId =
      normalizeWosId(args.authorId) ||
      pipelineAuthorId ||
      "MIT-7472-2025";
    console.error("[apply-wos] running live capture…");
    metrics = await runWosScreenshotDom(liveId);
    if (!metrics) {
      const loaded = await loadFromPipelineFile();
      metrics = loaded?.metrics ?? null;
      pipelineAuthorId = loaded?.authorId ?? null;
    }
  }

  if (!metrics) {
    console.error(JSON.stringify({ ok: false, error: "no_wos_metrics" }));
    process.exit(1);
  }

  const preferredId =
    normalizeWosId(args.authorId) ||
    pipelineAuthorId ||
    null;

  const links = await prisma.researcherLinks.findMany({
    select: { userId: true, webOfScience: true },
  });

  let matches = links.filter((row) => {
    if (args.userId && row.userId !== args.userId) return false;
    const extracted = extractWebOfScienceResearcherId(row.webOfScience);
    if (!extracted) return false;
    if (!preferredId) return Boolean(args.userId);
    return (
      idsMatch(extracted, preferredId) ||
      String(row.webOfScience || "")
        .toUpperCase()
        .includes(preferredId.toUpperCase())
    );
  });

  // If authorId from screenshot/pipeline differs from stored numeric RID,
  // allow --userId (or sole WoS-linked researcher) to still receive metrics.
  if (!matches.length && args.userId) {
    matches = links.filter(
      (row) =>
        row.userId === args.userId &&
        Boolean(extractWebOfScienceResearcherId(row.webOfScience))
    );
  }
  if (!matches.length && preferredId && !args.userId) {
    const withWos = links.filter((row) =>
      Boolean(extractWebOfScienceResearcherId(row.webOfScience))
    );
    if (withWos.length === 1) matches = withWos;
  }

  if (!matches.length) {
    console.error(
      JSON.stringify({
        ok: false,
        error: "no_user_with_wos_id",
        authorId: preferredId,
        userId: args.userId,
      })
    );
    process.exit(1);
  }

  const now = new Date();
  const ttl = getWosScreenshotOcrTtlMs();
  const written: Array<{ userId: string; externalId: string }> = [];

  for (const row of matches) {
    const storedId =
      extractWebOfScienceResearcherId(row.webOfScience) ||
      preferredId ||
      "unknown";
    const externalId = storedId;

    const existing = await readSourceCache(row.userId, "WEB_OF_SCIENCE");
    const prev =
      existing?.payload &&
      typeof existing.payload === "object" &&
      (existing.payload as { source?: string }).source === "WEB_OF_SCIENCE"
        ? (existing.payload as ClarivatePayload)
        : emptyClarivatePayload(externalId, "pending_dom");

    const payload = mergeWosDomMetrics(
      { ...prev, externalId, source: "WEB_OF_SCIENCE" },
      metrics
    );
    await writeSourceCache({
      userId: row.userId,
      source: "WEB_OF_SCIENCE",
      externalId,
      status: "READY",
      payload,
      errorCode: null,
      errorMessage: null,
      fetchedAt: now,
      expiresAt: new Date(now.getTime() + ttl),
      lockOwnerToken: "",
    });
    written.push({ userId: row.userId, externalId });
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        authorId: preferredId,
        metricsSource: "screenshot_dom",
        usersUpdated: written,
        sample: {
          hIndex: metrics.core.hIndex,
          totalDocuments: metrics.profileSummary.totalDocuments,
          publicationsIndexedInWos:
            metrics.profileSummary.publicationsIndexedInWos,
        },
      },
      null,
      2
    )
  );
}

main()
  .catch((err) => {
    console.error(
      JSON.stringify({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      })
    );
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
