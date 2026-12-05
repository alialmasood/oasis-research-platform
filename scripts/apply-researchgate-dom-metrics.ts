/**
 * Apply ResearchGate header metrics into source cache.
 *
 *   tsx scripts/apply-researchgate-dom-metrics.ts --profile Ali-Almasood-2 --from-pipeline
 *   tsx scripts/apply-researchgate-dom-metrics.ts --userId cml489… --from-pipeline
 */
import "dotenv/config";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/db";
import { extractResearchGateProfileSlug } from "@/lib/research/externalProfileMetrics";
import { getResearchGateScreenshotTtlMs } from "@/lib/research/sourceProfiles/flags";
import {
  readSourceCache,
  writeSourceCache,
} from "@/lib/research/sourceProfiles/cache";
import {
  emptyResearchGatePayload,
  mergeResearchGateDomMetrics,
  runResearchGateScreenshotDom,
  type ResearchGateDomMetrics,
} from "@/lib/research/sourceProfiles/researchGateScreenshot";
import type { ResearchGatePayload } from "@/lib/research/sourceProfiles/types";

function parseArgs(argv: string[]) {
  const out = {
    profile: null as string | null,
    userId: null as string | null,
    fromPipeline: false,
    fromTxt: null as string | null,
  };
  for (let i = 2; i < argv.length; i += 1) {
    if (argv[i] === "--profile") out.profile = argv[++i] ?? null;
    if (argv[i] === "--userId") out.userId = argv[++i] ?? null;
    if (argv[i] === "--from-pipeline") out.fromPipeline = true;
    if (argv[i] === "--from-txt") out.fromTxt = argv[++i] ?? null;
  }
  return out;
}

async function loadFromPipeline(): Promise<{
  metrics: ResearchGateDomMetrics;
  profile: string | null;
} | null> {
  const file = path.join(
    process.cwd(),
    "scripts",
    "poc-researchgate-screenshot",
    "output",
    "pipeline-result.json"
  );
  try {
    const raw = JSON.parse(await readFile(file, "utf8")) as {
      ok?: boolean;
      profile?: string;
      metrics?: ResearchGateDomMetrics;
    };
    if (raw.ok !== true || !raw.metrics) return null;
    return {
      metrics: raw.metrics,
      profile: extractResearchGateProfileSlug(raw.profile ?? null),
    };
  } catch {
    return null;
  }
}

async function loadFromTxt(txtPath: string): Promise<ResearchGateDomMetrics | null> {
  const { parseResearchGateProfileText } = await import(
    "@/lib/research/sourceProfiles/researchGateTextParse"
  );
  const raw = await readFile(path.resolve(txtPath), "utf8");
  const parsed = parseResearchGateProfileText(raw);
  if (!parsed) return null;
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

async function main() {
  const args = parseArgs(process.argv);
  let metrics: ResearchGateDomMetrics | null = null;
  let pipelineProfile: string | null = null;

  if (args.fromTxt) {
    console.error("[apply-rg] parsing TXT…", args.fromTxt);
    metrics = await loadFromTxt(args.fromTxt);
  } else if (args.fromPipeline) {
    const loaded = await loadFromPipeline();
    metrics = loaded?.metrics ?? null;
    pipelineProfile = loaded?.profile ?? null;
  } else {
    const id =
      extractResearchGateProfileSlug(args.profile) ||
      pipelineProfile ||
      "Ali-Almasood-2";
    console.error("[apply-rg] running live capture…");
    metrics = await runResearchGateScreenshotDom(id);
    if (!metrics) {
      const loaded = await loadFromPipeline();
      metrics = loaded?.metrics ?? null;
      pipelineProfile = loaded?.profile ?? null;
    }
  }

  if (!metrics) {
    console.error(JSON.stringify({ ok: false, error: "no_rg_metrics" }));
    process.exit(1);
  }

  const preferred =
    extractResearchGateProfileSlug(args.profile) || pipelineProfile;

  const links = await prisma.researcherLinks.findMany({
    select: { userId: true, researchGate: true },
  });

  let matches = links.filter((row) => {
    if (args.userId && row.userId !== args.userId) return false;
    const slug = extractResearchGateProfileSlug(row.researchGate);
    if (!slug) return false;
    if (!preferred) return Boolean(args.userId);
    return slug.toLowerCase() === preferred.toLowerCase();
  });

  if (!matches.length && args.userId) {
    matches = links.filter(
      (row) =>
        row.userId === args.userId &&
        Boolean(extractResearchGateProfileSlug(row.researchGate))
    );
  }
  if (!matches.length && preferred && !args.userId) {
    const withRg = links.filter((row) =>
      Boolean(extractResearchGateProfileSlug(row.researchGate))
    );
    if (withRg.length === 1) matches = withRg;
  }

  if (!matches.length) {
    console.error(
      JSON.stringify({
        ok: false,
        error: "no_user_with_rg_profile",
        profile: preferred,
        userId: args.userId,
      })
    );
    process.exit(1);
  }

  const now = new Date();
  const ttl = getResearchGateScreenshotTtlMs();
  const written: Array<{ userId: string; externalId: string }> = [];

  for (const row of matches) {
    const externalId =
      extractResearchGateProfileSlug(row.researchGate) ||
      preferred ||
      "unknown";
    const existing = await readSourceCache(row.userId, "RESEARCHGATE");
    const prev =
      existing?.payload &&
      typeof existing.payload === "object" &&
      (existing.payload as { source?: string }).source === "RESEARCHGATE"
        ? (existing.payload as ResearchGatePayload)
        : emptyResearchGatePayload(externalId, "pending_dom");

    const payload = mergeResearchGateDomMetrics(
      { ...prev, externalId, source: "RESEARCHGATE" },
      metrics
    );
    await writeSourceCache({
      userId: row.userId,
      source: "RESEARCHGATE",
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
        profile: preferred,
        metricsSource: "screenshot_dom",
        usersUpdated: written,
        sample: {
          researchInterestScore: metrics.researchInterestScore,
          citations: metrics.citations,
          hIndex: metrics.hIndex,
          researchItemsCount: metrics.researchItemsCount,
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
