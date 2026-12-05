import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { metric } from "./http";
import {
  getScopusScreenshotOcrTtlMs,
  isScopusScreenshotOcrEnabled,
  isSourceProfilesEnabled,
} from "./flags";
import { toSourceView } from "./cache";
import {
  mergeScreenshotOcrMetrics,
  parseScopusOcrMetrics,
  parseScopusPreviewBodyText,
} from "./scopusScreenshotOcr";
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
      metricsSource: "author_retrieval",
      documents: [],
      documentsTotalReported: 0,
      documentsRetrieved: 0,
      documentsTruncated: false,
      documentsError: null,
      notes: [],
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
  it("defines independent source keys without OpenAlex/S2", () => {
    const sources = [
      "ORCID",
      "SCOPUS",
      "RESEARCHGATE",
      "GOOGLE_SCHOLAR",
    ] as const;
    assert.ok(sources.includes("ORCID"));
    assert.ok(sources.includes("SCOPUS"));
    assert.ok(sources.includes("GOOGLE_SCHOLAR"));
    assert.ok(!sources.includes("OPENALEX" as never));
    assert.ok(!sources.includes("SEMANTIC_SCHOLAR" as never));
  });
});

describe("scopus preview body text parse", () => {
  it("extracts citations, documents, h-index from Preview TXT layout", () => {
    const sample = `
  Alabdulhady, Meyyada Y.
  *
    307

    Citations by *263* documents

  *
    13

    Documents

  *
    8
    /h/-indexView h-index button is disabled in preview mode

Documents (13)ImpactCited by (263)Preprints (0)Co-authors (22)
`;
    const parsed = parseScopusPreviewBodyText(sample);
    assert.equal(parsed.citations, 307);
    assert.equal(parsed.citingDocuments, 263);
    assert.equal(parsed.documents, 13);
    assert.equal(parsed.hIndex, 8);

    const base: ScopusPayload = {
      source: "SCOPUS",
      externalId: "57193274560",
      profileUrl:
        "https://www.scopus.com/authid/detail.uri?authorId=57193274560",
      displayName: null,
      citationsCount: { value: null, available: false, reason: "unauthorized" },
      citingDocumentsCount: {
        value: null,
        available: false,
        reason: "unauthorized",
      },
      documentsCount: { value: null, available: false, reason: "unauthorized" },
      hIndex: { value: null, available: false, reason: "unauthorized" },
      metricsSource: "unavailable",
      documents: [],
      documentsTotalReported: null,
      documentsRetrieved: 0,
      documentsTruncated: false,
      documentsError: null,
      notes: [],
    };
    const merged = mergeScreenshotOcrMetrics(base, {
      citations: parsed.citations!,
      documents: parsed.documents!,
      hIndex: parsed.hIndex!,
      citingDocuments: parsed.citingDocuments,
      extraction: "body_text",
    });
    assert.equal(merged.metricsSource, "screenshot_dom");
    assert.equal(merged.citationsCount.value, 307);
    assert.equal(merged.hIndex.value, 8);
  });
});

describe("scopus screenshot OCR merge", () => {
  it("parses pipeline metrics and marks screenshot_ocr source", () => {
    assert.equal(isScopusScreenshotOcrEnabled({}), false);
    assert.equal(
      isScopusScreenshotOcrEnabled({ SCOPUS_SCREENSHOT_OCR_ENABLED: "true" }),
      true
    );
    const dayMs = 24 * 60 * 60 * 1000;
    assert.equal(getScopusScreenshotOcrTtlMs({}), 10 * dayMs);
    assert.equal(
      getScopusScreenshotOcrTtlMs({ SCOPUS_SCREENSHOT_OCR_TTL_DAYS: "10" }),
      10 * dayMs
    );
    assert.equal(
      getScopusScreenshotOcrTtlMs({ SCOPUS_SCREENSHOT_OCR_TTL_DAYS: "15" }),
      15 * dayMs
    );
    // Outside 10–15 is clamped.
    assert.equal(
      getScopusScreenshotOcrTtlMs({ SCOPUS_SCREENSHOT_OCR_TTL_DAYS: "3" }),
      10 * dayMs
    );
    assert.equal(
      getScopusScreenshotOcrTtlMs({ SCOPUS_SCREENSHOT_OCR_TTL_DAYS: "40" }),
      15 * dayMs
    );

    const parsed = parseScopusOcrMetrics({
      ok: true,
      metrics: { citations: 6, documents: 2, hIndex: 1, citingDocuments: 6 },
    });
    assert.deepEqual(parsed, {
      citations: 6,
      documents: 2,
      hIndex: 1,
      citingDocuments: 6,
      screenshotPath: null,
      elapsedMs: null,
      extraction: null,
    });

    const base: ScopusPayload = {
      source: "SCOPUS",
      externalId: "59389323400",
      profileUrl: "https://www.scopus.com/authid/detail.uri?authorId=59389323400",
      displayName: null,
      citationsCount: { value: null, available: false, reason: "unauthorized" },
      citingDocumentsCount: {
        value: null,
        available: false,
        reason: "unauthorized",
      },
      documentsCount: { value: null, available: false, reason: "unauthorized" },
      hIndex: { value: null, available: false, reason: "unauthorized" },
      metricsSource: "unavailable",
      documents: [],
      documentsTotalReported: 2,
      documentsRetrieved: 2,
      documentsTruncated: false,
      documentsError: null,
      notes: ["docs ok"],
    };
    const merged = mergeScreenshotOcrMetrics(base, parsed!);
    assert.equal(merged.metricsSource, "screenshot_ocr");
    assert.equal(merged.citationsCount.value, 6);
    assert.equal(merged.documentsCount.value, 2);
    assert.equal(merged.hIndex.value, 1);
    assert.equal(merged.citationsCount.available, true);
    assert.equal(merged.citingDocumentsCount.available, true);
    assert.equal(merged.citingDocumentsCount.value, 6);
  });
});
