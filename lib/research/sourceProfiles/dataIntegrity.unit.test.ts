import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  extractOrcid,
  extractScopusAuthorId,
} from "@/lib/research/externalProfileMetrics";
import {
  groupPublications,
  type PublicationIdentity,
} from "@/lib/research/publicationDedupe";
import { parsePublicationsFromHtml } from "./googleScholarScreenshot";
import { settleOutcome, shouldAutoRefresh } from "./keepPrevious";
import { parseScopusPreviewBodyText } from "./scopusScreenshotOcr";
import type { OrcidPayload } from "./types";

const TITLE = "Deep learning methods for water quality prediction";
const pub = (
  title: string,
  year: number | null,
  doi: string | null = null
): PublicationIdentity => ({ title, year, doi });
const countOf = (...items: PublicationIdentity[]) =>
  groupPublications(items, (x) => x).length;

describe("publication dedupe across sources", () => {
  it("merges a Scholar record (no DOI) with the DOI record", () => {
    assert.equal(countOf(pub(TITLE, 2023), pub(TITLE, 2023, "10.1/a")), 1);
    assert.equal(countOf(pub(TITLE, 2024, "10.1/a"), pub(TITLE, 2023)), 1);
  });
  it("keeps genuinely different works apart", () => {
    assert.equal(countOf(pub(TITLE, 2023, "10.1/a"), pub(TITLE, 2023, "10.1/b")), 2);
    assert.equal(countOf(pub(TITLE, 2019), pub(TITLE, 2023)), 2);
    assert.equal(countOf(pub("Editorial", 2022), pub("Editorial", 2023)), 2);
  });
  it("ignores markup, punctuation and diacritics in titles", () => {
    assert.equal(
      countOf(
        pub("Photocatalysis of TiO<sub>2</sub> &amp; ZnO thin-films", 2020),
        pub("Photocatalysis of TiO2 & ZnO thin films", 2020)
      ),
      1
    );
  });
});

describe("source parsing", () => {
  it("reads thousands separators and does not confuse citing documents", () => {
    assert.deepEqual(
      parseScopusPreviewBodyText(
        "1,234\nCitations by 1,100 documents\n112\nDocuments\n16\nh-index"
      ),
      { citations: 1234, documents: 112, hIndex: 16, citingDocuments: 1100 }
    );
  });
  it("accepts newer Scopus URLs and unhyphenated ORCID", () => {
    assert.equal(
      extractScopusAuthorId("https://www.scopus.com/pages/authors/57200000001"),
      "57200000001"
    );
    assert.equal(
      extractOrcid("https://orcid.org/0000000218250097"),
      "0000-0002-1825-0097"
    );
  });
  it("decodes entities in Scholar rows", () => {
    const [row] = parsePublicationsFromHtml(
      `<tr class="gsc_a_tr"><td class="gsc_a_t"><a href="/citations?view_op=view_citation&amp;hl=en" class="gsc_a_at">Oil &amp; gas in Iraq&#39;s south</a><div class="gs_gray">A B</div><div class="gs_gray">J 1</div></td><td class="gsc_a_c"><a href="#" class="gsc_a_ac gs_ibl">7</a></td><td class="gsc_a_y"><span class="gsc_a_h gsc_a_hc gs_ibl">2021</span></td></tr>`
    );
    assert.equal(row?.title, "Oil & gas in Iraq's south");
    assert.equal(
      row?.url,
      "https://scholar.google.com/citations?view_op=view_citation&hl=en"
    );
    assert.equal(row?.citedBy, 7);
    assert.equal(row?.year, 2021);
  });
});

describe("failed refresh and auto refresh", () => {
  const now = new Date("2026-01-10T00:00:00Z");
  const hour = 3_600_000;
  const payload: OrcidPayload = {
    source: "ORCID",
    externalId: "x",
    profileUrl: "",
    totalWorks: 0,
    works: [],
  };
  const row = {
    externalId: "x",
    status: "READY",
    payload,
    errorCode: null,
    fetchedAt: new Date(now.getTime() - 30 * hour),
    expiresAt: new Date(now.getTime() - 6 * hour),
    updatedAt: new Date(now.getTime() - 30 * hour),
    lockExpiresAt: null,
  };
  const refresh = (change: Partial<typeof row>) =>
    shouldAutoRefresh({
      row: { ...row, ...change },
      externalId: "x",
      now,
      retryAfterMs: hour,
    });

  it("keeps the last good payload and its real fetch date", () => {
    const settled = settleOutcome({
      outcome: {
        status: "ERROR",
        externalId: "x",
        errorCode: "HTTP_ERROR",
        errorMessage: "تعذر جلب أعمال ORCID.",
        payload: null,
      },
      previousRow: row,
      previousPayload: payload,
      now,
      ttlMs: hour,
    });
    assert.equal(settled.payload, payload);
    assert.equal(settled.fetchedAt, row.fetchedAt);
    assert.equal(settled.errorCode, "HTTP_ERROR");
  });
  it("refreshes expired data but backs off after a recent attempt", () => {
    assert.equal(refresh({}), true);
    assert.equal(refresh({ updatedAt: new Date(now.getTime() - 60_000) }), false);
    assert.equal(refresh({ expiresAt: new Date(now.getTime() + hour) }), false);
  });
});
