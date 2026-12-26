import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  emptyGoogleScholarPayload,
  parseMetricsFromHtml,
  runGoogleScholarScreenshotDomAttempt,
} from "./googleScholarScreenshot";
import { parseScholarAccessibilityDump } from "./googleScholarAccessibilityParse";
import { parseGoogleScholarProfileText } from "./googleScholarTextParse";
import { isScholarChallengePage } from "./googleScholarChrome";
import { cleanScholarPayload, isScholarProfileHtml } from "./googleScholarValidity";
import { fillScholarGaps, shouldAutoRefresh, usablePreviousPayload } from "./keepPrevious";
import type { GoogleScholarPayload } from "./types";

const ID = "NpZtww0AAAAJ";
/** النص الذي ظهر فعلاً في جدول "المنشورات" لدى أحد الباحثين. */
const GATE_LINES = [
  "Google Scholar Loading...",
  "The system can't perform the operation now. Try again later.",
  "Sorry, some features may not work in this version of Internet Explorer. Please use Google Chrome or Mozilla Firefox",
  "Please enable JavaScript in your browser and reload this page.",
  "Privacy Terms Help",
  "About Scholar Search help",
];
const metricRow = (label: string, all: string, recent: string) =>
  `<tr><td class="gsc_rsb_sc1"><a href="javascript:void(0)" class="gsc_rsb_f">${label}</a></td><td class="gsc_rsb_std">${all}</td><td class="gsc_rsb_std">${recent}</td></tr>`;
const profileHtml = (labels = ["Citations", "h-index", "i10-index"]) =>
  `<div id="gsc_prf_in">Test Researcher</div>
  <table id="gsc_rsb_st"><tbody>${metricRow(labels[0]!, "1,234", "900")}${metricRow(labels[1]!, "12", "9")}${metricRow(labels[2]!, "0", "0")}</tbody></table>
  <table><tr class="gsc_a_tr"><td class="gsc_a_t"><a href="/citations?view_op=view_citation&amp;citation_for_view=X:1" class="gsc_a_at">A real paper title</a><div class="gs_gray">A Author</div><div class="gs_gray">Journal</div></td><td class="gsc_a_c"><a class="gsc_a_ac">10</a></td><td class="gsc_a_y"><span class="gsc_a_h">2021</span></td></tr></table>`;

const junkPayload = (): GoogleScholarPayload => ({
  ...emptyGoogleScholarPayload(ID, "not_on_page"),
  metricsSource: "screenshot_dom",
  publications: [0, 3].map((i) => ({
    title: GATE_LINES[i]!,
    authors: GATE_LINES[i + 1]!,
    venue: GATE_LINES[i + 2]!,
    year: null,
    citedBy: null,
    url: null,
  })),
  publicationsRetrieved: 2,
});

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe("Google Scholar verification page is not data", () => {
  it("does not turn the page text into publications", () => {
    assert.equal(parseGoogleScholarProfileText(GATE_LINES.join("\n")), null);
    assert.equal(isScholarProfileHtml(`<body>${GATE_LINES.join("</div><div>")}</body>`), false);
  });

  it("discards such records when already stored, and refetches at once", () => {
    const now = new Date();
    const later = new Date(now.getTime() + 86_400_000);
    const row = {
      externalId: ID,
      status: "READY",
      payload: junkPayload(),
      errorCode: null,
      fetchedAt: now,
      expiresAt: later,
      updatedAt: now,
      lockExpiresAt: null,
    };
    assert.equal(cleanScholarPayload(junkPayload()), null);
    assert.equal(usablePreviousPayload(row, "GOOGLE_SCHOLAR", ID), null);
    assert.equal(
      shouldAutoRefresh({ row, externalId: ID, now, retryAfterMs: 3_600_000 }),
      true
    );
  });
});

describe("Google Scholar metrics", () => {
  it("reads all six values from the direct response", async () => {
    globalThis.fetch = async () => new Response(profileHtml());
    const attempt = await runGoogleScholarScreenshotDomAttempt(ID);
    assert.ok(attempt.ok);
    const m = attempt.metrics;
    assert.deepEqual(
      [m.citationsAll, m.citationsRecent, m.hIndexAll, m.hIndexRecent, m.i10IndexAll, m.i10IndexRecent],
      [1234, 900, 12, 9, 0, 0]
    );
    assert.equal(m.publications?.length, 1);
  });

  it("does not depend on the page language", () => {
    const m = parseMetricsFromHtml(profileHtml(["اقتباسات", "مؤشر h", "مؤشر i10"]));
    assert.equal(m?.citationsAll, 1234);
    assert.equal(m?.hIndexAll, 12);
  });

  it("reads metrics and the publication row from a desktop Chrome accessibility dump", () => {
    const parsed = parseScholarAccessibilityDump({
      text: [
        "Cited by",
        "All",
        "Since 2021",
        "Citations",
        "7",
        "7",
        "h-index",
        "1",
        "1",
        "i10-index",
        "0",
        "0",
        "FOLLOW",
        "Ali Hussien Mezher",
        "Ali Hussien Mezher",
        "Assistant Lecturer, Scientific Affairs Department,",
        "University of Basrah",
        "Verified email at uobasrah.edu.iq -",
        "Chemistry",
        "Articles",
        "TITLE",
        "CITED BY",
        "YEAR",
        "Folic acid-functionalized and acetyl-terminated dendrimers as nanovectors for co-delivery of sorafenib and 5-fluorouracil AH Mezher, M Salehpour, Z Saadati Archives of Biochemistry and Biophysics 762, 110176",
        "Folic acid-functionalized and acetyl-terminated dendrimers as nanovectors for co-delivery of sorafenib and 5-fluorouracil",
        "7",
        "7",
        "2024",
        "SHOW MORE",
      ].join("\n"),
      links: [
        {
          name: "Folic acid-functionalized and acetyl-terminated dendrimers as nanovectors for...",
          value:
            "https://scholar.google.com/citations?view_op=view_citation&hl=en&user=NpZtww0AAAAJ&citation_for_view=NpZtww0AAAAJ:9yKSN-GCB0IC",
        },
      ],
    });
    assert.equal(parsed?.citationsAll, 7);
    assert.equal(parsed?.hIndexAll, 1);
    assert.equal(parsed?.i10IndexAll, 0);
    assert.equal(parsed?.publications?.length, 1);
    assert.equal(
      parsed?.publications?.[0]?.title,
      "Folic acid-functionalized and acetyl-terminated dendrimers as nanovectors for co-delivery of sorafenib and 5-fluorouracil"
    );
    assert.equal(parsed?.publications?.[0]?.citedBy, 7);
    assert.equal(parsed?.publications?.[0]?.year, 2024);
  });

  it("treats Google security-check pages as a challenge, not a profile", () => {
    assert.equal(
      isScholarChallengePage({
        url: "https://scholar.google.com/citations?user=NpZtww0AAAAJ",
        title: "https://scholar.google.com/citations?user=NpZtww0AAAAJ",
        html: "<h1>Please show you're not a robot</h1>",
        text: "Please show you're not a robot",
      }),
      true
    );
    assert.equal(
      isScholarChallengePage({
        html: profileHtml(),
        text: "Citations h-index",
      }),
      false
    );
  });

  it("keeps the last known metrics when a later page omits them", () => {
    const metric = (value: number) => ({ value, available: true, reason: null });
    const next = { ...emptyGoogleScholarPayload(ID, "not_on_page"), metricsSource: "screenshot_dom" as const };
    const filled = fillScholarGaps(next, { ...next, citationsAll: metric(6), hIndexAll: metric(1) });
    assert.equal(filled.citationsAll.value, 6);
    assert.equal(filled.hIndexAll.value, 1);
  });
});
