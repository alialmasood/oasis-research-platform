import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  buildAliasesForCandidate,
  evaluateMergeSafety,
  titleYearFingerprint,
} from "./aliases";
import {
  buildProviderReportedMetrics,
  calculateLocalSourceMetrics,
  calculateOasisMetrics,
} from "./metrics";
import {
  getIntelligenceMode,
  isCacheReadEnabledForUser,
  isShadowEnabledForUser,
  shouldRunIntelligenceSync,
  shouldUpdateDisplayedExtractedCount,
} from "./flags";
import { assertInternalMetricsSyncAuth } from "./sync/internalAuth";
import { MAX_SYNC_PARK_COUNT, parseCheckpoint } from "./sync/jobs";
import { resolveReviewStatus } from "./decisions";
import { buildAverageCitationsLabel } from "./annual";

describe("Phase21 work identity validation", () => {
  it("fp → external ID → DOI keeps same fingerprint value", () => {
    const fp = titleYearFingerprint("Graph Neural Networks", 2020);
    const stage1 = buildAliasesForCandidate({
      title: "Graph Neural Networks",
      year: 2020,
    });
    const stage2 = buildAliasesForCandidate({
      title: "Graph Neural Networks",
      year: 2020,
      openAlexWorkId: "W123",
    });
    const stage3 = buildAliasesForCandidate({
      title: "Graph Neural Networks",
      year: 2020,
      openAlexWorkId: "W123",
      doi: "10.1000/gnn",
    });
    assert.equal(
      stage1.find((a) => a.kind === "TITLE_YEAR_FP")?.value,
      fp
    );
    assert.ok(stage2.some((a) => a.kind === "OPENALEX_WORK"));
    assert.ok(stage3.some((a) => a.kind === "DOI"));
    assert.equal(
      stage1.find((a) => a.kind === "TITLE_YEAR_FP")?.value,
      stage3.find((a) => a.kind === "TITLE_YEAR_FP")?.value
    );
  });

  it("REJECTED decision continues via resolveReviewStatus after identifier enrichment", () => {
    const status = resolveReviewStatus({
      autoStatus: "AUTO_ACCEPTED",
      decision: {
        stableWorkKey: "work-1",
        decision: "REJECTED",
        decidedAt: new Date().toISOString(),
        revokedAt: null,
      },
    });
    assert.equal(status, "REJECTED_BY_USER");
  });

  it("CONFIRMED decision continues after additional source discovery", () => {
    const status = resolveReviewStatus({
      autoStatus: "NEEDS_REVIEW",
      decision: {
        stableWorkKey: "work-1",
        decision: "CONFIRMED",
        decidedAt: new Date().toISOString(),
        revokedAt: null,
      },
    });
    assert.equal(status, "CONFIRMED_BY_USER");
  });

  it("blocks conflicting merge decisions", () => {
    const r = evaluateMergeSafety({
      leftWorkId: "a",
      rightWorkId: "b",
      leftAliases: [{ kind: "DOI", value: "10.1/same" }],
      rightAliases: [{ kind: "DOI", value: "10.1/same" }],
      leftDecision: "CONFIRMED",
      rightDecision: "REJECTED",
    });
    assert.equal(r.canMerge, false);
    assert.equal(r.conflict?.reason, "conflicting_researcher_decisions");
  });

  it("prevents merging distinct DOIs", () => {
    const r = evaluateMergeSafety({
      leftWorkId: "a",
      rightWorkId: "b",
      leftAliases: [{ kind: "DOI", value: "10.1/a" }],
      rightAliases: [{ kind: "DOI", value: "10.1/b" }],
      leftDecision: null,
      rightDecision: null,
    });
    assert.equal(r.canMerge, false);
    assert.equal(r.conflict?.reason, "distinct_doi");
  });

  it("TITLE_YEAR_FP alone never forces merge (two works can share title/year)", () => {
    const fp = buildAliasesForCandidate({ title: "Shared Title", year: 2018 });
    const r = evaluateMergeSafety({
      leftWorkId: "w1",
      rightWorkId: "w2",
      leftAliases: fp,
      rightAliases: fp,
      leftDecision: null,
      rightDecision: null,
    });
    assert.equal(r.canMerge, false);
    assert.equal(r.conflict?.reason, "no_strong_alias_fingerprint_insufficient");
  });
});

describe("Phase21 scientific accuracy", () => {
  it("Scopus provider H-Index stored only when retrieved (null stays null)", () => {
    const reported = buildProviderReportedMetrics({
      source: "SCOPUS",
      hIndex: null,
      publicationsCount: 10,
    });
    assert.equal(reported.H_INDEX?.value, null);
    assert.equal(reported.H_INDEX?.dataCompleteness, "UNAVAILABLE");
  });

  it("OpenAlex and Semantic Scholar H-Index are independent locally", () => {
    const oa = calculateLocalSourceMetrics({
      source: "OPENALEX",
      works: [
        { id: "1", citations: 10 },
        { id: "2", citations: 5 },
        { id: "3", citations: 1 },
      ],
      datasetAvailability: "AVAILABLE",
      truncationStatus: "NOT_TRUNCATED",
    });
    const s2 = calculateLocalSourceMetrics({
      source: "SEMANTIC_SCHOLAR",
      works: [
        { id: "1", citations: 100 },
        { id: "2", citations: 90 },
        { id: "3", citations: 80 },
        { id: "4", citations: 70 },
        { id: "5", citations: 60 },
      ],
      datasetAvailability: "AVAILABLE",
      truncationStatus: "NOT_TRUNCATED",
    });
    assert.equal(oa.hIndex.value, 2);
    assert.equal(s2.hIndex.value, 5);
    assert.notEqual(oa.hIndex.value, s2.hIndex.value);
    assert.equal(oa.hIndex.source, "OPENALEX");
    assert.equal(s2.hIndex.source, "SEMANTIC_SCHOLAR");
  });

  it("ORCID does not invent a provider H-Index", () => {
    const reported = buildProviderReportedMetrics({
      source: "ORCID",
      publicationsCount: 3,
      citationsCount: null,
      hIndex: null,
      i10Index: null,
    });
    assert.equal(reported.H_INDEX?.value, null);
    assert.equal(reported.H_INDEX?.origin, "PROVIDER_REPORTED");
  });

  it("locally calculated i10 is labeled LOCALLY_CALCULATED not provider", () => {
    const local = calculateLocalSourceMetrics({
      source: "OPENALEX",
      works: [{ id: "1", citations: 12 }, { id: "2", citations: 2 }],
      datasetAvailability: "AVAILABLE",
      truncationStatus: "NOT_TRUNCATED",
    });
    assert.equal(local.i10Index.origin, "LOCALLY_CALCULATED");
    assert.equal(local.i10Index.value, 1);
  });

  it("Oasis Calculated uses OpenAlex citations only (no Math.max)", () => {
    const map = new Map<string, number | null>([
      ["a", 5],
      ["b", 1],
    ]);
    const r = calculateOasisMetrics({
      uniqueWorks: [
        { id: "a", citations: 999 },
        { id: "b", citations: 999 },
      ],
      openAlexCitationsByWorkId: map,
      truncationStatus: "NOT_TRUNCATED",
      datasetAvailability: "AVAILABLE",
    });
    assert.equal(r.citationsCount.value, 6);
    assert.equal(r.hIndex.value, 1);
  });

  it("null citations do not become zero H", () => {
    const r = calculateLocalSourceMetrics({
      source: "OPENALEX",
      works: [
        { id: "1", citations: null },
        { id: "2", citations: null },
      ],
      datasetAvailability: "AVAILABLE",
      truncationStatus: "NOT_TRUNCATED",
    });
    assert.equal(r.hIndex.value, null);
    assert.equal(r.citationsCount.value, null);
  });

  it("partial data is marked PARTIAL", () => {
    const r = calculateLocalSourceMetrics({
      source: "OPENALEX",
      works: [
        { id: "1", citations: 10 },
        { id: "2", citations: null },
      ],
      datasetAvailability: "AVAILABLE",
      truncationStatus: "NOT_TRUNCATED",
    });
    assert.equal(r.hIndex.dataCompleteness, "PARTIAL");
  });

  it("average citations label includes denominator and coverage", () => {
    const label = buildAverageCitationsLabel({
      sumKnownCitations: 30,
      knownCount: 3,
      unknownCount: 1,
      extractedCount: 4,
    });
    assert.match(label, /3/);
    assert.match(label, /4|75|coverage|مقام|تغطية|known/i);
  });
});

describe("Phase21 feature flag isolation", () => {
  it("LEGACY disables sync and extractedCount updates", () => {
    const env = { RESEARCH_INTELLIGENCE_MODE: "LEGACY" };
    assert.equal(getIntelligenceMode(env), "LEGACY");
    assert.equal(shouldUpdateDisplayedExtractedCount(env), false);
    assert.equal(shouldRunIntelligenceSync("anyone", env), false);
  });

  it("SHADOW empty allowlist syncs nobody", () => {
    assert.equal(
      isShadowEnabledForUser("u1", {
        RESEARCH_INTELLIGENCE_MODE: "SHADOW",
        RESEARCH_INTELLIGENCE_SHADOW_USER_IDS: "",
      }),
      false
    );
  });

  it("SHADOW allowlist only listed users", () => {
    const env = {
      RESEARCH_INTELLIGENCE_MODE: "SHADOW",
      RESEARCH_INTELLIGENCE_SHADOW_USER_IDS: "alpha,beta",
    };
    assert.equal(isShadowEnabledForUser("alpha", env), true);
    assert.equal(isShadowEnabledForUser("gamma", env), false);
  });

  it("CACHE never enables without allowlist", () => {
    assert.equal(
      isCacheReadEnabledForUser("u1", {
        RESEARCH_INTELLIGENCE_MODE: "CACHE",
        RESEARCH_INTELLIGENCE_SHADOW_USER_IDS: "",
      }),
      false
    );
  });

  it("internal worker auth rejects missing/wrong secret", () => {
    const prev = process.env.INTERNAL_METRICS_SYNC_SECRET;
    process.env.INTERNAL_METRICS_SYNC_SECRET = "phase21-secret";
    assert.equal(assertInternalMetricsSyncAuth(null).ok, false);
    assert.equal(assertInternalMetricsSyncAuth("Bearer wrong").ok, false);
    assert.equal(assertInternalMetricsSyncAuth("Bearer phase21-secret").ok, true);
    process.env.INTERNAL_METRICS_SYNC_SECRET = prev;
  });
});

describe("Phase21 checkpoint / park limits", () => {
  it("parses checkpoint parkCount and enforces max constant", () => {
    const cp = parseCheckpoint({
      completedSources: ["ORCID"],
      identityEpoch: 2,
      parkCount: 3,
      resume: true,
    });
    assert.ok(cp);
    assert.equal(cp!.parkCount, 3);
    assert.equal(MAX_SYNC_PARK_COUNT, 24);
    assert.ok(MAX_SYNC_PARK_COUNT > 0);
  });
});
