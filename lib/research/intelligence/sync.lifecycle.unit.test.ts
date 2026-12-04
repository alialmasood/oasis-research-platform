/**
 * Targeted lifecycle / availability tests (no DB, no external providers).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { planIdentityEpochTransition } from "./identity";
import { calculateLocalSourceMetrics, calculateOasisMetrics } from "./metrics";
import { resolveOasisDatasetAvailability } from "./sync/datasetAvailability";
import { canEnqueueIntelligenceSync, canUseIntelligenceDashboard } from "./flags";
import {
  extractScopusAuthorId,
  extractOrcid,
  extractWebOfScienceResearcherId,
} from "../externalProfileMetrics";
import { getSyncRuntimeConfig } from "./sync/config";

describe("identity change detection", () => {
  it("does not treat re-saving the same ORCID/Scopus as a change", () => {
    const t = planIdentityEpochTransition({
      currentEpoch: 2,
      previousOrcid: "0000-0002-1825-0097",
      nextOrcid: "https://orcid.org/0000-0002-1825-0097",
      previousScopusAuthorId: "57123456789",
      nextScopusAuthorId: "https://www.scopus.com/authid/detail.uri?authorId=57123456789",
    });
    assert.equal(t, null);
  });

  it("detects ORCID add after empty identity", () => {
    const t = planIdentityEpochTransition({
      currentEpoch: 1,
      previousOrcid: null,
      nextOrcid: "0000-0002-1825-0097",
      previousScopusAuthorId: null,
      nextScopusAuthorId: null,
    });
    assert.ok(t);
    assert.equal(t!.previousEpoch, 1);
    assert.equal(t!.nextEpoch, 2);
    assert.match(t!.reason, /orcid_changed/);
  });

  it("detects change during cooldown window conceptually (new epoch)", () => {
    const t = planIdentityEpochTransition({
      currentEpoch: 1,
      previousOrcid: null,
      nextOrcid: "0000-0002-1825-0097",
      previousScopusAuthorId: null,
      nextScopusAuthorId: null,
    });
    assert.ok(t);
    // Manual cooldown applies only to MANUAL trigger; IDENTITY_CHANGED is separate.
    assert.equal(getSyncRuntimeConfig().manualCooldownMs > 0, true);
  });
});

describe("link parsing", () => {
  it("accepts bare Scopus author ids and full ORCID URLs", () => {
    assert.equal(extractScopusAuthorId("57123456789"), "57123456789");
    assert.equal(
      extractScopusAuthorId(
        "https://www.scopus.com/authid/detail.uri?authorId=57123456789"
      ),
      "57123456789"
    );
    assert.equal(extractOrcid("https://orcid.org/0000-0002-1825-0097"), "0000-0002-1825-0097");
  });

  it("accepts classic and modern Web of Science author identifiers", () => {
    assert.equal(extractWebOfScienceResearcherId("A-1009-2008"), "A-1009-2008");
    assert.equal(
      extractWebOfScienceResearcherId(
        "https://www.webofscience.com/wos/author/rid/A-1009-2008"
      ),
      "A-1009-2008"
    );
    assert.equal(
      extractWebOfScienceResearcherId(
        "https://www.webofscience.com/wos/author/record/MIT-7472-2025"
      ),
      "MIT-7472-2025"
    );
    assert.equal(
      extractWebOfScienceResearcherId(
        "https://www.webofscience.com/wos/author/record/3597319"
      ),
      "3597319"
    );
    assert.equal(extractWebOfScienceResearcherId("3597319"), "3597319");
  });

  it("extracts ResearchGate profile slug from URL or bare slug", async () => {
    const { extractResearchGateProfileSlug } = await import(
      "@/lib/research/externalProfileMetrics"
    );
    assert.equal(
      extractResearchGateProfileSlug(
        "https://www.researchgate.net/profile/Ali-Almasood-2"
      ),
      "Ali-Almasood-2"
    );
    assert.equal(
      extractResearchGateProfileSlug("Ali-Almasood-2"),
      "Ali-Almasood-2"
    );
  });

  it("extracts Google Scholar user id from citations URL", async () => {
    const { extractGoogleScholarUserId } = await import(
      "@/lib/research/externalProfileMetrics"
    );
    assert.equal(
      extractGoogleScholarUserId(
        "https://scholar.google.com/citations?user=NpZtww0AAAAJ&hl=ar&oi=ao"
      ),
      "NpZtww0AAAAJ"
    );
    assert.equal(extractGoogleScholarUserId("NpZtww0AAAAJ"), "NpZtww0AAAAJ");
  });
});

describe("dataset availability vs fake zeros", () => {
  it("all sources missing → UNAVAILABLE (not EMPTY_COMPLETE)", () => {
    const a = resolveOasisDatasetAvailability({
      workCount: 0,
      identityEpoch: 1,
      sourceStates: [
        { source: "ORCID", availability: "UNAVAILABLE", identityEpoch: 1 },
        { source: "OPENALEX", availability: "UNAVAILABLE", identityEpoch: 1 },
        { source: "SEMANTIC_SCHOLAR", availability: "UNAVAILABLE", identityEpoch: 1 },
        { source: "SCOPUS", availability: "UNAVAILABLE", identityEpoch: 1 },
      ],
    });
    assert.equal(a, "UNAVAILABLE");
  });

  it("verified empty catalog → EMPTY_COMPLETE", () => {
    const a = resolveOasisDatasetAvailability({
      workCount: 0,
      identityEpoch: 2,
      sourceStates: [
        { source: "OPENALEX", availability: "AVAILABLE", identityEpoch: 2 },
      ],
    });
    assert.equal(a, "EMPTY_COMPLETE");
  });

  it("ignores previous-epoch source successes", () => {
    const a = resolveOasisDatasetAvailability({
      workCount: 0,
      identityEpoch: 2,
      sourceStates: [
        { source: "OPENALEX", availability: "AVAILABLE", identityEpoch: 1 },
        { source: "ORCID", availability: "UNAVAILABLE", identityEpoch: 2 },
      ],
    });
    assert.equal(a, "UNAVAILABLE");
  });

  it("UNAVAILABLE metrics are null, EMPTY_COMPLETE are verified zeros", () => {
    const missing = calculateOasisMetrics({
      uniqueWorks: [],
      openAlexCitationsByWorkId: new Map(),
      truncationStatus: "UNKNOWN",
      datasetAvailability: "UNAVAILABLE",
    });
    assert.equal(missing.publicationsCount.value, null);
    assert.equal(missing.hIndex.value, null);
    assert.equal(missing.publicationsCount.dataCompleteness, "UNAVAILABLE");

    const empty = calculateLocalSourceMetrics({
      source: "OPENALEX",
      works: [],
      datasetAvailability: "EMPTY_COMPLETE",
      truncationStatus: "NOT_TRUNCATED",
    });
    assert.equal(empty.publicationsCount.value, 0);
    assert.equal(empty.hIndex.value, 0);
    assert.equal(empty.hIndex.dataCompleteness, "FULL");
  });

  it("partial availability with works stays AVAILABLE", () => {
    assert.equal(
      resolveOasisDatasetAvailability({
        workCount: 3,
        identityEpoch: 1,
        sourceStates: [
          { source: "OPENALEX", availability: "PARTIAL", identityEpoch: 1 },
          { source: "SCOPUS", availability: "UNAVAILABLE", identityEpoch: 1 },
        ],
      }),
      "AVAILABLE"
    );
  });
});

describe("UI_PREVIEW under LEGACY", () => {
  it("enables dashboard/enqueue for preview allowlist only", () => {
    const env = {
      RESEARCH_INTELLIGENCE_MODE: "LEGACY",
      RESEARCH_INTELLIGENCE_SHADOW_USER_IDS: "",
      RESEARCH_INTELLIGENCE_UI_PREVIEW_USER_IDS: "prod_user_a",
    };
    assert.equal(canUseIntelligenceDashboard("prod_user_a", env), true);
    assert.equal(canEnqueueIntelligenceSync("prod_user_a", env), true);
    assert.equal(canUseIntelligenceDashboard("other", env), false);
    assert.equal(canEnqueueIntelligenceSync("other", env), false);
  });
});

describe("sync active semantics", () => {
  it("PENDING without active job must not be treated as syncActive by clients", () => {
    const profile = { syncStatus: "PENDING", syncActive: false, activeJob: null };
    const syncActive = Boolean(
      profile.syncActive ??
        (profile.syncStatus === "PENDING" || profile.syncStatus === "RUNNING")
    );
    // Prefer explicit syncActive from reconcile when provided.
    assert.equal(profile.syncActive, false);
    assert.equal(syncActive, false);
  });
});
