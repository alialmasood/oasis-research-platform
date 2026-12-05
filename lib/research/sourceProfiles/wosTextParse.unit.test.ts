import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { parseWosProfileText } from "./wosTextParse";

describe("parseWosProfileText", () => {
  it("parses metrics + document from sample TXT layout", () => {
    const sample = `
Ali Hussien Mezher
University of Basrah Iraq
Identifiers
Web of Science ResearcherID MIT-7472-2025
https://orcid.org/0009-0000-4111-1944
Metrics
Profile summary
1 Total documents
1 Publications indexed in Web of Science
0 Web of Science Core Collection publications
0 Preprints
0 Dissertations or Theses
0 Non-indexed publications
0 Verified peer reviews
0 Verified editor records
0 Awarded grants
Web of Science Core Collection metrics
0
H-Index
0
Publications
0
Sum of Times Cited
0
Citing Articles
0
Sum of Times Cited
without self-citations
0
Citing Articles
without self-citations
Documents
Published Erratum
Corrigendum to "Folic acid-functionalized and acetyl-terminated dendrimers as nanovectors for co-delivery of sorafenib and 5-fluorouracil"
Mezher, Ali Hussein; Salekpour, Mahboobeh and Saadati, Zohreh
Archives of biochemistry and biophysics, p. 110729.
2024-Jan-01
0 References
`;
    const parsed = parseWosProfileText(sample);
    assert.ok(parsed);
    assert.equal(parsed!.profileSummary.totalDocuments, 1);
    assert.equal(parsed!.profileSummary.publicationsIndexedInWos, 1);
    assert.equal(parsed!.core.hIndex, 0);
    assert.equal(parsed!.core.sumTimesCited, 0);
    assert.match(parsed!.displayName || "", /Ali Hussien Mezher/i);
    assert.equal(parsed!.researcherId, "MIT-7472-2025");
    assert.equal(parsed!.orcid, "0009-0000-4111-1944");
    assert.ok(parsed!.documents.length >= 1);
    assert.match(parsed!.documents[0]!.title, /Folic acid/i);
    assert.equal(parsed!.documents[0]!.year, 2024);
    assert.equal(parsed!.documents[0]!.type, "Published Erratum");
  });

  it("parses real attached WoS TXT when available", () => {
    let raw = "";
    try {
      raw = readFileSync(
        "C:/Users/NARUTO/.cursor/projects/d-projects-research-platform-uob/attachments/7b5093d9-6882-4b39-9114-c734aac34270/Ali_Hussien_Mezher_-_Web_of_Science_Researcher_Profile.txt",
        "utf8"
      );
    } catch {
      assert.ok(true);
      return;
    }
    const parsed = parseWosProfileText(raw);
    assert.ok(parsed);
    assert.equal(parsed!.profileSummary.totalDocuments, 1);
    assert.equal(parsed!.profileSummary.publicationsIndexedInWos, 1);
    assert.equal(parsed!.core.hIndex, 0);
    assert.match(parsed!.displayName || "", /Mezher|Ali/i);
  });
});
