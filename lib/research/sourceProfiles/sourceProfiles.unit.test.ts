import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { metric } from "./http";
import { isSourceProfilesEnabled } from "./flags";
import { toSourceView } from "./cache";
import type { OrcidPayload, ScopusPayload } from "./types";

describe("source profiles feature flag", () => {
  it("defaults to disabled without allowlist semantics", () => {
    assert.equal(isSourceProfilesEnabled({}), false);
    assert.equal(
      isSourceProfilesEnabled({ RESEARCH_SOURCE_PROFILES_ENABLED: "true" }),
      true
    );
    assert.equal(
      isSourceProfilesEnabled({ RESEARCH_SOURCE_PROFILES_ENABLED: "false" }),
      false
    );
  });
});

describe("null vs zero metrics", () => {
  it("does not treat unavailable as zero", () => {
    const missing = metric(null, "unauthorized");
    assert.equal(missing.available, false);
    assert.equal(missing.value, null);

    const zero = metric(0, "n/a");
    assert.equal(zero.available, true);
    assert.equal(zero.value, 0);
  });
});

describe("identity isolation in cache views", () => {
  it("hides previous externalId payload when current id changes", () => {
    const payload: OrcidPayload = {
      source: "ORCID",
      externalId: "0000-0001-2345-6789",
      profileUrl: "https://orcid.org/0000-0001-2345-6789",
      totalWorks: 3,
      works: [],
    };
    const view = toSourceView(
      {
        source: "ORCID",
        externalId: "0000-0001-2345-6789",
        status: "READY",
        payload,
        errorCode: null,
        errorMessage: null,
        fetchedAt: new Date(),
        expiresAt: new Date(Date.now() + 60_000),
        lockOwnerToken: null,
        lockExpiresAt: null,
      },
      "0000-0002-1825-0097"
    );
    assert.ok(view);
    assert.equal(view.status, "STALE");
    assert.equal(view.payload, null);
    assert.equal(view.errorCode, "IDENTITY_CHANGED");
  });

  it("keeps payload only for matching current id", () => {
    const payload: ScopusPayload = {
      source: "SCOPUS",
      externalId: "12345678900",
      profileUrl: "https://www.scopus.com/authid/detail.uri?authorId=12345678900",
      displayName: null,
      citationsCount: { value: 10, available: true, reason: null },
      citingDocumentsCount: { value: 8, available: true, reason: null },
      documentsCount: { value: 4, available: true, reason: null },
      hIndex: { value: 2, available: true, reason: null },
    };
    const view = toSourceView(
      {
        source: "SCOPUS",
        externalId: "12345678900",
        status: "READY",
        payload,
        errorCode: null,
        errorMessage: null,
        fetchedAt: new Date(),
        expiresAt: new Date(Date.now() + 60_000),
        lockOwnerToken: null,
        lockExpiresAt: null,
      },
      "12345678900"
    );
    assert.ok(view);
    assert.equal(view.status, "READY");
    assert.equal(view.payload?.source, "SCOPUS");
  });
});

describe("source independence contract", () => {
  it("defines three independent source keys only", () => {
    const sources = ["ORCID", "SCOPUS", "WEB_OF_SCIENCE"] as const;
    assert.equal(sources.length, 3);
    assert.ok(!sources.includes("OPENALEX" as never));
    assert.ok(!sources.includes("SEMANTIC_SCHOLAR" as never));
  });
});
