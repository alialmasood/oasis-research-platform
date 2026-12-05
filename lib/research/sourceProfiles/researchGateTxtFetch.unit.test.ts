import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { htmlToResearchGateTxt } from "./researchGateTxtFetch";
import { parseResearchGateProfileText } from "./researchGateTextParse";

describe("htmlToResearchGateTxt", () => {
  it("preserves publication anchors for TXT parsing", () => {
    const html = `
      <html><body>
        <div>34</div><div>Citations</div>
        <div>8,434</div><div>Reads</div>
        <div>17</div><div>Publications</div>
        <a href="/publication/410979206_Bullying">Relationship between Bullying</a>
        <div>Article</div>
        <div>Jul 2026</div>
      </body></html>
    `;
    const txt = htmlToResearchGateTxt(html);
    assert.match(txt, /Citations/i);
    assert.match(txt, /publication\/410979206/i);
    const parsed = parseResearchGateProfileText(txt);
    assert.ok(parsed);
    assert.equal(parsed!.citations, 34);
    assert.equal(parsed!.reads, 8434);
    assert.ok((parsed!.items?.length || 0) >= 1);
  });
});
