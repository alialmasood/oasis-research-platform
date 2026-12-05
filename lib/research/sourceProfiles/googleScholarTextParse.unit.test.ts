import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { parseGoogleScholarProfileText } from "./googleScholarTextParse";

describe("parseGoogleScholarProfileText", () => {
  it("parses metrics + profile + publications from Scholar TXT export", () => {
    const sample = `
Cited by
All	Since 2021
Citations	69	61
h-index	6	6
i10-index	2	1
Follow
Doaa Mohammed Bachi
Doaa Mohammed Bachi
College of Nursing ,University of Basrah
Verified email at uobasrah.edu.iq
Psychiatric and mental health Nursing
Title
Sort
Cited by
Year
A study to assess the attitude and practice of diabetic patient towards self-administration of insulin in basra city, Iraq <https://scholar.google.com/citations?view_op=view_citation&hl=en&user=snHfLJYAAAAJ&citation_for_view=snHfLJYAAAAJ:qUcmZB5y_30C>
SM EBRAHIM, UT JASSIM, DM BAJI
International Journal of General Medicine and Pharmacy (IJGMP) 3 (4), 65-74, 2014
14 <https://scholar.google.com/scholar?oi=bibs&hl=en&cites=3759382056979556275>	2014
Eating disorders and its related factors among adolescents at secondary schools in Al-Basra city <https://scholar.google.com/citations?view_op=view_citation&hl=en&user=snHfLJYAAAAJ&citation_for_view=snHfLJYAAAAJ:L8Ckcad2t8MC>
DM Baji, QQ Mohammed
Indian J Forensic Med Toxicol 13 (3), 312-318, 2019
13 <https://scholar.google.com/scholar?oi=bibs&hl=en&cites=8511483874537202917>	2019
Articles 1–2Show more
`;
    const parsed = parseGoogleScholarProfileText(sample);
    assert.ok(parsed);
    assert.equal(parsed!.citationsAll, 69);
    assert.equal(parsed!.citationsRecent, 61);
    assert.equal(parsed!.hIndexAll, 6);
    assert.equal(parsed!.i10IndexAll, 2);
    assert.equal(parsed!.i10IndexRecent, 1);
    assert.equal(parsed!.displayName, "Doaa Mohammed Bachi");
    assert.match(parsed!.affiliation || "", /College of Nursing/i);
    assert.equal(parsed!.verifiedEmail, "uobasrah.edu.iq");
    assert.ok(parsed!.interests.some((x) => /Psychiatric/i.test(x)));
    assert.ok(parsed!.publications.length >= 2);
    assert.match(parsed!.publications[0]!.title, /diabetic patient/i);
    assert.equal(parsed!.publications[0]!.citedBy, 14);
    assert.equal(parsed!.publications[0]!.year, 2014);
  });

  it("parses Playwright-style innerText publications without angle URLs", () => {
    const sample = `
Cited by
All	Since 2021
Citations	69	61
h-index	6	6
i10-index	2	1
Follow
Doaa Mohammed Bachi
Doaa Mohammed Bachi
College of Nursing ,University of Basrah
Verified email at uobasrah.edu.iq
Title
Sort
Cited by
Year
A study to assess the attitude and practice of diabetic patient towards self-administration of insulin in basra city, Iraq
SM EBRAHIM, UT JASSIM, DM BAJI
International Journal of General Medicine and Pharmacy (IJGMP) 3 (4), 65-74
14
2014
Eating disorders and its related factors among adolescents at secondary schools in Al-Basra city
DM Baji, QQ Mohammed
Indian J Forensic Med Toxicol 13 (3), 312-318
13
2019
Articles 1–2
Show more
`;
    const parsed = parseGoogleScholarProfileText(sample);
    assert.ok(parsed);
    assert.equal(parsed!.citationsAll, 69);
    assert.ok(parsed!.publications.length >= 2);
    assert.match(parsed!.publications[0]!.title, /diabetic patient/i);
    assert.equal(parsed!.publications[0]!.citedBy, 14);
    assert.equal(parsed!.publications[0]!.year, 2014);
    assert.match(parsed!.publications[1]!.title, /Eating disorders/i);
    assert.equal(parsed!.publications[1]!.citedBy, 13);
    assert.equal(parsed!.publications[1]!.year, 2019);
  });

  it("parses real attached Scholar TXT when available", () => {
    const candidate = path.resolve(
      process.cwd(),
      "../../.cursor/projects/d-projects-research-platform-uob/attachments/7b5093d9-6882-4b39-9114-c734aac34270/_Doaa_Mohammed_Bachi__-_Google_Scholar_.txt"
    );
    let raw = "";
    try {
      raw = readFileSync(
        path.resolve(
          "C:/Users/NARUTO/.cursor/projects/d-projects-research-platform-uob/attachments/7b5093d9-6882-4b39-9114-c734aac34270/_Doaa_Mohammed_Bachi__-_Google_Scholar_.txt"
        ),
        "utf8"
      );
    } catch {
      // optional fixture outside repo
      assert.ok(true);
      return;
    }
    void candidate;
    const parsed = parseGoogleScholarProfileText(raw);
    assert.ok(parsed);
    assert.equal(parsed!.citationsAll, 69);
    assert.ok((parsed!.publications?.length || 0) >= 10);
  });
});
