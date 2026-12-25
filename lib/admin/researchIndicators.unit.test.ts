import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  compareIndicatorRows,
  extractOrcidMetrics,
  extractScholarMetrics,
  extractScopusMetrics,
  rankIndicatorRows,
  type ResearchIndicatorRow,
} from "./researchIndicators";

function row(partial: Partial<ResearchIndicatorRow> & Pick<ResearchIndicatorRow, "id" | "name">): ResearchIndicatorRow {
  return {
    rank: null,
    academicTitle: "أستاذ",
    email: `${partial.id}@uobasrah.edu.iq`,
    entity: "كلية الهندسة",
    department: "الهندسة المدنية",
    isActive: true,
    linked: true,
    status: "ready",
    statusLabel: "مؤشرات جاهزة",
    fetchedAt: null,
    profileUrl: null,
    primaryValue: partial.hIndex ?? partial.citations ?? partial.publications ?? null,
    hIndex: null,
    citations: null,
    publications: null,
    extraValue: null,
    extraLabel: "i10-index",
    ...partial,
  };
}

describe("research indicator metrics", () => {
  it("reads official Scopus metrics", () => {
    const metrics = extractScopusMetrics({
      source: "SCOPUS",
      profileUrl: "https://www.scopus.com/authid/detail.uri?authorId=1",
      hIndex: { value: 12, available: true, reason: null },
      citationsCount: { value: 340, available: true, reason: null },
      documentsCount: { value: 28, available: true, reason: null },
      citingDocumentsCount: { value: 210, available: true, reason: null },
    });
    assert.deepEqual(
      [metrics.hIndex, metrics.citations, metrics.publications, metrics.extraValue],
      [12, 340, 28, 210]
    );
  });

  it("reads Scholar all-years metrics", () => {
    const metrics = extractScholarMetrics({
      source: "GOOGLE_SCHOLAR",
      profileUrl: "https://scholar.google.com/citations?user=abc",
      hIndexAll: { value: 9, available: true, reason: null },
      citationsAll: { value: 180, available: true, reason: null },
      i10IndexAll: { value: 7, available: true, reason: null },
      publicationsRetrieved: 22,
      publications: [],
    });
    assert.deepEqual(
      [metrics.hIndex, metrics.citations, metrics.publications, metrics.extraValue],
      [9, 180, 22, 7]
    );
  });

  it("combines ORCID works with OpenAlex indicators", () => {
    const metrics = extractOrcidMetrics(
      {
        source: "ORCID",
        profileUrl: "https://orcid.org/0000-0001-2345-6789",
        totalWorks: 3,
        works: [
          { doi: "10.1/a" },
          { doi: "10.1/b" },
          { doi: null },
        ],
      },
      {
        source: "OPENALEX",
        hIndex: { value: 4, available: true, reason: null },
        citations: { value: 55, available: true, reason: null },
        worksCount: 3,
      }
    );
    assert.deepEqual(
      [metrics.hIndex, metrics.citations, metrics.publications, metrics.extraValue],
      [4, 55, 3, 2]
    );
  });
});

describe("research indicator ranking", () => {
  it("orders researchers from highest h-index downward and leaves empty metrics unranked", () => {
    const ranked = rankIndicatorRows([
      row({ id: "c", name: "حسن", hIndex: 3, citations: 40, publications: 10, primaryValue: 3 }),
      row({ id: "a", name: "أحمد", hIndex: 11, citations: 90, publications: 20, primaryValue: 11 }),
      row({ id: "b", name: "باقر", hIndex: 11, citations: 120, publications: 18, primaryValue: 11 }),
      row({
        id: "d",
        name: "دال",
        hIndex: null,
        citations: null,
        publications: null,
        primaryValue: null,
        status: "missing_link",
      }),
    ]);

    assert.deepEqual(
      ranked.map((item) => [item.id, item.rank]),
      [
        ["b", 1],
        ["a", 2],
        ["c", 3],
        ["d", null],
      ]
    );
    assert.ok(compareIndicatorRows(ranked[0], ranked[1]) < 0);
  });
});
