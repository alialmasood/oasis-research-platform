import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  buildAliasesForCandidate,
  evaluateMergeSafety,
  pickCanonicalAliasKey,
} from "./aliases";
import {
  getIntelligenceMode,
  isShadowEnabledForUser,
  shouldUpdateDisplayedExtractedCount,
} from "./flags";
import { assertInternalMetricsSyncAuth } from "./sync/internalAuth";
import { backoffDelayMs } from "./sync/config";
import { compareLegacyAndIntelligence } from "./sync/compare";

describe("Phase2 aliases & merge safety", () => {
  it("stable identity transition fp to DOI keeps decision on workId conceptually", () => {
    const before = buildAliasesForCandidate({
      title: "Deep Learning for Arabic NLP",
      year: 2021,
    });
    assert.ok(before.some((a) => a.kind === "TITLE_YEAR_FP"));
    assert.equal(before.some((a) => a.kind === "DOI"), false);

    const after = buildAliasesForCandidate({
      title: "Deep Learning for Arabic NLP",
      year: 2021,
      doi: "10.1000/abc",
    });
    assert.ok(after.some((a) => a.kind === "DOI"));
    assert.equal(pickCanonicalAliasKey(after).startsWith("doi:"), true);
  });

  it("never merges on fingerprint alone", () => {
    const fp = buildAliasesForCandidate({ title: "Same", year: 2020 });
    const r = evaluateMergeSafety({
      leftWorkId: "a",
      rightWorkId: "b",
      leftAliases: fp,
      rightAliases: fp,
      leftDecision: null,
      rightDecision: null,
    });
    assert.equal(r.canMerge, false);
    assert.equal(r.conflict?.reason, "no_strong_alias_fingerprint_insufficient");
  });

  it("blocks conflicting researcher decisions on merge", () => {
    const left = buildAliasesForCandidate({
      title: "X",
      year: 2019,
      doi: "10.1/x",
    });
    const right = buildAliasesForCandidate({
      title: "X",
      year: 2019,
      doi: "10.1/x",
    });
    const r = evaluateMergeSafety({
      leftWorkId: "a",
      rightWorkId: "b",
      leftAliases: left,
      rightAliases: right,
      leftDecision: "CONFIRMED",
      rightDecision: "REJECTED",
    });
    assert.equal(r.canMerge, false);
    assert.equal(r.conflict?.reason, "conflicting_researcher_decisions");
  });

  it("prevents distinct DOI merge", () => {
    const r = evaluateMergeSafety({
      leftWorkId: "a",
      rightWorkId: "b",
      leftAliases: [{ kind: "DOI", value: "10.1/a" }],
      rightAliases: [{ kind: "DOI", value: "10.1/b" }],
      leftDecision: null,
      rightDecision: null,
    });
    assert.equal(r.canMerge, false);
  });
});

describe("Phase2 flags & shadow isolation", () => {
  it("defaults to LEGACY", () => {
    assert.equal(getIntelligenceMode({}), "LEGACY");
    assert.equal(shouldUpdateDisplayedExtractedCount(), false);
  });

  it("SHADOW requires allowlist", () => {
    assert.equal(
      isShadowEnabledForUser("u1", {
        RESEARCH_INTELLIGENCE_MODE: "SHADOW",
        RESEARCH_INTELLIGENCE_SHADOW_USER_IDS: "",
      }),
      false
    );
    assert.equal(
      isShadowEnabledForUser("u1", {
        RESEARCH_INTELLIGENCE_MODE: "SHADOW",
        RESEARCH_INTELLIGENCE_SHADOW_USER_IDS: "u1,u2",
      }),
      true
    );
  });

  it("shadow comparison marks legacy match as non-accuracy criterion", () => {
    const c = compareLegacyAndIntelligence(
      {
        publications: 10,
        hIndex: 5,
        citations: 100,
        i10Index: 4,
        durationMs: 800,
      },
      {
        publications: 9,
        hIndex: 4,
        citations: 80,
        i10Index: 3,
        duplicateWorksEstimate: 1,
        unknownCitations: 2,
        sourceAvailability: { OPENALEX: "AVAILABLE" },
        dataCompleteness: "77",
        durationMs: 40,
      }
    );
    assert.equal(c.legacyMatchIsNotAccuracyCriterion, true);
    assert.equal(c.deltas.hIndex, -1);
    assert.ok(c.deltas.responseTimeMs < 0);
  });
});

describe("Phase2 internal auth & backoff", () => {
  it("rejects missing secret/config", () => {
    const prev = process.env.INTERNAL_METRICS_SYNC_SECRET;
    delete process.env.INTERNAL_METRICS_SYNC_SECRET;
    const r = assertInternalMetricsSyncAuth("Bearer x");
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.status, 503);
    if (prev) process.env.INTERNAL_METRICS_SYNC_SECRET = prev;
  });

  it("accepts matching bearer secret", () => {
    const prev = process.env.INTERNAL_METRICS_SYNC_SECRET;
    process.env.INTERNAL_METRICS_SYNC_SECRET = "test-secret-phase2";
    const r = assertInternalMetricsSyncAuth("Bearer test-secret-phase2");
    assert.equal(r.ok, true);
    if (prev) process.env.INTERNAL_METRICS_SYNC_SECRET = prev;
    else delete process.env.INTERNAL_METRICS_SYNC_SECRET;
  });

  it("backoff increases with jitter bound", () => {
    const d1 = backoffDelayMs(1, 100);
    const d3 = backoffDelayMs(3, 100);
    assert.ok(d1 >= 100);
    assert.ok(d3 >= d1 - 500);
  });
});
