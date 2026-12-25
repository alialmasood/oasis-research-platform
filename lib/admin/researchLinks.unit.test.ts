import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildResearchLinksStats,
  parseOtherLinks,
  toExternalHref,
  type ResearchLinksRow,
} from "./researchLinksShared";

function row(partial: Partial<ResearchLinksRow> & Pick<ResearchLinksRow, "id" | "name">): ResearchLinksRow {
  return {
    academicTitle: "أستاذ",
    email: `${partial.id}@uobasrah.edu.iq`,
    entity: "كلية العلوم",
    department: "علوم الحياة",
    isActive: true,
    essential: {
      scopus: null,
      orcid: null,
      googleScholar: null,
      researchGate: null,
      webOfScience: null,
    },
    secondary: [],
    essentialCount: 0,
    complete: false,
    ...partial,
  };
}

describe("research links helpers", () => {
  it("normalizes stored identifiers and urls", () => {
    assert.equal(toExternalHref("0000-0001-2345-6789"), "https://orcid.org/0000-0001-2345-6789");
    assert.equal(toExternalHref("scholar.google.com/citations?user=abc"), "https://scholar.google.com/citations?user=abc");
    assert.equal(toExternalHref("https://www.scopus.com/authid/detail.uri?authorId=1"), "https://www.scopus.com/authid/detail.uri?authorId=1");
    assert.equal(toExternalHref("  "), null);
  });

  it("keeps only labeled extra links that have a url", () => {
    assert.deepEqual(
      parseOtherLinks([
        { label: "موقع الكلية", url: "https://science.uobasrah.edu.iq" },
        { label: "", url: "" },
        { url: "example.com" },
      ]),
      [
        { label: "موقع الكلية", url: "https://science.uobasrah.edu.iq" },
        { label: "رابط إضافي", url: "example.com" },
      ]
    );
  });
});

describe("research links stats", () => {
  it("counts complete researchers and ranks formations by completeness", () => {
    const completeEssential = {
      scopus: { key: "scopus", label: "Scopus", href: "https://scopus.com", essential: true },
      orcid: { key: "orcid", label: "ORCID", href: "https://orcid.org", essential: true },
      googleScholar: { key: "googleScholar", label: "Google Scholar", href: "https://scholar.google.com", essential: true },
      researchGate: { key: "researchGate", label: "ResearchGate", href: "https://researchgate.net", essential: true },
      webOfScience: { key: "webOfScience", label: "Web of Science", href: "https://webofscience.com", essential: true },
    };
    const stats = buildResearchLinksStats([
      row({
        id: "1",
        name: "أحمد",
        entity: "كلية العلوم",
        essential: completeEssential,
        essentialCount: 5,
        complete: true,
        secondary: [{ key: "linkedIn", label: "LinkedIn", href: "https://linkedin.com", essential: false }],
      }),
      row({
        id: "2",
        name: "باقر",
        entity: "كلية الهندسة",
        essential: { ...completeEssential, webOfScience: null },
        essentialCount: 4,
        complete: false,
      }),
    ]);

    assert.equal(stats.complete, 1);
    assert.equal(stats.incomplete, 1);
    assert.equal(stats.completeFormations, 1);
    assert.equal(stats.withSecondary, 1);
    assert.equal(stats.topFormations[0]?.entity, "كلية العلوم");
    assert.equal(stats.weakFormations[0]?.entity, "كلية الهندسة");
  });
});
