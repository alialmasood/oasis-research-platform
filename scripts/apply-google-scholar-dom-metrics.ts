/**
 * Apply Google Scholar metrics/publications into source cache.
 *
 *   tsx scripts/apply-google-scholar-dom-metrics.ts --user NpZtww0AAAAJ --from-pipeline
 *   tsx scripts/apply-google-scholar-dom-metrics.ts --userId cml489… --from-pipeline
 */
import "dotenv/config";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/db";
import { extractGoogleScholarUserId } from "@/lib/research/externalProfileMetrics";
import { getGoogleScholarScreenshotTtlMs } from "@/lib/research/sourceProfiles/flags";
import {
  readSourceCache,
  writeSourceCache,
} from "@/lib/research/sourceProfiles/cache";
import {
  emptyGoogleScholarPayload,
  mergeGoogleScholarDomMetrics,
  runGoogleScholarScreenshotDom,
  type GoogleScholarDomMetrics,
} from "@/lib/research/sourceProfiles/googleScholarScreenshot";
import type { GoogleScholarPayload } from "@/lib/research/sourceProfiles/types";

function parseArgs(argv: string[]) {
  const out = {
    user: null as string | null,
    userId: null as string | null,
    fromPipeline: false,
  };
  for (let i = 2; i < argv.length; i += 1) {
    if (argv[i] === "--user") out.user = argv[++i] ?? null;
    if (argv[i] === "--userId") out.userId = argv[++i] ?? null;
    if (argv[i] === "--from-pipeline") out.fromPipeline = true;
  }
  return out;
}

async function loadFromPipeline(): Promise<{
  metrics: GoogleScholarDomMetrics;
  user: string | null;
} | null> {
  const file = path.join(
    process.cwd(),
    "scripts",
    "poc-google-scholar-screenshot",
    "output",
    "pipeline-result.json"
  );
  try {
    const raw = JSON.parse(await readFile(file, "utf8")) as {
      ok?: boolean;
      user?: string;
      metrics?: GoogleScholarDomMetrics;
    };
    if (raw.ok !== true || !raw.metrics) return null;
    return {
      metrics: raw.metrics,
      user: extractGoogleScholarUserId(raw.user ?? null),
    };
  } catch {
    return null;
  }
}

async function main() {
  const args = parseArgs(process.argv);
  let metrics: GoogleScholarDomMetrics | null = null;
  let pipelineUser: string | null = null;

  if (args.fromPipeline) {
    const loaded = await loadFromPipeline();
    metrics = loaded?.metrics ?? null;
    pipelineUser = loaded?.user ?? null;
  } else {
    const id =
      extractGoogleScholarUserId(args.user) ||
      pipelineUser ||
      "NpZtww0AAAAJ";
    console.error("[apply-gs] running live capture…");
    metrics = await runGoogleScholarScreenshotDom(id);
    if (!metrics) {
      const loaded = await loadFromPipeline();
      metrics = loaded?.metrics ?? null;
      pipelineUser = loaded?.user ?? null;
    }
  }

  if (!metrics) {
    console.error(JSON.stringify({ ok: false, error: "no_gs_metrics" }));
    process.exit(1);
  }

  const preferred =
    extractGoogleScholarUserId(args.user) || pipelineUser;

  const links = await prisma.researcherLinks.findMany({
    select: { userId: true, googleScholar: true },
  });

  let matches = links.filter((row) => {
    if (args.userId && row.userId !== args.userId) return false;
    const id = extractGoogleScholarUserId(row.googleScholar);
    if (!id) return false;
    if (!preferred) return Boolean(args.userId);
    return id === preferred;
  });

  if (!matches.length && args.userId) {
    matches = links.filter(
      (row) =>
        row.userId === args.userId &&
        Boolean(extractGoogleScholarUserId(row.googleScholar))
    );
  }
  if (!matches.length && preferred && !args.userId) {
    const withGs = links.filter((row) =>
      Boolean(extractGoogleScholarUserId(row.googleScholar))
    );
    if (withGs.length === 1) matches = withGs;
  }

  if (!matches.length) {
    console.error(
      JSON.stringify({
        ok: false,
        error: "no_user_with_gs_id",
        user: preferred,
        userId: args.userId,
      })
    );
    process.exit(1);
  }

  const now = new Date();
  const ttl = getGoogleScholarScreenshotTtlMs();
  const written: Array<{ userId: string; externalId: string }> = [];

  for (const row of matches) {
    const externalId =
      extractGoogleScholarUserId(row.googleScholar) ||
      preferred ||
      "unknown";
    const existing = await readSourceCache(row.userId, "GOOGLE_SCHOLAR");
    const prev =
      existing?.payload &&
      typeof existing.payload === "object" &&
      (existing.payload as { source?: string }).source === "GOOGLE_SCHOLAR"
        ? (existing.payload as GoogleScholarPayload)
        : emptyGoogleScholarPayload(externalId, "pending_dom");

    const payload = mergeGoogleScholarDomMetrics(
      { ...prev, externalId, source: "GOOGLE_SCHOLAR" },
      metrics
    );
    await writeSourceCache({
      userId: row.userId,
      source: "GOOGLE_SCHOLAR",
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
        user: preferred,
        metricsSource: "screenshot_dom",
        usersUpdated: written,
        sample: {
          citationsAll: metrics.citationsAll,
          hIndexAll: metrics.hIndexAll,
          i10IndexAll: metrics.i10IndexAll,
          publications: metrics.publications?.length ?? 0,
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
