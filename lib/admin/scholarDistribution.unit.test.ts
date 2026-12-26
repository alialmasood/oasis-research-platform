import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  matchScholarAccount,
  payloadFromScholarExport,
  scholarLinkRowsFromUnknown,
} from "./scholarDistributionShared";

describe("Scholar distribution matching", () => {
  const users = [
    {
      id: "u1",
      name: "علي حسين",
      email: "ali@uobasrah.edu.iq",
      googleScholar: "https://scholar.google.com/citations?user=NpZtww0AAAAJ&hl=en",
    },
    {
      id: "u2",
      name: "سارة محمد",
      email: "sara@uobasrah.edu.iq",
      googleScholar: null,
    },
  ];

  it("reads name, email, and Scholar link from the exported sheet", () => {
    const rows = scholarLinkRowsFromUnknown([
      {
        الاسم: "علي حسين",
        "البريد الإلكتروني": "ali@uobasrah.edu.iq",
        "رابط سكولار": "https://scholar.google.com/citations?user=NpZtww0AAAAJ",
      },
    ]);
    assert.equal(rows[0]?.email, "ali@uobasrah.edu.iq");
    assert.equal(rows[0]?.scholarUrl.includes("NpZtww0AAAAJ"), true);
  });

  it("matches by email first, then Scholar link, then name", () => {
    assert.equal(
      matchScholarAccount(
        { name: "اسم آخر", email: "ali@uobasrah.edu.iq", scholarUrl: "" },
        users
      )?.id,
      "u1"
    );
    assert.equal(
      matchScholarAccount(
        {
          name: "اسم آخر",
          email: "",
          scholarUrl: "https://scholar.google.com/citations?user=NpZtww0AAAAJ",
        },
        users
      )?.id,
      "u1"
    );
    assert.equal(
      matchScholarAccount({ name: "سارة محمد", email: "", scholarUrl: "" }, users)?.id,
      "u2"
    );
  });

  it("builds a Scholar payload with metrics and publications", () => {
    const payload = payloadFromScholarExport(
      {
        name: "علي حسين",
        email: "ali@uobasrah.edu.iq",
        scholarUrl: "https://scholar.google.com/citations?user=NpZtww0AAAAJ",
        scholarUserId: "NpZtww0AAAAJ",
        displayName: "Ali Hussien Mezher",
        affiliation: "University of Basrah",
        verifiedEmail: "uobasrah.edu.iq",
        interests: "Chemistry | Materials",
        citationsAll: 7,
        citationsRecent: 7,
        hIndexAll: 1,
        hIndexRecent: 1,
        i10IndexAll: 0,
        i10IndexRecent: 0,
        citationsByYear: '{"2024":7}',
        publicationsCount: 1,
        status: "تم الجلب",
        error: "",
      },
      [
        {
          email: "ali@uobasrah.edu.iq",
          scholarUrl: "https://scholar.google.com/citations?user=NpZtww0AAAAJ",
          scholarUserId: "NpZtww0AAAAJ",
          title: "A real paper title",
          authors: "A Author",
          venue: "Journal",
          year: 2024,
          citedBy: 7,
          url: "https://scholar.google.com/citations?view_op=view_citation",
        },
      ],
      "NpZtww0AAAAJ"
    );
    assert.equal(payload.citationsAll.value, 7);
    assert.equal(payload.hIndexAll.value, 1);
    assert.equal(payload.publications.length, 1);
    assert.equal(payload.metricsSource, "screenshot_dom");
  });
});
