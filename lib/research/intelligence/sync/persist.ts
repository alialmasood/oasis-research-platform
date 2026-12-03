import { createId } from "@/lib/research/intelligence/sync/id";
import { prisma } from "@/lib/db";
import {
  buildAliasesForCandidate,
  evaluateMergeSafety,
  pickCanonicalAliasKey,
  type WorkAlias,
} from "../aliases";
import {
  buildProviderReportedMetrics,
  calculateLocalSourceMetrics,
  calculateOasisMetrics,
} from "../metrics";
import { buildDataCompletenessReport } from "../completeness";
import { planSnapshots, toSnapshotMetricSet, calendarMonthKey } from "../snapshotPolicy";
import { resolveReviewStatus } from "../decisions";
import type { SourceAdapterResult, AdapterWork } from "../adapters/types";
import type { BibliometricSource, MetricKey, MetricProvenance } from "../types";
import { isApprovedForPublicExtracted } from "../types";
import { assertJobFenceInTx } from "./jobs";
import {
  classifyPublicationType,
  extractCorrectionOfDoi,
} from "../publicationTypes";
import { assessPublicationIntegrity } from "../publicationIntegrity";
import { normalizeDoi } from "../normalize";
import {
  createDoiEnrichmentCache,
  enrichDoisBounded,
} from "../doiEnrichment";
import type { SyncJobObservability } from "./observability";
import { recordDbQuery } from "./observability";
import { resolveOasisDatasetAvailability } from "./datasetAvailability";

function mapSource(source: SourceAdapterResult["source"]): BibliometricSource {
  return source;
}

function mapAvailability(a: SourceAdapterResult["availability"]) {
  return a as
    | "AVAILABLE"
    | "UNAVAILABLE"
    | "ERROR"
    | "RATE_LIMITED"
    | "UNSUPPORTED"
    | "PARTIAL";
}

/**
 * Persist one source result atomically.
 * Fetch must already be done outside any DB transaction.
 */
export async function persistSourceResult(args: {
  userId: string;
  identityEpoch: number;
  jobId: string;
  lockOwnerToken: string;
  result: SourceAdapterResult;
  /** DOI enrichment: attach WorkSource rows without overwriting author sync state/provider metrics */
  worksOnly?: boolean;
}): Promise<{ ok: boolean; reason?: string }> {
  const source = mapSource(args.result.source);
  const isSuccess =
    args.result.availability === "AVAILABLE" ||
    args.result.availability === "PARTIAL";
  const worksOnly = Boolean(args.worksOnly);

  try {
  await prisma.$transaction(async (tx) => {
    // Fence + lockExpiresAt + epoch checked in SAME transaction as writes (no TOCTOU)
    const fenced = await assertJobFenceInTx(tx, {
      jobId: args.jobId,
      lockOwnerToken: args.lockOwnerToken,
      expectedIdentityEpoch: args.identityEpoch,
      userId: args.userId,
    });
    if (!fenced) {
      throw new Error("fenced");
    }

    // Partial/rate-limit/error: update sync state only; never wipe last success metrics/works
    if (!isSuccess && !worksOnly) {
      await tx.researcherSourceSyncState.upsert({
        where: { userId_source: { userId: args.userId, source } },
        create: {
          id: createId(),
          userId: args.userId,
          source,
          availability: mapAvailability(args.result.availability),
          externalAuthorId: args.result.author.externalAuthorId,
          lastAttemptAt: new Date(),
          lastErrorCode: args.result.errorCode,
          sanitizedError: args.result.sanitizedError,
          retryAfter: args.result.retryAfter ? new Date(args.result.retryAfter) : null,
          completeness: args.result.completeness,
          truncationStatus: args.result.truncationStatus,
          identityEpoch: args.identityEpoch,
          updatedAt: new Date(),
        },
        update: {
          availability: mapAvailability(args.result.availability),
          // Keep author id only when adapter still reports one; clear stale/corrupt ids
          externalAuthorId: args.result.author.externalAuthorId,
          lastAttemptAt: new Date(),
          lastErrorCode: args.result.errorCode,
          sanitizedError: args.result.sanitizedError,
          retryAfter: args.result.retryAfter ? new Date(args.result.retryAfter) : null,
          identityEpoch: args.identityEpoch,
          updatedAt: new Date(),
        },
      });
      return;
    }

    if (!worksOnly) {
      const successNoteCode =
        args.result.availability === "PARTIAL" && args.result.errorCode
          ? args.result.errorCode
          : null;
      const successNote =
        args.result.availability === "PARTIAL"
          ? args.result.sanitizedError
          : null;

      await tx.researcherSourceSyncState.upsert({
        where: { userId_source: { userId: args.userId, source } },
        create: {
          id: createId(),
          userId: args.userId,
          source,
          availability: mapAvailability(args.result.availability),
          externalAuthorId: args.result.author.externalAuthorId,
          lastAttemptAt: new Date(),
          lastSuccessfulSyncAt: new Date(),
          lastErrorCode: successNoteCode,
          sanitizedError: successNote,
          retryAfter: null,
          completeness: args.result.completeness,
          truncationStatus: args.result.truncationStatus,
          identityEpoch: args.identityEpoch,
          updatedAt: new Date(),
        },
        update: {
          availability: mapAvailability(args.result.availability),
          externalAuthorId: args.result.author.externalAuthorId,
          lastAttemptAt: new Date(),
          lastSuccessfulSyncAt: new Date(),
          lastErrorCode: successNoteCode,
          sanitizedError: successNote,
          retryAfter: null,
          completeness: args.result.completeness,
          truncationStatus: args.result.truncationStatus,
          identityEpoch: args.identityEpoch,
          updatedAt: new Date(),
        },
      });
    } else {
      // Preserve existing author id / provider completeness; only annotate enrichment
      await tx.researcherSourceSyncState.updateMany({
        where: { userId: args.userId, source },
        data: {
          lastAttemptAt: new Date(),
          sanitizedError: args.result.sanitizedError
            ? `doi_enrichment:${args.result.sanitizedError}`
            : undefined,
          updatedAt: new Date(),
        },
      });
    }

    // Provider-reported metrics (do not replace locally calculated)
    if (!worksOnly && args.result.providerReported) {
      const searchFallback =
        args.result.errorCode === "AUTHOR_RETRIEVAL_UNAUTHORIZED_SEARCH_FALLBACK";
      const reported = buildProviderReportedMetrics({
        source,
        publicationsCount: args.result.providerReported.publicationsCount,
        citationsCount: args.result.providerReported.citationsCount,
        hIndex: args.result.providerReported.hIndex,
        i10Index: args.result.providerReported.i10Index,
        dataCompleteness: args.result.completeness,
        calculationScope: searchFallback
          ? "provider=scopus_search_total_only;h_and_citations_null_author_retrieval_unauthorized"
          : "provider=author_profile",
      });
      for (const prov of Object.values(reported)) {
        if (!prov) continue;
        await upsertMetricValue(tx, args.userId, args.identityEpoch, prov);
      }
    }

    // Upsert works + aliases + per-source citations
    for (const work of args.result.works) {
      await upsertWorkFromAdapter(tx, {
        userId: args.userId,
        identityEpoch: args.identityEpoch,
        source,
        work,
      });
    }

    // Locally calculated metrics from this source's citations only
    const sourceWorks = await tx.researcherExternalWorkSource.findMany({
      where: {
        userId: args.userId,
        source,
        work: { identityEpoch: args.identityEpoch, quarantined: false },
      },
      select: { workId: true, citations: true },
    });

    const local = calculateLocalSourceMetrics({
      source,
      works: sourceWorks.map((w) => ({ id: w.workId, citations: w.citations })),
      datasetAvailability:
        sourceWorks.length === 0 && isSuccess ? "EMPTY_COMPLETE" : "AVAILABLE",
      truncationStatus: args.result.truncationStatus,
    });
    const searchFallback =
      args.result.errorCode === "AUTHOR_RETRIEVAL_UNAUTHORIZED_SEARCH_FALLBACK";
    const tagLocal = (p: MetricProvenance): MetricProvenance =>
      searchFallback
        ? {
            ...p,
            calculationScope: `${p.calculationScope};not_official_provider;scopus_search_fallback;sample=${args.result.retrievedWorksCount ?? args.result.works.length};provider_works=${args.result.providerWorksCount ?? "unknown"}`,
            dataCompleteness:
              p.dataCompleteness === "FULL" ? "PARTIAL" : p.dataCompleteness,
          }
        : p;
    for (const prov of [
      tagLocal(local.publicationsCount),
      tagLocal(local.citationsCount),
      tagLocal(local.hIndex),
      tagLocal(local.i10Index),
    ]) {
      await upsertMetricValue(tx, args.userId, args.identityEpoch, prov);
      await maybeCaptureSnapshots(tx, args.userId, source, prov);
    }
  });
  } catch (err) {
    if (err instanceof Error && err.message === "fenced") {
      return { ok: false, reason: "fenced" };
    }
    throw err;
  }

  return {
    ok: true,
    reason: isSuccess ? undefined : "source_failure_preserved_last_success",
  };
}

async function upsertMetricValue(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  userId: string,
  identityEpoch: number,
  prov: MetricProvenance
) {
  await tx.researcherMetricValue.upsert({
    where: {
      userId_source_metricKey_origin: {
        userId,
        source: prov.source,
        metricKey: prov.metricKey,
        origin: prov.origin,
      },
    },
    create: {
      id: createId(),
      userId,
      source: prov.source,
      metricKey: prov.metricKey,
      origin: prov.origin,
      value: prov.value,
      recordedAt: new Date(prov.recordedAt),
      dataCompleteness: prov.dataCompleteness,
      calculationScope: prov.calculationScope,
      isStale: prov.isStale,
      identityEpoch,
      updatedAt: new Date(),
    },
    update: {
      value: prov.value,
      recordedAt: new Date(prov.recordedAt),
      dataCompleteness: prov.dataCompleteness,
      calculationScope: prov.calculationScope,
      isStale: prov.isStale,
      identityEpoch,
      updatedAt: new Date(),
    },
  });
}

async function maybeCaptureSnapshots(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  userId: string,
  source: BibliometricSource,
  // called per metric; we snapshot aggregated set once via separate pass in finalize
  _prov: MetricProvenance
) {
  void tx;
  void userId;
  void source;
  void _prov;
}

async function findAliasWithWork(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  args: {
    userId: string;
    kind: WorkAlias["kind"];
    value: string;
    workId?: string;
  }
) {
  return tx.researcherWorkIdentityAlias.findFirst({
    where: {
      userId: args.userId,
      kind: args.kind,
      value: args.value,
      ...(args.workId ? { workId: args.workId } : {}),
    },
    include: {
      work: { include: { decision: true, aliases: true } },
    },
  });
}

async function upsertWorkFromAdapter(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  args: {
    userId: string;
    identityEpoch: number;
    source: BibliometricSource;
    work: SourceAdapterResult["works"][number];
  }
) {
  const aliases = buildAliasesForCandidate({
    doi: args.work.doi,
    title: args.work.title,
    year: args.work.year,
    openAlexWorkId: args.work.openAlexWorkId,
    semanticScholarPaperId: args.work.semanticScholarPaperId,
    orcidPutCode: args.work.orcidPutCode,
    scopusEid: args.work.scopusEid,
  });

  // Find existing work by any strong alias
  let workId: string | null = null;
  for (const alias of aliases) {
    if (alias.kind === "TITLE_YEAR_FP") continue; // insufficient alone
    const hit = await tx.researcherWorkIdentityAlias.findFirst({
      where: {
        userId: args.userId,
        kind: alias.kind,
        value: alias.value,
      },
    });
    if (hit) {
      workId = hit.workId;
      break;
    }
  }

  // Fingerprint-only lookup for attaching new strong aliases to same internal work
  // without auto-merging two different works that only share fingerprint
  if (!workId) {
    const fp = aliases.find((a) => a.kind === "TITLE_YEAR_FP");
    if (fp) {
      const fpHits = await tx.researcherWorkIdentityAlias.findMany({
        where: {
          userId: args.userId,
          kind: "TITLE_YEAR_FP",
          value: fp.value,
        },
        include: {
          work: { include: { decision: true, aliases: true } },
        },
      });
      if (fpHits.length === 1) {
        const existing = fpHits[0]!;
        const existingDecision = existing.work.decision?.revokedAt
          ? null
          : existing.work.decision?.decision ?? null;
        // Only attach if no conflicting DOI and existing not rejected-alone conflict
        const safety = evaluateMergeSafety({
          leftWorkId: existing.workId,
          rightWorkId: "incoming",
          leftAliases: existing.work.aliases.map((a) => ({
            kind: a.kind as WorkAlias["kind"],
            value: a.value,
          })),
          rightAliases: aliases,
          leftDecision: existingDecision,
          rightDecision: null,
        });
        // Allow alias enrichment on same fp only when no DOI conflict
        if (
          safety.canMerge ||
          safety.conflict?.reason === "no_strong_alias_fingerprint_insufficient"
        ) {
          const leftDois = existing.work.aliases.filter((a) => a.kind === "DOI");
          const rightDoi = aliases.find((a) => a.kind === "DOI");
          if (
            !rightDoi ||
            leftDois.length === 0 ||
            leftDois.some((d) => d.value === rightDoi.value)
          ) {
            workId = existing.workId;
          }
        }
      }
    }
  }

  const canonical = pickCanonicalAliasKey(aliases);
  const typeClass = classifyPublicationType({
    sourceNative: args.work.publicationType,
    title: args.work.title,
  });
  const correctionOfDoi = typeClass.isCorrectionLike
    ? normalizeDoi(
        extractCorrectionOfDoi({ title: args.work.title }) || null
      )
    : null;
  const incomingRetracted = args.work.providerIsRetracted;
  let storedRetracted: boolean | null = null;
  if (workId) {
    const prior = await tx.researcherExternalWork.findUnique({
      where: { id: workId },
      select: { providerIsRetracted: true, publicationIntegrityNotes: true },
    });
    if (prior?.providerIsRetracted != null) storedRetracted = prior.providerIsRetracted;
  }
  // null must not wipe a known boolean; conflicting booleans → CONFLICTING_EVIDENCE
  const retractionConflict =
    typeof storedRetracted === "boolean" &&
    typeof incomingRetracted === "boolean" &&
    storedRetracted !== incomingRetracted;
  const priorProviderRetracted: boolean | null | undefined = retractionConflict
    ? storedRetracted
    : typeof incomingRetracted === "boolean"
      ? incomingRetracted
      : typeof storedRetracted === "boolean"
        ? storedRetracted
        : incomingRetracted ?? null;
  const integrity = assessPublicationIntegrity({
    title: args.work.title,
    sourceNativeType: args.work.publicationType,
    providerIsRetracted: priorProviderRetracted ?? null,
    relatedCorrectionOfDoi: correctionOfDoi,
    unifiedType: typeClass.unified,
    providerFlagsBySource: retractionConflict
      ? [
          {
            source: "stored",
            isRetracted: storedRetracted as boolean,
          },
          {
            source: args.source,
            isRetracted: incomingRetracted as boolean,
            checkedAt: new Date().toISOString(),
          },
        ]
      : typeof priorProviderRetracted === "boolean"
        ? [
            {
              source: args.source,
              isRetracted: priorProviderRetracted,
              checkedAt: new Date().toISOString(),
            },
          ]
        : undefined,
  });

  if (!workId) {
    workId = createId();
    await tx.researcherExternalWork.create({
      data: {
        id: workId,
        userId: args.userId,
        canonicalAliasKey: `${canonical}:${workId.slice(-6)}`,
        identityEpoch: args.identityEpoch,
        title: args.work.title,
        normalizedTitle: args.work.title.toLowerCase(),
        year: args.work.year,
        yearUnknown: args.work.year == null,
        publicationType: args.work.publicationType,
        publicationTypeUnified: typeClass.unified,
        correctionOfDoi,
        publicationIntegrityStatus: integrity.status,
        publicationIntegrityConfidence: integrity.confidence,
        publicationIntegrityNotes: integrity.notes.join("; "),
        providerIsRetracted:
          typeof priorProviderRetracted === "boolean"
            ? priorProviderRetracted
            : null,
        venue: args.work.venue,
        authors: args.work.authors,
        doi: args.work.doi,
        normalizedDoi: aliases.find((a) => a.kind === "DOI")?.value ?? null,
        isOpenAccess: args.work.isOpenAccess,
        reviewStatus: "NEEDS_REVIEW",
        updatedAt: new Date(),
      },
    });
  } else {
    const existingDecision = await tx.researcherWorkDecision.findUnique({
      where: { workId },
    });
    // Rejected works stay rejected; never auto-unreject
    if (existingDecision && !existingDecision.revokedAt && existingDecision.decision === "REJECTED") {
      // still update source citations/aliases but keep rejected status
    }

    await tx.researcherExternalWork.update({
      where: { id: workId },
      data: {
        title: args.work.title,
        year: args.work.year ?? undefined,
        yearUnknown: args.work.year == null,
        publicationType: args.work.publicationType ?? undefined,
        publicationTypeUnified: typeClass.unified,
        correctionOfDoi: correctionOfDoi ?? undefined,
        publicationIntegrityStatus: integrity.status,
        publicationIntegrityConfidence: integrity.confidence,
        publicationIntegrityNotes: integrity.notes.join("; "),
        // Never let null wipe a known boolean; on conflict keep stored value
        providerIsRetracted: retractionConflict
          ? storedRetracted
          : typeof incomingRetracted === "boolean"
            ? incomingRetracted
            : typeof priorProviderRetracted === "boolean"
              ? priorProviderRetracted
              : undefined,
        venue: args.work.venue ?? undefined,
        authors: args.work.authors.length ? args.work.authors : undefined,
        doi: args.work.doi ?? undefined,
        normalizedDoi: aliases.find((a) => a.kind === "DOI")?.value ?? undefined,
        isOpenAccess: args.work.isOpenAccess ?? undefined,
        identityEpoch: args.identityEpoch,
        updatedAt: new Date(),
      },
    });
  }

  for (const alias of aliases) {
    // TITLE_YEAR_FP is scoped to this workId (not globally unique).
    // Strong aliases are unique per user via partial SQL index (migration 010).
    const existingAlias = await findAliasWithWork(tx, {
      userId: args.userId,
      kind: alias.kind,
      value: alias.value,
      workId: alias.kind === "TITLE_YEAR_FP" ? workId! : undefined,
    });

    if (!existingAlias) {
      await tx.researcherWorkIdentityAlias.create({
        data: {
          id: createId(),
          userId: args.userId,
          workId: workId!,
          kind: alias.kind,
          value: alias.value,
        },
      });
      continue;
    }

    if (existingAlias.workId === workId) continue;

    // Alias owned by another work — only merge when strong+safe; never on fingerprint alone
    const leftDecision = existingAlias.work.decision?.revokedAt
      ? null
      : existingAlias.work.decision?.decision ?? null;
    const rightDecisionRow = await tx.researcherWorkDecision.findUnique({
      where: { workId: workId! },
    });
    const rightDecision = rightDecisionRow?.revokedAt
      ? null
      : rightDecisionRow?.decision ?? null;

    const safety = evaluateMergeSafety({
      leftWorkId: existingAlias.workId,
      rightWorkId: workId!,
      leftAliases: existingAlias.work.aliases.map(
        (a: { kind: string; value: string }) => ({
          kind: a.kind as WorkAlias["kind"],
          value: a.value,
        })
      ),
      rightAliases: aliases,
      leftDecision,
      rightDecision,
    });

    if (!safety.canMerge) {
      await tx.researcherExternalWork.update({
        where: { id: workId! },
        data: { reviewStatus: "NEEDS_REVIEW", updatedAt: new Date() },
      });
      continue;
    }

    // Merge into existingAlias.workId (survivor); move decision if needed
    const survivorId: string = existingAlias.workId;
    const loserId: string = workId!;
    if (survivorId !== loserId) {
      await tx.researcherExternalWorkSource.updateMany({
        where: { workId: loserId },
        data: { workId: survivorId },
      });
      await tx.researcherWorkIdentityAlias.updateMany({
        where: { workId: loserId },
        data: { workId: survivorId },
      });
      const loserDecision = await tx.researcherWorkDecision.findUnique({
        where: { workId: loserId },
      });
      const survivorDecision = await tx.researcherWorkDecision.findUnique({
        where: { workId: survivorId },
      });
      if (loserDecision && !survivorDecision) {
        await tx.researcherWorkDecision.update({
          where: { workId: loserId },
          data: { workId: survivorId, updatedAt: new Date() },
        });
      }
      await tx.researcherExternalWork.delete({ where: { id: loserId } }).catch(() => undefined);
      workId = survivorId;
    }
  }

  // Apply persistent decision → reviewStatus
  const decision = await tx.researcherWorkDecision.findUnique({ where: { workId: workId! } });
  const reviewStatus = resolveReviewStatus({
    autoStatus: "AUTO_ACCEPTED",
    decision: decision
      ? {
          stableWorkKey: workId!,
          decision: decision.decision,
          decidedAt: decision.decidedAt.toISOString(),
          revokedAt: decision.revokedAt?.toISOString() ?? null,
        }
      : null,
  });
  // Default new works without decision stay NEEDS_REVIEW unless auto rules later
  const status = decision && !decision.revokedAt ? reviewStatus : "NEEDS_REVIEW";
  // If AUTO from resolve with no decision — keep NEEDS_REVIEW for new
  const finalStatus =
    decision && !decision.revokedAt
      ? reviewStatus
      : status === "AUTO_ACCEPTED"
        ? "NEEDS_REVIEW"
        : status;

  await tx.researcherExternalWork.update({
    where: { id: workId! },
    data: { reviewStatus: decision ? finalStatus : "NEEDS_REVIEW" },
  });

  await tx.researcherExternalWorkSource.upsert({
    where: {
      workId_source: { workId: workId!, source: args.source },
    },
    create: {
      id: createId(),
      workId: workId!,
      userId: args.userId,
      source: args.source,
      externalWorkId:
        args.work.openAlexWorkId ||
        args.work.semanticScholarPaperId ||
        args.work.orcidPutCode ||
        args.work.scopusEid ||
        null,
      citations: args.work.citations,
      url: args.work.url,
      lastSeenAt: new Date(),
      updatedAt: new Date(),
    },
    update: {
      citations: args.work.citations,
      url: args.work.url ?? undefined,
      externalWorkId:
        args.work.openAlexWorkId ||
        args.work.semanticScholarPaperId ||
        args.work.orcidPutCode ||
        args.work.scopusEid ||
        undefined,
      lastSeenAt: new Date(),
      updatedAt: new Date(),
      userId: args.userId,
    },
  });
}

export async function finalizeResearcherSync(args: {
  userId: string;
  identityEpoch: number;
  jobId: string;
  lockOwnerToken: string;
  updateDisplayedExtractedCount: boolean;
}): Promise<boolean> {
  try {
  await prisma.$transaction(async (tx) => {
    const fenced = await assertJobFenceInTx(tx, {
      jobId: args.jobId,
      lockOwnerToken: args.lockOwnerToken,
      expectedIdentityEpoch: args.identityEpoch,
      userId: args.userId,
    });
    if (!fenced) throw new Error("fenced");

    const works = await tx.researcherExternalWork.findMany({
      where: {
        userId: args.userId,
        identityEpoch: args.identityEpoch,
        quarantined: false,
      },
      include: { sources: true },
    });

    const sourceStates = await tx.researcherSourceSyncState.findMany({
      where: {
        userId: args.userId,
        identityEpoch: args.identityEpoch,
      },
      select: { source: true, availability: true, identityEpoch: true },
    });
    const datasetAvailability = resolveOasisDatasetAvailability({
      workCount: works.length,
      sourceStates,
      identityEpoch: args.identityEpoch,
    });

    // Oasis Calculated from OpenAlex citations — preview (discovered) vs approved
    const oaMap = new Map<string, number | null>();
    for (const w of works) {
      const oa = w.sources.find((s) => s.source === "OPENALEX");
      oaMap.set(w.id, oa ? oa.citations : null);
    }
    const acceptedWorks = works.filter((w) =>
      isApprovedForPublicExtracted(w.reviewStatus)
    );
    const verificationIncomplete =
      works.some((w) => w.reviewStatus === "NEEDS_REVIEW") &&
      acceptedWorks.length === 0;

    const oasisPreview = calculateOasisMetrics({
      uniqueWorks: works.map((w) => ({
        id: w.id,
        citations: oaMap.get(w.id) ?? null,
      })),
      openAlexCitationsByWorkId: oaMap,
      truncationStatus: "NOT_TRUNCATED",
      datasetAvailability,
    });
    const tagPreview = (p: MetricProvenance): MetricProvenance => ({
      ...p,
      calculationScope: `${p.calculationScope};audience=preview;discovered=${works.length};accepted=${acceptedWorks.length};verificationIncomplete=${verificationIncomplete}`,
    });

    // Persist preview only under OASIS LOCALLY_CALCULATED.
    // Approved Oasis metrics are computed at read-time from accepted works (never fake final zeros).
    for (const prov of [
      tagPreview(oasisPreview.publicationsCount),
      tagPreview(oasisPreview.citationsCount),
      tagPreview(oasisPreview.hIndex),
      tagPreview(oasisPreview.i10Index),
    ]) {
      await upsertMetricValue(tx, args.userId, args.identityEpoch, prov);
    }

    await captureSourceSnapshotBundle(tx, args.userId, "OASIS_CALCULATED", {
      PUBLICATIONS_COUNT: tagPreview(oasisPreview.publicationsCount),
      CITATIONS_COUNT: tagPreview(oasisPreview.citationsCount),
      H_INDEX: tagPreview(oasisPreview.hIndex),
      I10_INDEX: tagPreview(oasisPreview.i10Index),
    });

    const completeness = buildDataCompletenessReport({
      truncationStatus: "NOT_TRUNCATED",
      works: works.map((w) => ({
        reviewStatus: w.reviewStatus,
        hasExternalSource: w.sources.some((s) => s.source !== "ORCID" || true),
        referenceCitations:
          w.sources.find((s) => s.source === "OPENALEX")?.citations ?? null,
      })),
    });

    const accepted = acceptedWorks.filter((w) => w.sources.length > 0);

    await tx.researcherBibliometricProfile.upsert({
      where: { userId: args.userId },
      create: {
        id: createId(),
        userId: args.userId,
        identityEpoch: args.identityEpoch,
        institutionalEvaluationSource: "SCOPUS",
        syncStatus: "SUCCEEDED",
        lastSuccessAt: new Date(),
        lastAttemptAt: new Date(),
        extractedWorksCount: completeness.extractedWorksCount,
        acceptedWorksCount: completeness.acceptedWorksCount,
        needsReviewCount: completeness.needsReviewCount,
        rejectedWorksCount: completeness.rejectedWorksCount,
        knownCitationsCount: completeness.knownCitationsCount,
        unknownCitationsCount: completeness.unknownCitationsCount,
        citationCoveragePercent: completeness.citationCoveragePercent,
        truncationStatus: completeness.truncationStatus,
        updatedAt: new Date(),
      },
      update: {
        syncStatus: "SUCCEEDED",
        lastSuccessAt: new Date(),
        lastAttemptAt: new Date(),
        lastError: null,
        extractedWorksCount: completeness.extractedWorksCount,
        acceptedWorksCount: completeness.acceptedWorksCount,
        needsReviewCount: completeness.needsReviewCount,
        rejectedWorksCount: completeness.rejectedWorksCount,
        knownCitationsCount: completeness.knownCitationsCount,
        unknownCitationsCount: completeness.unknownCitationsCount,
        citationCoveragePercent: completeness.citationCoveragePercent,
        truncationStatus: completeness.truncationStatus,
        displayIsStale: false,
        updatedAt: new Date(),
      },
    });

    await tx.researcherDataCompletenessSnapshot.create({
      data: {
        id: createId(),
        userId: args.userId,
        capturedAt: new Date(),
        identityEpoch: args.identityEpoch,
        extractedWorksCount: completeness.extractedWorksCount,
        acceptedWorksCount: completeness.acceptedWorksCount,
        needsReviewCount: completeness.needsReviewCount,
        rejectedWorksCount: completeness.rejectedWorksCount,
        knownCitationsCount: completeness.knownCitationsCount,
        unknownCitationsCount: completeness.unknownCitationsCount,
        citationCoveragePercent: completeness.citationCoveragePercent,
        truncationStatus: completeness.truncationStatus,
      },
    });

    if (args.updateDisplayedExtractedCount) {
      await tx.researcherLinks.upsert({
        where: { userId: args.userId },
        create: {
          id: createId(),
          userId: args.userId,
          extractedCount: accepted.length,
          extractedCountedAt: new Date(),
        },
        update: {
          extractedCount: accepted.length,
          extractedCountedAt: new Date(),
        },
      });
    }
  });
  } catch (err) {
    if (err instanceof Error && err.message === "fenced") return false;
    throw err;
  }
  return true;
}

/**
 * After source adapters finish: fill missing OPENALEX / SEMANTIC_SCHOLAR WorkSource
 * rows via DOI lookup. Never copies Scopus citations into OpenAlex.
 */
export async function enrichWorksByDoi(args: {
  userId: string;
  identityEpoch: number;
  jobId: string;
  lockOwnerToken: string;
  obs?: SyncJobObservability;
  concurrency?: number;
}): Promise<{
  ok: boolean;
  enriched: number;
  dois: string[];
  incomplete?: boolean;
  rateLimited?: boolean;
}> {
  const works = await prisma.researcherExternalWork.findMany({
    where: {
      userId: args.userId,
      identityEpoch: args.identityEpoch,
      quarantined: false,
      normalizedDoi: { not: null },
    },
    include: { sources: true },
  });
  if (args.obs) recordDbQuery(args.obs, 1);

  const needEnrich = works.filter((w) => {
    const hasOA = w.sources.some((s) => s.source === "OPENALEX");
    const hasS2 = w.sources.some((s) => s.source === "SEMANTIC_SCHOLAR");
    return Boolean(w.normalizedDoi) && (!hasOA || !hasS2);
  });

  const cache = createDoiEnrichmentCache();
  const results = await enrichDoisBounded({
    dois: needEnrich.map((w) => w.normalizedDoi!),
    cache,
    obs: args.obs,
    concurrency: args.concurrency ?? 3,
  });

  let enriched = 0;
  for (const w of needEnrich) {
    const doi = w.normalizedDoi!;
    const hit = results.find((r) => r.doi === doi) ?? cache.get(doi);
    if (!hit) continue;

    const hasOA = w.sources.some((s) => s.source === "OPENALEX");
    const hasS2 = w.sources.some((s) => s.source === "SEMANTIC_SCHOLAR");

    if (!hasOA && hit.openAlex) {
      const r = await persistSourceResult({
        userId: args.userId,
        identityEpoch: args.identityEpoch,
        jobId: args.jobId,
        lockOwnerToken: args.lockOwnerToken,
        worksOnly: true,
        result: {
          source: "OPENALEX",
          availability: "PARTIAL",
          author: {
            externalAuthorId: null,
            displayName: null,
            orcid: null,
            source: "OPENALEX",
          },
          providerReported: null,
          works: [hit.openAlex],
          truncationStatus: "NOT_TRUNCATED",
          completeness: "PARTIAL",
          listCompleteness: "PARTIAL",
          errorCode: "DOI_ENRICHMENT",
          sanitizedError: "OpenAlex work attached via DOI enrichment",
          retryAfter: null,
          fetchedAt: new Date().toISOString(),
        },
      });
      if (r.ok) enriched += 1;
    }

    if (!hasS2 && hit.semanticScholar) {
      const r = await persistSourceResult({
        userId: args.userId,
        identityEpoch: args.identityEpoch,
        jobId: args.jobId,
        lockOwnerToken: args.lockOwnerToken,
        worksOnly: true,
        result: {
          source: "SEMANTIC_SCHOLAR",
          availability: "PARTIAL",
          author: {
            externalAuthorId: null,
            displayName: null,
            orcid: null,
            source: "SEMANTIC_SCHOLAR",
          },
          providerReported: null,
          works: [hit.semanticScholar as AdapterWork],
          truncationStatus: "NOT_TRUNCATED",
          completeness: "PARTIAL",
          listCompleteness: "PARTIAL",
          errorCode: "DOI_ENRICHMENT",
          sanitizedError: "Semantic Scholar work attached via DOI enrichment",
          retryAfter: null,
          fetchedAt: new Date().toISOString(),
        },
      });
      if (r.ok) enriched += 1;
    }
  }

  // Do not mark enrichment complete when rate-limited mid-pass (durable retry).
  // NOT_FOUND / empty provider hits are complete attempts for that DOI+provider.
  const rateLimited = results.some((r) =>
    r.errors.some((e) => /RATE_LIMITED/i.test(e))
  );
  const allAttempted = needEnrich.every((w) =>
    cache.has(w.normalizedDoi!)
  );
  const incomplete = rateLimited || !allAttempted;

  return {
    ok: !incomplete,
    enriched,
    dois: needEnrich.map((w) => w.normalizedDoi!).filter(Boolean) as string[],
    incomplete,
    rateLimited,
  };
}

async function captureSourceSnapshotBundle(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  userId: string,
  source: BibliometricSource,
  metrics: Partial<Record<MetricKey, MetricProvenance>>
) {
  const next = toSnapshotMetricSet(metrics);
  const last = await tx.researcherSourceMetricSnapshot.findFirst({
    where: { userId, source },
    orderBy: { capturedAt: "desc" },
  });
  const previous = last
    ? {
        PUBLICATIONS_COUNT: {
          value: last.publicationsCount,
          origin: "n/a",
          completeness: String(last.completeness),
        },
        CITATIONS_COUNT: {
          value: last.citationsCount,
          origin: "n/a",
          completeness: String(last.completeness),
        },
        H_INDEX: {
          value: last.hIndex,
          origin: "n/a",
          completeness: String(last.completeness),
        },
        I10_INDEX: {
          value: last.i10Index,
          origin: "n/a",
          completeness: String(last.completeness),
        },
      }
    : null;

  const monthKey = calendarMonthKey(new Date());
  const existingMonthly = await tx.researcherSourceMetricSnapshot.findMany({
    where: { userId, source, captureReason: "MONTHLY" },
    select: { capturedAt: true },
  });
  const monthlyKeys = existingMonthly.map((s) => calendarMonthKey(s.capturedAt));
  const plan = planSnapshots({
    previous,
    next,
    source,
    now: new Date(),
    existingMonthlyKeysForSource: monthlyKeys,
  });

  for (const reason of plan.reasons) {
    if (reason === "MONTHLY" && monthlyKeys.includes(monthKey)) continue;
    await tx.researcherSourceMetricSnapshot.create({
      data: {
        id: createId(),
        userId,
        source,
        capturedAt: new Date(),
        captureReason: reason,
        publicationsCount: metrics.PUBLICATIONS_COUNT?.value ?? null,
        citationsCount: metrics.CITATIONS_COUNT?.value ?? null,
        hIndex: metrics.H_INDEX?.value ?? null,
        i10Index: metrics.I10_INDEX?.value ?? null,
        metricProvenance: next,
        completeness: metrics.H_INDEX?.dataCompleteness ?? "UNKNOWN",
        truncationStatus: "NOT_TRUNCATED",
        identityEpoch: 1,
      },
    });
  }
}
