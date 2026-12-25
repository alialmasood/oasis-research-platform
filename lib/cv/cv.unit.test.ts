import test from "node:test";
import assert from "node:assert/strict";
import { publicationHref, splitDoi } from "./cvSections";
import { splitForTranslation, toFullyEnglishCvData } from "./cvTranslateEn";
import { withIndexing, type FullCvData } from "./getFullCvData";

test("splitDoi separates the DOI from the publisher", () => {
  assert.deepEqual(splitDoi("مجلة أبحاث البصرة · 10.1016/j.x.2020.1"), {
    text: "مجلة أبحاث البصرة",
    doi: "10.1016/j.x.2020.1",
  });
  assert.deepEqual(splitDoi("https://doi.org/10.1016/abc"), {
    text: null,
    doi: "10.1016/abc",
  });
  assert.deepEqual(splitDoi("Elsevier"), { text: "Elsevier", doi: null });
  assert.equal(
    publicationHref({ doi: "https://doi.org/10.1/x", url: "https://a.b" }),
    "https://doi.org/10.1/x"
  );
});

test("withIndexing shows Scopus quartile and ISI", () => {
  assert.equal(
    withIndexing("Published", { categories: ["SCOPUS", "ISI"], scopusQuartile: "Q2" }),
    "Published · Scopus Q2 · Web of Science"
  );
  assert.equal(
    withIndexing("Published", { categories: ["LOCAL"], scopusQuartile: null }),
    "Published"
  );
});

test("long text is split under the translation service limit without loss", () => {
  const text = Array.from({ length: 60 }, (_, i) => `كلمة${i} طويلة،`).join(" ");
  const parts = splitForTranslation(text);
  assert.ok(parts.length > 1);
  for (const p of parts) assert.ok(new TextEncoder().encode(p).length <= 480);
  assert.equal(parts.join(" "), text);
});

test("a quota warning from the translation service never reaches the CV", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () =>
    Response.json({
      responseData: { translatedText: "MYMEMORY WARNING: YOU USED ALL TRANSLATIONS" },
      responseStatus: 429,
    });
  try {
    const out = await toFullyEnglishCvData({
      identity: { fullNameEn: "A B", nameHonorific: "Prof. Dr.", headline: "عبارة غير معروفة" },
      personal: {},
      languages: [],
      skills: [],
      experiences: [],
      degrees: [],
      links: null,
      activities: {},
    } as unknown as FullCvData);
    assert.equal(out.identity.headline, "عبارة غير معروفة");
    assert.equal(out.identity.nameHonorific, "Prof. Dr.");
  } finally {
    globalThis.fetch = original;
  }
});
