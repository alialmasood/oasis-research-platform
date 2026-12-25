import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { computeIndexes, fetchOpenAlexSource } from "./clients/openalex";

const ORCID = "0000-0001-6187-6610";
const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
  delete process.env.OPENALEX_API_KEY;
});

function mock(handlers: {
  authors?: unknown[];
  orcidDois?: string[] | null;
  works?: (dois: string[]) => unknown[];
  status?: number;
}): URL[] {
  const calls: URL[] = [];
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    calls.push(url);
    if (url.hostname === "pub.orcid.org") {
      if (!handlers.orcidDois) return new Response("", { status: 503 });
      return Response.json({
        group: handlers.orcidDois.map((doi) => ({
          "work-summary": [
            {
              title: { title: { value: doi } },
              "external-ids": {
                "external-id": [
                  { "external-id-type": "doi", "external-id-value": doi },
                ],
              },
            },
          ],
        })),
      });
    }
    if (handlers.status) return new Response("", { status: handlers.status });
    if (url.pathname === "/authors") {
      return Response.json({ results: handlers.authors ?? [] });
    }
    const dois = url.searchParams.get("filter")!.replace("doi:", "").split("|");
    return Response.json({ results: handlers.works?.(dois) ?? [] });
  };
  return calls;
}

describe("OpenAlex metrics", () => {
  it("computes citations, h-index and i10-index", () => {
    assert.deepEqual(computeIndexes([3, 25, 10, 0, 4]), {
      citations: 42,
      hIndex: 3,
      i10Index: 2,
    });
    assert.deepEqual(computeIndexes([]), { citations: 0, hIndex: 0, i10Index: 0 });
  });

  it("uses the author profile linked to the ORCID", async () => {
    process.env.OPENALEX_API_KEY = "k";
    const calls = mock({
      authors: [
        {
          id: "https://openalex.org/A5023888391",
          display_name: "Jason R Priem",
          works_count: 50,
          cited_by_count: 8476,
          summary_stats: { h_index: 18, i10_index: 22 },
          counts_by_year: [{ year: 2025, cited_by_count: 827 }],
        },
      ],
    });
    const { status, payload } = await fetchOpenAlexSource(ORCID);
    assert.equal(status, "READY");
    assert.ok(payload?.source === "OPENALEX");
    assert.deepEqual(
      [payload.citations.value, payload.hIndex.value, payload.i10Index.value],
      [8476, 18, 22]
    );
    assert.equal(payload.metricsSource, "author");
    assert.equal(calls.length, 1);
    assert.equal(calls[0]!.searchParams.get("api_key"), "k");
  });

  it("falls back to the researcher's DOIs when no profile is linked", async () => {
    const orcidDois = Array.from({ length: 30 }, (_, i) => `10.1/w${i}`);
    const calls = mock({
      orcidDois,
      works: (dois) =>
        dois.flatMap((d) => {
          if (d === "10.1/w29") return [];
          const row = {
            doi: `https://doi.org/${d.toUpperCase()}`,
            cited_by_count: d === "10.1/w0" ? 12 : 1,
          };
          return d === "10.1/w0" ? [row, { ...row, cited_by_count: 2 }] : [row];
        }),
    });
    const { status, payload } = await fetchOpenAlexSource(ORCID, async () => [
      "https://doi.org/10.1/W0",
      "10.1/scopus-only",
    ]);
    assert.equal(status, "READY");
    assert.ok(payload?.source === "OPENALEX");
    assert.equal(payload.metricsSource, "works");
    assert.equal(payload.doisRequested, 31);
    assert.equal(payload.worksCount, 30);
    assert.equal(payload.citations.value, 12 + 29);
    assert.equal(payload.hIndex.value, 1);
    assert.equal(payload.i10Index.value, 1);
    assert.equal(calls.filter((c) => c.pathname === "/works").length, 2);
  });

  it("never reports numbers from an incomplete or empty list", async () => {
    mock({ orcidDois: null });
    assert.equal(
      (await fetchOpenAlexSource(ORCID, async () => ["10.1/a"])).errorCode,
      "ORCID_FETCH_FAILED"
    );
    mock({ orcidDois: [] });
    const none = await fetchOpenAlexSource(ORCID);
    assert.equal(none.errorCode, "OPENALEX_NO_MATCH");
    assert.equal(none.payload, null);
  });

  it("explains the daily limit and a rejected key", async () => {
    mock({ status: 429 });
    assert.equal((await fetchOpenAlexSource(ORCID)).errorCode, "RATE_LIMITED");
    mock({ status: 401 });
    assert.equal((await fetchOpenAlexSource(ORCID)).errorCode, "UNAUTHORIZED");
  });
});
