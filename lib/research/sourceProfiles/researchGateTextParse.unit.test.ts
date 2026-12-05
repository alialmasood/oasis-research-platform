import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { parseResearchGateProfileText } from "./researchGateTextParse";

describe("parseResearchGateProfileText", () => {
  it("parses metrics + publications from RG TXT sample", () => {
    const sample = `
Doaa Mohammed Bachi
Doaa Mohammed Bachi
*Verified*
Master in psychiatric mental health nursing
Faculty Member, Lecturer at University of Basrah
About
Publications 17
Network
About
17
Publications
8,434
Reads
34
Citations
Current institution
University of Basrah
Publications
Publications (17)
Relationship between Bullying and Students' Academic Achievement from the Teacher's Point of View in Primary Schools <https://www.researchgate.net/publication/410979206_Relationship_between_Bullying>
Article
Full-text available
* Jul 2026
Journal of Health Sciences
* Noor salah Shreef
Noor salah Shreef <https://www.researchgate.net/profile/Noor-Shreef>
* Doaa Mohammed Bachi
Doaa Mohammed Bachi <https://www.researchgate.net/profile/Doaa-Bachi>
Background: Bullying is an international issue that occurs in all types of schools.
View <https://www.researchgate.net/publication/410979206_Relationship_between_Bullying>
Impostor Syndrome and Self-Doubt Among High Achievers <https://www.researchgate.net/publication/393330108_Impostor_Syndrome>
Article
* May 2025
* Doaa Mohammed Bachi
Doaa Mohammed Bachi <https://www.researchgate.net/profile/Doaa-Bachi>
General Background: Impostor syndrome is a psychological pattern.
View <https://www.researchgate.net/publication/393330108_Impostor_Syndrome>
`;
    const parsed = parseResearchGateProfileText(sample);
    assert.ok(parsed);
    assert.equal(parsed!.citations, 34);
    assert.equal(parsed!.reads, 8434);
    assert.equal(parsed!.researchItemsCount, 17);
    assert.equal(parsed!.displayName, "Doaa Mohammed Bachi");
    assert.ok(parsed!.verified);
    assert.ok(parsed!.items.length >= 2);
    assert.match(parsed!.items[0]!.title, /Bullying/i);
    assert.equal(parsed!.items[0]!.year, 2026);
    assert.equal(parsed!.items[0]!.type, "Article");
    assert.ok((parsed!.items[0]!.authors?.length || 0) >= 1);
  });

  it("parses Research Interest / h-index layout", () => {
    const sample = `
Osama Mohammed Elmardi
Research Interest Score
1326.3
Citations
101
h-index
7
Reads
111260
Research (12)
Some Long Enough Paper Title About Solar Energy Systems in Sudan <https://www.researchgate.net/publication/123456789_Solar>
Article
January 2024
12 Reads
3 Citations
`;
    const parsed = parseResearchGateProfileText(sample);
    assert.ok(parsed);
    assert.equal(parsed!.researchInterestScore, 1326.3);
    assert.equal(parsed!.citations, 101);
    assert.equal(parsed!.hIndex, 7);
    assert.equal(parsed!.reads, 111260);
    assert.ok(parsed!.items.length >= 1);
    assert.equal(parsed!.items[0]!.reads, 12);
    assert.equal(parsed!.items[0]!.citations, 3);
  });

  it("parses real attached RG TXT when available", () => {
    let raw = "";
    try {
      raw = readFileSync(
        "C:/Users/NARUTO/.cursor/projects/d-projects-research-platform-uob/attachments/7b5093d9-6882-4b39-9114-c734aac34270/Doaa_BACHI___Faculty_Member__Lecturer___Master_in_psychiatric_mental_health_nursing___University_of_Basrah__Basrah___College_of_Nursing___Research_profile.txt",
        "utf8"
      );
    } catch {
      assert.ok(true);
      return;
    }
    const parsed = parseResearchGateProfileText(raw);
    assert.ok(parsed);
    assert.equal(parsed!.citations, 34);
    assert.equal(parsed!.reads, 8434);
    assert.equal(parsed!.researchItemsCount, 17);
    assert.ok((parsed!.items?.length || 0) >= 10);
    assert.match(parsed!.displayName || "", /Doaa/i);
  });
});
