/**
 * One-shot: run Scopus Preview OCR (or reuse last pipeline JSON) and write
 * Citations / Documents / h-index into ResearcherSourceProfileCache for the
 * researcher whose links.scopus matches the authorId.
 *
 * Usage:
 *   tsx scripts/apply-scopus-ocr-metrics.ts --authorId 59389323400
 *   tsx scripts/apply-scopus-ocr-metrics.ts --authorId 59389323400 --from-pipeline
 *   tsx scripts/apply-scopus-ocr-metrics.ts --authorId 59389323400 --citations 6 --documents 2 --hIndex 1
 */
import "dotenv/config";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/db";
import { extractScopusAuthorId } from "@/lib/research/externalProfileMetrics";
import { getScopusScreenshotOcrTtlMs } from "@/lib/research/sourceProfiles/flags";
import {
  readSourceCache,
  writeSourceCache,
} from "@/lib/research/sourceProfiles/cache";
import {
  mergeScreenshotOcrMetrics,
  parseScopusOcrMetrics,
  runScopusScreenshotOcr,
  type ScopusOcrMetrics,
} from "@/lib/research/sourceProfiles/scopusScreenshotOcr";
import { fetchScopusSource } from "@/lib/research/sourceProfiles/clients/scopus";
import type { ScopusPayload } from "@/lib/research/sourceProfiles/types";

function profileUrl(id: string) {
  return `https://www.scopus.com/authid/detail.uri?authorId=${encodeURIComponent(id)}`;
}

function unavailable(reason: string) {
  return { value: null, available: false as const, reason };
}

function parseArgs(argv: string[]) {
  const out: {
    authorId: string | null;
    fromPipeline: boolean;
    citations: number | null;
    documents: number | null;
    hIndex: number | null;
    citingDocuments: number | null;
  } = {
    authorId: null,
    fromPipeline: false,
    citations: null,
    documents: null,
    hIndex: null,
    citingDocuments: null,
  };
  for (let i = 2; i < argv.length; i += 1) {
    if (argv[i] === "--authorId") out.authorId = argv[++i] ?? null;
    if (argv[i] === "--from-pipeline") out.fromPipeline = true;
    if (argv[i] === "--citations") out.citations = Number(argv[++i]);
    if (argv[i] === "--documents") out.documents = Number(argv[++i]);
    if (argv[i] === "--hIndex") out.hIndex = Number(argv[++i]);
    if (argv[i] === "--citingDocuments")
      out.citingDocuments = Number(argv[++i]);
  }
  return out;
}

async function loadFromPipelineFile(): Promise<ScopusOcrMetrics | null> {
  const file = path.join(
    process.cwd(),
    "scripts",
    "poc-scopus-screenshot-ocr",
    "output",
    "pipeline-result.json"
  );
  try {
    const raw = JSON.parse(await readFile(file, "utf8")) as unknown;
    return parseScopusOcrMetrics(raw);
  } catch {
    return null;
  }
}

function emptyPayload(authorId: string): ScopusPayload {
  return {
    source: "SCOPUS",
    externalId: authorId,
    profileUrl: profileUrl(authorId),
    displayName: null,
    citationsCount: unavailable("pending_ocr"),
    citingDocumentsCount: unavailable("not_in_ocr"),
    documentsCount: unavailable("pending_ocr"),
    hIndex: unavailable("pending_ocr"),
    metricsSource: "unavailable",
    documents: [],
    documentsTotalReported: null,
    documentsRetrieved: 0,
    documentsTruncated: false,
    documentsError: null,
    notes: [],
  };
}

async function main() {
  const args = parseArgs(process.argv);
  const authorId = (args.authorId || "59389323400").trim();

  let metrics: ScopusOcrMetrics | null = null;
  if (
    args.citations != null &&
    args.documents != null &&
    args.hIndex != null &&
    [args.citations, args.documents, args.hIndex].every((n) =>
      Number.isFinite(n)
    )
  ) {
    metrics = {
      citations: args.citations,
      documents: args.documents,
      hIndex: args.hIndex,
      citingDocuments: Number.isFinite(args.citingDocuments as number)
        ? args.citingDocuments
        : null,
    };
  } else if (args.fromPipeline) {
    metrics = await loadFromPipelineFile();
  } else {
    console.error("[apply] running live OCR pipeline…");
    metrics = await runScopusScreenshotOcr(authorId);
    if (!metrics) {
      console.error("[apply] live OCR failed — trying last pipeline-result.json");
      metrics = await loadFromPipelineFile();
    }
  }

  if (!metrics) {
    console.error(
      JSON.stringify({ ok: false, error: "no_ocr_metrics" }, null, 2)
    );
    process.exit(1);
  }

  const links = await prisma.researcherLinks.findMany({
    select: { userId: true, scopus: true },
  });
  const matches = links.filter(
    (row) => extractScopusAuthorId(row.scopus) === authorId
  );

  if (!matches.length) {
    console.error(
      JSON.stringify(
        {
          ok: false,
          error: "no_user_with_scopus_author_id",
          authorId,
          hint: "أضف رابط Scopus في /researcher/links أولاً",
        },
        null,
        2
      )
    );
    process.exit(1);
  }

  const now = new Date();
  const ttl = getScopusScreenshotOcrTtlMs();
  const written: string[] = [];

  // Prefer API document list (Search) + OCR metrics overlay.
  let basePayload: ScopusPayload = emptyPayload(authorId);
  try {
    const api = await fetchScopusSource(authorId);
    if (api.payload?.source === "SCOPUS") {
      basePayload = api.payload;
    }
  } catch {
    // keep empty / cache base
  }

  for (const row of matches) {
    const existing = await readSourceCache(row.userId, "SCOPUS");
    const prev =
      existing?.payload &&
      typeof existing.payload === "object" &&
      (existing.payload as { source?: string }).source === "SCOPUS" &&
      existing.externalId === authorId
        ? (existing.payload as ScopusPayload)
        : basePayload;

    const seed =
      basePayload.documents.length > 0
        ? {
            ...prev,
            documents: basePayload.documents,
            documentsTotalReported: basePayload.documentsTotalReported,
            documentsRetrieved: basePayload.documentsRetrieved,
            documentsTruncated: basePayload.documentsTruncated,
            documentsError: basePayload.documentsError,
            displayName: basePayload.displayName ?? prev.displayName,
            notes: Array.from(
              new Set([...(prev.notes || []), ...(basePayload.notes || [])])
            ),
          }
        : prev;

    const payload = mergeScreenshotOcrMetrics(seed, metrics);
    await writeSourceCache({
      userId: row.userId,
      source: "SCOPUS",
      externalId: authorId,
      status: "READY",
      payload,
      errorCode: null,
      errorMessage: null,
      fetchedAt: now,
      expiresAt: new Date(now.getTime() + ttl),
      lockOwnerToken: "",
    });
    written.push(row.userId);
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        authorId,
        metrics: {
          citations: metrics.citations,
          documents: metrics.documents,
          hIndex: metrics.hIndex,
        },
        metricsSource: "screenshot_ocr",
        usersUpdated: written,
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
