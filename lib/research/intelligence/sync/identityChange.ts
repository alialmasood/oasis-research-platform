import { prisma } from "@/lib/db";
import { parseAndValidateOrcid } from "../orcid";
import { planIdentityEpochTransition } from "../identity";
import { cancelObsoleteJobsForEpoch } from "./jobs";
import { createId } from "./id";

/**
 * Apply ORCID / Scopus Author ID change safely.
 */
export async function applyIdentityBindingChange(args: {
  userId: string;
  nextOrcid?: string | null;
  nextScopusAuthorId?: string | null;
}): Promise<{ changed: boolean; previousEpoch: number; nextEpoch: number }> {
  const profile = await prisma.researcherBibliometricProfile.upsert({
    where: { userId: args.userId },
    create: {
      id: createId(),
      userId: args.userId,
      institutionalEvaluationSource: "SCOPUS",
      updatedAt: new Date(),
    },
    update: {},
  });

  const prevOrcid = profile.activeOrcid;
  const prevScopus = profile.activeScopusAuthorId;
  const nextOrcidParsed = args.nextOrcid
    ? parseAndValidateOrcid(args.nextOrcid)
    : null;
  const nextOrcid =
    nextOrcidParsed?.ok ? nextOrcidParsed.formatted : args.nextOrcid ?? null;
  const nextScopus = args.nextScopusAuthorId?.trim() || null;

  const transition = planIdentityEpochTransition({
    currentEpoch: profile.identityEpoch,
    previousOrcid: prevOrcid,
    nextOrcid,
    previousScopusAuthorId: prevScopus,
    nextScopusAuthorId: nextScopus,
  });

  if (!transition) {
    return {
      changed: false,
      previousEpoch: profile.identityEpoch,
      nextEpoch: profile.identityEpoch,
    };
  }

  await prisma.$transaction(async (tx) => {
    // Supersede previous active bindings
    await tx.researcherIdentityBinding.updateMany({
      where: { userId: args.userId, status: "ACTIVE" },
      data: {
        status: "SUPERSEDED",
        validTo: new Date(),
        updatedAt: new Date(),
      },
    });

    if (nextOrcid) {
      const checksumValid = parseAndValidateOrcid(nextOrcid).checksumValid;
      await tx.researcherIdentityBinding.create({
        data: {
          id: createId(),
          userId: args.userId,
          kind: "ORCID",
          value: nextOrcid,
          status: "ACTIVE",
          checksumValid,
          identityEpoch: transition.nextEpoch,
          updatedAt: new Date(),
        },
      });
    }

    if (nextScopus) {
      await tx.researcherIdentityBinding.create({
        data: {
          id: createId(),
          userId: args.userId,
          kind: "SCOPUS_AUTHOR_ID",
          value: nextScopus,
          status: "ACTIVE",
          identityEpoch: transition.nextEpoch,
          updatedAt: new Date(),
        },
      });
    }

    // Quarantine previous-epoch works (do not publish under new identity)
    await tx.researcherExternalWork.updateMany({
      where: {
        userId: args.userId,
        identityEpoch: transition.previousEpoch,
      },
      data: {
        quarantined: true,
        updatedAt: new Date(),
      },
    });

    // Mark previous metrics stale
    await tx.researcherMetricValue.updateMany({
      where: {
        userId: args.userId,
        identityEpoch: transition.previousEpoch,
      },
      data: { isStale: true, updatedAt: new Date() },
    });

    // Preserve historical snapshots; capture identity-change snapshot marker
    await tx.researcherSourceMetricSnapshot.create({
      data: {
        id: createId(),
        userId: args.userId,
        source: "OASIS_CALCULATED",
        capturedAt: new Date(),
        captureReason: "IDENTITY_CHANGE",
        publicationsCount: null,
        citationsCount: null,
        hIndex: null,
        i10Index: null,
        metricProvenance: {
          reason: transition.reason,
          previousEpoch: transition.previousEpoch,
          nextEpoch: transition.nextEpoch,
        },
        completeness: "UNKNOWN",
        truncationStatus: "UNKNOWN",
        identityEpoch: transition.previousEpoch,
      },
    });

    await tx.researcherBibliometricProfile.update({
      where: { userId: args.userId },
      data: {
        identityEpoch: transition.nextEpoch,
        activeOrcid: nextOrcid,
        activeScopusAuthorId: nextScopus,
        displayIsStale: true,
        syncStatus: "PENDING",
        updatedAt: new Date(),
      },
    });
  });

  await cancelObsoleteJobsForEpoch({
    userId: args.userId,
    obsoleteBeforeEpoch: transition.previousEpoch,
  });

  return {
    changed: true,
    previousEpoch: transition.previousEpoch,
    nextEpoch: transition.nextEpoch,
  };
}
