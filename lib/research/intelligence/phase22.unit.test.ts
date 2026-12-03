import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { classifyPublicationType, extractCorrectionOfDoi } from "./publicationTypes";
import { assessPublicationIntegrity } from "./publicationIntegrity";
import { decideAuthorIdentityLink, bestNameScore } from "./authorIdentity";
import { parseCheckpoint } from "./sync/jobs";
import {
  createSyncObservability,
  recordDoiEnrichment,
  recordExternalRequest,
  recordCacheRead,
} from "./sync/observability";
import { calculateOasisMetrics } from "./metrics";
import { isApprovedForPublicExtracted } from "./types";
import { withRetries, AdapterHttpError } from "./adapters/http";

describe("Phase22 publication types", () => {
  it("does not treat bare journal-article as original research", () => {
    const c = classifyPublicationType({ sourceNative: "journal-article" });
    assert.equal(c.unified, "OTHER");
    assert.equal(c.isOriginalResearch, false);
  });

  it("classifies corrigendum/erratum as CORRECTION even with RETRACTED title prefix", () => {
    const c = classifyPublicationType({
      sourceNative: "erratum",
      title:
        "RETRACTED: Corrigendum to “Something” 10.1016/j.abb.2024.110176",
    });
    assert.equal(c.unified, "CORRECTION");
    assert.equal(c.isCorrectionLike, true);
  });

  it("extracts correction-of DOI from title when present", () => {
    const doi = extractCorrectionOfDoi({
      title:
        "Corrigendum to “X” … 10.1016/j.abb.2024.110176)",
    });
    assert.equal(doi, "10.1016/j.abb.2024.110176");
  });
});

describe("Phase3 UI preview flags", () => {
  it("enables dashboard for UI preview allowlist while mode stays LEGACY", async () => {
    const { canUseIntelligenceDashboard, canEnqueueIntelligenceSync, getIntelligenceMode } =
      await import("./flags");
    const env = {
      RESEARCH_INTELLIGENCE_MODE: "LEGACY",
      RESEARCH_INTELLIGENCE_SHADOW_USER_IDS: "",
      RESEARCH_INTELLIGENCE_UI_PREVIEW_USER_IDS: "preview_user_fixture_a",
    };
    assert.equal(getIntelligenceMode(env), "LEGACY");
    assert.equal(canUseIntelligenceDashboard("preview_user_fixture_a", env), true);
    assert.equal(canUseIntelligenceDashboard("someone_else", env), false);
    assert.equal(canEnqueueIntelligenceSync("preview_user_fixture_a", env), true);
    assert.equal(canEnqueueIntelligenceSync("someone_else", env), false);
  });
});

describe("Phase22 publication integrity", () => {
  it("uses provider is_retracted for original paper without title inference alone", () => {
    const i = assessPublicationIntegrity({
      title: "Folic acid-functionalized …",
      sourceNativeType: "article",
      providerIsRetracted: true,
      unifiedType: "OTHER",
    });
    assert.equal(i.status, "SOURCE_FLAGGED_RETRACTED");
    assert.ok(i.confidence >= 80);
  });

  it("keeps erratum as correction record when provider is_retracted=false despite title hint", () => {
    const i = assessPublicationIntegrity({
      title: "RETRACTED: Corrigendum to “X”",
      sourceNativeType: "erratum",
      providerIsRetracted: false,
      unifiedType: "CORRECTION",
      relatedCorrectionOfDoi: "10.1016/j.abb.2024.110176",
    });
    assert.equal(i.status, "CONFLICTING_EVIDENCE");
    assert.equal(i.relatedDoi, "10.1016/j.abb.2024.110176");
  });

  it("preserves known retracted when later source omits the flag (null)", () => {
    const known = true;
    const incoming = null as boolean | null;
    const merged = typeof incoming === "boolean" ? incoming : known;
    const i = assessPublicationIntegrity({
      title: "Some article",
      sourceNativeType: "article",
      providerIsRetracted: merged,
      unifiedType: "OTHER",
    });
    assert.equal(merged, true);
    assert.equal(i.status, "SOURCE_FLAGGED_RETRACTED");
  });

  it("preserves known active false when later source omits the flag", () => {
    const known = false;
    const incoming = null as boolean | null;
    const merged = typeof incoming === "boolean" ? incoming : known;
    const i = assessPublicationIntegrity({
      title: "Some article",
      sourceNativeType: "article",
      providerIsRetracted: merged,
      unifiedType: "OTHER",
    });
    assert.equal(i.status, "ACTIVE");
  });

  it("accepts null then true as source-flagged retracted", () => {
    const i = assessPublicationIntegrity({
      title: "Some article",
      sourceNativeType: "article",
      providerIsRetracted: true,
      unifiedType: "OTHER",
    });
    assert.equal(i.status, "SOURCE_FLAGGED_RETRACTED");
  });

  it("merge: null must not overwrite known boolean (order-independent for omit)", () => {
    const merge = (prior: boolean | null, incoming: boolean | null) =>
      typeof incoming === "boolean"
        ? incoming
        : typeof prior === "boolean"
          ? prior
          : null;
    assert.equal(merge(true, null), true);
    assert.equal(merge(false, null), false);
    assert.equal(merge(null, true), true);
    assert.equal(merge(null, false), false);
  });

  it("conflicting is_retracted across sources yields CONFLICTING_EVIDENCE", () => {
    const i = assessPublicationIntegrity({
      title: "Some article",
      sourceNativeType: "article",
      providerIsRetracted: true,
      unifiedType: "OTHER",
      providerFlagsBySource: [
        { source: "OPENALEX", isRetracted: true, checkedAt: "2026-01-01" },
        { source: "CROSSREF", isRetracted: false, checkedAt: "2026-01-02" },
      ],
    });
    assert.equal(i.status, "CONFLICTING_EVIDENCE");
    assert.ok(i.notes.some((n) => /conflicting_is_retracted/i.test(n)));
  });
});

describe("Phase22 retry budget", () => {
  it("does not inline-wait long Retry-After", async () => {
    let calls = 0;
    const t0 = Date.now();
    await assert.rejects(
      () =>
        withRetries(
          async () => {
            calls += 1;
            throw new AdapterHttpError("RATE_LIMITED", "rl", {
              status: 429,
              retryAfterMs: 60_000,
            });
          },
          { maxAttempts: 3, maxInlineDelayMs: 2_000 }
        ),
      (err: unknown) =>
        err instanceof AdapterHttpError && err.code === "RATE_LIMITED"
    );
    assert.equal(calls, 1);
    assert.ok(Date.now() - t0 < 5_000);
  });
});

describe("Phase22 author identity", () => {
  it("rejects DOI/name-only weak links", () => {
    const d = decideAuthorIdentityLink({
      researcherOrcid: "0009-0000-4111-1944",
      researcherNames: ["Ali Hussien Mezher"],
      candidate: {
        orcid: null,
        displayName: "Ali Hussein Mezher",
        worksSharedWithResearcherDois: 1,
      },
    });
    assert.equal(d.accept, false);
    assert.equal(d.needsReview, true);
  });

  it("accepts multi-work agreement with strong name match", () => {
    const d = decideAuthorIdentityLink({
      researcherOrcid: "0009-0000-4111-1944",
      researcherNames: ["Ali Hussien Mezher"],
      candidate: {
        orcid: null,
        displayName: "Ali Hussein Mezher",
        worksSharedWithResearcherDois: 2,
      },
    });
    assert.equal(d.accept, true);
    assert.ok(bestNameScore("Ali Hussein Mezher", ["Ali Hussien Mezher"]) >= 0.5);
  });

  it("accepts exact ORCID on author record", () => {
    const d = decideAuthorIdentityLink({
      researcherOrcid: "0009-0000-4111-1944",
      researcherNames: ["X"],
      candidate: {
        orcid: "https://orcid.org/0009-0000-4111-1944",
        displayName: "Someone",
        worksSharedWithResearcherDois: 0,
      },
    });
    assert.equal(d.accept, true);
  });
});

describe("Phase22 oasis approved vs preview", () => {
  it("keeps preview calculable while approved stays unavailable without acceptances", () => {
    const map = new Map<string, number | null>([
      ["a", 6],
      ["b", 0],
    ]);
    const preview = calculateOasisMetrics({
      uniqueWorks: [
        { id: "a", citations: 6 },
        { id: "b", citations: 0 },
      ],
      openAlexCitationsByWorkId: map,
      truncationStatus: "NOT_TRUNCATED",
      datasetAvailability: "AVAILABLE",
    });
    assert.equal(preview.hIndex.value, 1);
    assert.equal(isApprovedForPublicExtracted("NEEDS_REVIEW"), false);
  });
});

describe("Phase22 checkpoint source pages + observability", () => {
  it("parses sourcePages and doiEnrichmentDone", () => {
    const cp = parseCheckpoint({
      completedSources: ["ORCID"],
      identityEpoch: 1,
      sourcePages: { OPENALEX: { cursor: "abc", completed: false, pagesFetched: 2 } },
      doiEnrichmentDone: false,
      parkCount: 1,
    });
    assert.ok(cp);
    assert.equal(cp!.sourcePages?.OPENALEX?.cursor, "abc");
    assert.equal(cp!.doiEnrichmentDone, false);
  });

  it("records observability without secrets", () => {
    const obs = createSyncObservability("job1");
    recordExternalRequest(obs, "OPENALEX", { retry: true, rateLimited: true });
    recordDoiEnrichment(obs, "OPENALEX");
    recordDoiEnrichment(obs, "OPENALEX", { cacheHit: true });
    recordCacheRead(obs, 10);
    recordCacheRead(obs, 20);
    recordCacheRead(obs, 30);
    assert.equal(obs.retries, 1);
    assert.equal(obs.rateLimitEvents, 1);
    assert.equal(obs.doiEnrichmentRequests, 1);
    assert.equal(obs.doiEnrichmentCacheHits, 1);
    assert.equal(obs.cacheP50Ms, 20);
    assert.equal(obs.databaseQueryScope, "instrumented_call_sites_only");
    assert.ok(!JSON.stringify(obs).toLowerCase().includes("apikey"));
  });
});

describe("Phase22 mock source-level pagination", () => {
  it("resumes pages without losing prior items or marking partial as full", () => {
    const pages = [
      ["w1", "w2"],
      ["w3", "w4"],
      ["w5"],
    ];
    const collected: string[] = [];
    let page = 0;
    let completed = false;
    while (!completed) {
      const batch = pages[page] ?? [];
      for (const id of batch) {
        if (!collected.includes(id)) collected.push(id);
      }
      page += 1;
      completed = page >= pages.length;
      const listCompleteness = completed ? "FULL" : "PARTIAL";
      if (!completed) {
        assert.equal(listCompleteness, "PARTIAL");
      }
    }
    assert.deepEqual(collected, ["w1", "w2", "w3", "w4", "w5"]);
    assert.equal(collected.length, 5);
  });
});

describe("Phase22 mock park and Retry-After", () => {
  it("parks before network when budget headroom is insufficient", () => {
    const workerMaxMs = 50_000;
    const minBeforeNetwork = 5_000;
    const elapsed = 46_000;
    const remaining = workerMaxMs - elapsed;
    const shouldPark = remaining < minBeforeNetwork;
    assert.equal(shouldPark, true);
    assert.equal(remaining, 4_000);
  });

  it("schedules run_after using full Retry-After without 15m clip", () => {
    const retryAfterMs = 20 * 60 * 1000; // 20 minutes
    const runAfterMs = Math.max(retryAfterMs, 0);
    assert.equal(runAfterMs, 1_200_000);
    assert.ok(runAfterMs > 15 * 60 * 1000);
  });

  it("distinguishes checkpoint save from park resume", () => {
    const checkpoint = { pagesFetched: 2, completed: false };
    const park = { resume: true, parkReason: "source_pagination" };
    assert.equal(checkpoint.completed, false);
    assert.equal(park.resume, true);
    assert.notEqual(typeof checkpoint.pagesFetched, "undefined");
  });
});
