import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { buildAnnualAnalytics } from "./annual";
import { buildDataCompletenessReport } from "./completeness";
import {
  citationsForSource,
  dedupeExternalWorks,
} from "./dedupe";
import {
  resolveReviewStatus,
  revokeDecision,
  upsertDecision,
  mergeDecisionsPreserving,
} from "./decisions";
import { resolveStableDisplaySource } from "./displaySource";
import {
  assessAuthorIdentity,
  assessWorkAuthorship,
  planIdentityEpochTransition,
} from "./identity";
import {
  assertMatchedResearchOwnership,
  manualResearchRemainsIntactOnExternalReject,
} from "./matchedResearch";
import {
  buildProviderReportedMetrics,
  calculateLocalSourceMetrics,
  calculateOasisMetrics,
  classicHIndex,
  computeI10Index,
} from "./metrics";
import { parseAndValidateOrcid, isValidOrcidChecksum } from "./orcid";
import {
  metricsMeaningfullyChanged,
  planSnapshots,
  toSnapshotMetricSet,
  calendarMonthKey,
} from "./snapshotPolicy";
import { buildStableWorkKey } from "./stableWorkKey";
import {
  countsTowardExtractedTotal,
  isApprovedForPublicExtracted,
} from "./types";

describe("ORCID checksum", () => {
  it("accepts a known-valid ORCID", () => {
    // 0000-0002-1825-0097 is a documented example ORCID iD
    assert.equal(isValidOrcidChecksum("0000-0002-1825-0097"), true);
    assert.equal(parseAndValidateOrcid("0000-0002-1825-0097").ok, true);
  });

  it("rejects invalid checksum with valid pattern", () => {
    const parsed = parseAndValidateOrcid("0000-0002-1825-009X");
    assert.equal(parsed.patternValid, true);
    assert.equal(parsed.checksumValid, false);
    assert.equal(parsed.ok, false);
    assert.equal(parsed.reason, "invalid_checksum");
  });
});

describe("H-Index and i10", () => {
  it("computes classic H-Index", () => {
    assert.equal(classicHIndex([10, 9, 8, 7, 6]), 5);
    assert.equal(classicHIndex([3, 2, 1]), 2);
    assert.equal(classicHIndex([]), 0);
  });

  it("respects i10 boundaries", () => {
    assert.equal(computeI10Index([10, 9, 10]), 2);
    assert.equal(computeI10Index([9, 9, 9]), 0);
  });
});

describe("Local metrics null/zero/completeness", () => {
  it("EMPTY_COMPLETE yields zeros with FULL completeness", () => {
    const r = calculateLocalSourceMetrics({
      source: "OPENALEX",
      works: [],
      datasetAvailability: "EMPTY_COMPLETE",
      truncationStatus: "NOT_TRUNCATED",
    });
    assert.equal(r.hIndex.value, 0);
    assert.equal(r.citationsCount.value, 0);
    assert.equal(r.hIndex.dataCompleteness, "FULL");
  });

  it("UNAVAILABLE yields nulls not zeros", () => {
    const r = calculateLocalSourceMetrics({
      source: "SCOPUS",
      works: [],
      datasetAvailability: "UNAVAILABLE",
      truncationStatus: "UNKNOWN",
    });
    assert.equal(r.hIndex.value, null);
    assert.equal(r.citationsCount.value, null);
    assert.equal(r.hIndex.dataCompleteness, "UNAVAILABLE");
  });

  it("all unknown citations → H is null, not zero", () => {
    const r = calculateLocalSourceMetrics({
      source: "ORCID",
      works: [
        { id: "1", citations: null },
        { id: "2", citations: null },
      ],
      datasetAvailability: "AVAILABLE",
      truncationStatus: "NOT_TRUNCATED",
    });
    assert.equal(r.publicationsCount.value, 2);
    assert.equal(r.hIndex.value, null);
    assert.equal(r.i10Index.value, null);
    assert.equal(r.citationsCount.value, null);
    assert.equal(r.hIndex.dataCompleteness, "UNKNOWN");
  });

  it("explicit zero citations are distinct from unknown", () => {
    const r = calculateLocalSourceMetrics({
      source: "OPENALEX",
      works: [
        { id: "1", citations: 0 },
        { id: "2", citations: 0 },
      ],
      datasetAvailability: "AVAILABLE",
      truncationStatus: "NOT_TRUNCATED",
    });
    assert.equal(r.citationsCount.value, 0);
    assert.equal(r.hIndex.value, 0);
    assert.equal(r.hIndex.dataCompleteness, "FULL");
  });

  it("truncated datasets are LOWER_BOUND not FULL", () => {
    const r = calculateLocalSourceMetrics({
      source: "SEMANTIC_SCHOLAR",
      works: [
        { id: "1", citations: 20 },
        { id: "2", citations: 15 },
      ],
      datasetAvailability: "AVAILABLE",
      truncationStatus: "TRUNCATED",
    });
    assert.equal(r.hIndex.dataCompleteness, "LOWER_BOUND");
    assert.equal(r.publicationsCount.dataCompleteness, "LOWER_BOUND");
  });

  it("partial known citations mark PARTIAL", () => {
    const r = calculateLocalSourceMetrics({
      source: "OPENALEX",
      works: [
        { id: "1", citations: 12 },
        { id: "2", citations: null },
      ],
      datasetAvailability: "AVAILABLE",
      truncationStatus: "NOT_TRUNCATED",
    });
    assert.equal(r.hIndex.dataCompleteness, "PARTIAL");
    assert.equal(r.citationsCount.value, 12);
  });

  it("keeps provider reported and locally calculated separately", () => {
    const local = calculateLocalSourceMetrics({
      source: "SCOPUS",
      works: [{ id: "1", citations: 5 }],
      datasetAvailability: "AVAILABLE",
      truncationStatus: "NOT_TRUNCATED",
    });
    const reported = buildProviderReportedMetrics({
      source: "SCOPUS",
      hIndex: 17,
      citationsCount: 900,
      publicationsCount: 40,
      dataCompleteness: "FULL",
    });
    assert.equal(local.hIndex.origin, "LOCALLY_CALCULATED");
    assert.equal(reported.H_INDEX?.origin, "PROVIDER_REPORTED");
    assert.equal(reported.H_INDEX?.value, 17);
    assert.notEqual(local.hIndex.value, reported.H_INDEX?.value);
  });

  it("Oasis Calculated uses OpenAlex citations without Math.max across sources", () => {
    const r = calculateOasisMetrics({
      uniqueWorks: [
        { id: "w1", citations: 100 }, // ignored when map provided
        { id: "w2", citations: 50 },
      ],
      openAlexCitationsByWorkId: new Map([
        ["w1", 3],
        ["w2", 1],
      ]),
      truncationStatus: "NOT_TRUNCATED",
      datasetAvailability: "AVAILABLE",
    });
    assert.equal(r.citationsCount.source, "OASIS_CALCULATED");
    assert.equal(r.citationsCount.value, 4);
    assert.equal(r.hIndex.value, 1);
  });
});

describe("Deduplication safety", () => {
  it("merges same DOI and keeps per-source citations", () => {
    const { works } = dedupeExternalWorks([
      {
        title: "Paper A",
        year: 2020,
        doi: "10.1000/xyz",
        sourceRecords: [
          { source: "OPENALEX", externalWorkId: "W1", citations: 10 },
        ],
      },
      {
        title: "Paper A Extended Title",
        year: 2020,
        doi: "https://doi.org/10.1000/xyz",
        sourceRecords: [
          { source: "SEMANTIC_SCHOLAR", externalWorkId: "S1", citations: 25 },
        ],
      },
    ]);
    assert.equal(works.length, 1);
    assert.equal(citationsForSource(works[0]!, "OPENALEX"), 10);
    assert.equal(citationsForSource(works[0]!, "SEMANTIC_SCHOLAR"), 25);
    assert.equal(works[0]!.stableWorkKey.startsWith("doi:"), true);
  });

  it("does not merge different DOIs even with identical titles", () => {
    const { works, titleMergeCandidates } = dedupeExternalWorks([
      {
        title: "Same Title",
        year: 2021,
        doi: "10.1/a",
        sourceRecords: [{ source: "OPENALEX", externalWorkId: "W1", citations: 1 }],
      },
      {
        title: "Same Title",
        year: 2021,
        doi: "10.1/b",
        sourceRecords: [{ source: "OPENALEX", externalWorkId: "W2", citations: 2 }],
      },
    ]);
    assert.equal(works.length, 2);
    assert.equal(titleMergeCandidates.length, 0);
  });

  it("blocks transitive identity conflict across distinct DOIs sharing an external id bridge attempt", () => {
    const { works } = dedupeExternalWorks([
      {
        title: "One",
        year: 2019,
        doi: "10.1/one",
        sourceRecords: [
          { source: "OPENALEX", externalWorkId: "SHARED", citations: 1 },
        ],
      },
      {
        title: "Two",
        year: 2019,
        doi: "10.1/two",
        sourceRecords: [
          { source: "OPENALEX", externalWorkId: "SHARED", citations: 2 },
        ],
      },
    ]);
    assert.equal(works.length, 2);
    assert.ok(
      works.some((w) =>
        w.conflicts.some((c) => c.includes("conflict") || c.includes("doi"))
      )
    );
  });
});

describe("Identity matching foundation", () => {
  it("does not treat ORCID entry alone as conclusive ownership", () => {
    const a = assessAuthorIdentity({ orcid: "0000-0002-1825-0097" });
    assert.equal(a.orcidChecksumValid, true);
    assert.equal(a.ownershipConclusive, false);
  });

  it("DOI alone never proves authorship", () => {
    const w = assessWorkAuthorship({
      author: { displayNameEn: "Ali Hassan" },
      work: { doi: "10.1000/xyz", listedAuthorNames: [] },
    });
    assert.equal(w.doiAloneInsufficient, true);
    assert.equal(w.likelyAuthoredByResearcher, false);
  });

  it("plans identity epoch bump when ORCID changes", () => {
    const t = planIdentityEpochTransition({
      currentEpoch: 1,
      previousOrcid: "0000-0002-1825-0097",
      nextOrcid: "0000-0002-1694-233X",
      previousScopusAuthorId: null,
      nextScopusAuthorId: null,
    });
    assert.ok(t);
    assert.equal(t!.nextEpoch, 2);
    assert.equal(t!.quarantinePreviousData, true);
  });
});

describe("Stable display source", () => {
  it("keeps last success and marks stale instead of silent switch", () => {
    const r = resolveStableDisplaySource({
      preferredDisplaySource: "SCOPUS",
      institutionalEvaluationSource: "SCOPUS",
      lastSuccessfulDisplaySource: "SCOPUS",
      lastSuccessfulDisplayAt: "2026-01-01T00:00:00.000Z",
      availability: {
        SCOPUS: { hasSuccessfulValues: false, isStale: true },
        OPENALEX: { hasSuccessfulValues: true, lastSuccessAt: "2026-02-01T00:00:00.000Z" },
      },
    });
    assert.equal(r.researcherDisplaySource, "SCOPUS");
    assert.equal(r.researcherDisplayIsStale, true);
    assert.equal(r.institutionalEvaluationSource, "SCOPUS");
    assert.match(r.reason, /stale|preferred_failed/);
  });
});

describe("Decisions and extracted count rules", () => {
  it("preserves decisions across sync keys and supports revoke", () => {
    const d = upsertDecision({
      previous: null,
      stableWorkKey: "doi:10.1/a",
      decision: "REJECTED",
    });
    assert.equal(
      resolveReviewStatus({ autoStatus: "AUTO_ACCEPTED", decision: d }),
      "REJECTED_BY_USER"
    );
    const revoked = revokeDecision(d);
    assert.equal(
      resolveReviewStatus({ autoStatus: "AUTO_ACCEPTED", decision: revoked }),
      "AUTO_ACCEPTED"
    );
    const preserved = mergeDecisionsPreserving([d], ["doi:10.1/b"]);
    assert.equal(preserved.length, 1);
  });

  it("stable work key prefers DOI", () => {
    assert.equal(
      buildStableWorkKey({
        doi: "10.1000/ABC",
        title: "T",
        year: 2020,
        externalIds: [{ source: "OPENALEX", id: "W1" }],
      }),
      "doi:10.1000/abc"
    );
  });

  it("D5/D6 public extracted rules", () => {
    assert.equal(isApprovedForPublicExtracted("NEEDS_REVIEW"), false);
    assert.equal(isApprovedForPublicExtracted("REJECTED_BY_USER"), false);
    assert.equal(isApprovedForPublicExtracted("AUTO_ACCEPTED"), true);
    assert.equal(
      countsTowardExtractedTotal({
        reviewStatus: "AUTO_ACCEPTED",
        hasExternalSource: true,
      }),
      true
    );
    assert.equal(
      countsTowardExtractedTotal({
        reviewStatus: "AUTO_ACCEPTED",
        hasExternalSource: false,
      }),
      false
    );
  });
});

describe("Manual research ownership", () => {
  it("rejects matchedResearchId owned by another researcher", () => {
    const r = assertMatchedResearchOwnership({
      researcherUserId: "u1",
      research: { id: "r1", researcherId: "u2" },
    });
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.reason, "ownership_mismatch");
  });

  it("never deletes manual research on external reject", () => {
    const g = manualResearchRemainsIntactOnExternalReject();
    assert.equal(g.deletesManualResearch, false);
    assert.equal(g.modifiesManualResearchFields, false);
  });
});

describe("Completeness and annual analytics", () => {
  it("computes measurable citation coverage", () => {
    const report = buildDataCompletenessReport({
      truncationStatus: "NOT_TRUNCATED",
      works: [
        {
          reviewStatus: "AUTO_ACCEPTED",
          hasExternalSource: true,
          referenceCitations: 3,
        },
        {
          reviewStatus: "NEEDS_REVIEW",
          hasExternalSource: true,
          referenceCitations: null,
        },
        {
          reviewStatus: "REJECTED_BY_USER",
          hasExternalSource: true,
          referenceCitations: 1,
        },
      ],
    });
    assert.equal(report.extractedWorksCount, 3);
    assert.equal(report.acceptedWorksCount, 1);
    assert.equal(report.needsReviewCount, 1);
    assert.equal(report.rejectedWorksCount, 1);
    assert.equal(report.knownCitationsCount, 2);
    assert.equal(report.unknownCitationsCount, 1);
    assert.equal(report.citationCoveragePercent, 66.67);
  });

  it("separates publication year buckets and unknown year", () => {
    const summary = buildAnnualAnalytics([
      { id: "a", year: 2020, currentCitations: 10, publicationType: "journal" },
      { id: "b", year: 2020, currentCitations: null, publicationType: "journal" },
      { id: "c", year: null, currentCitations: 5, publicationType: "conference" },
    ]);
    assert.equal(summary.citationsOccurredByYearAvailable, false);
    assert.equal(summary.firstPublicationYear, 2020);
    assert.equal(summary.buckets.some((b) => b.year === "UNKNOWN"), true);
    const y2020 = summary.buckets.find((b) => b.year === 2020)!;
    assert.equal(y2020.publicationsCount, 2);
    assert.equal(y2020.knownCitationWorks, 1);
    assert.equal(y2020.currentCitationsOfPublications, 10);
  });
});

describe("Snapshot policy", () => {
  it("plans change + monthly without fabricating history", () => {
    const previous = toSnapshotMetricSet({
      H_INDEX: {
        metricKey: "H_INDEX",
        source: "OPENALEX",
        origin: "PROVIDER_REPORTED",
        value: 5,
        recordedAt: new Date().toISOString(),
        dataCompleteness: "FULL",
        calculationScope: "x",
        isStale: false,
      },
    });
    const next = toSnapshotMetricSet({
      H_INDEX: {
        metricKey: "H_INDEX",
        source: "OPENALEX",
        origin: "PROVIDER_REPORTED",
        value: 6,
        recordedAt: new Date().toISOString(),
        dataCompleteness: "FULL",
        calculationScope: "x",
        isStale: false,
      },
    });
    assert.equal(metricsMeaningfullyChanged(previous, next), true);
    const plan = planSnapshots({
      previous,
      next,
      source: "OPENALEX",
      now: new Date("2026-03-15T00:00:00.000Z"),
      existingMonthlyKeysForSource: [],
    });
    assert.equal(plan.captureChange, true);
    assert.equal(plan.captureMonthly, true);
    assert.equal(calendarMonthKey(new Date("2026-03-15T00:00:00.000Z")), "2026-03");
  });
});
