import { parseAndValidateOrcid } from "../orcid";
import { normalizeDoi } from "../normalize";
import { adapterFetchJson, withRetries, AdapterHttpError } from "./http";
import type { SourceAdapterInput, SourceAdapterResult, AdapterWork } from "./types";

export async function fetchOrcidAdapter(
  input: SourceAdapterInput
): Promise<SourceAdapterResult> {
  const fetchedAt = new Date().toISOString();
  const parsed = parseAndValidateOrcid(input.orcid);
  if (!parsed.ok || !parsed.formatted) {
    return {
      source: "ORCID",
      availability: "UNAVAILABLE",
      author: {
        externalAuthorId: null,
        displayName: null,
        orcid: null,
        source: "ORCID",
      },
      providerReported: null,
      works: [],
      truncationStatus: "UNKNOWN",
      completeness: "UNAVAILABLE",
      errorCode: parsed.reason === "empty" ? "MISSING_ORCID" : "INVALID_ORCID",
      sanitizedError: `ORCID unavailable: ${parsed.reason}`,
      retryAfter: null,
      fetchedAt,
    };
  }

  // Checksum validity ≠ ownership proof
  try {
    const works = await withRetries(() => loadOrcidWorks(parsed.formatted!));
    return {
      source: "ORCID",
      availability: works.length > 0 ? "AVAILABLE" : "AVAILABLE",
      author: {
        externalAuthorId: parsed.formatted,
        displayName: null,
        orcid: parsed.formatted,
        source: "ORCID",
      },
      providerReported: {
        publicationsCount: works.length,
        citationsCount: null,
        hIndex: null,
        i10Index: null,
      },
      works,
      truncationStatus: "NOT_TRUNCATED",
      completeness: works.every((w) => w.citations == null)
        ? "PARTIAL"
        : "FULL",
      errorCode: null,
      sanitizedError: null,
      retryAfter: null,
      fetchedAt,
    };
  } catch (err) {
    const e = err instanceof AdapterHttpError ? err : null;
    return {
      source: "ORCID",
      availability: e?.code === "RATE_LIMITED" ? "RATE_LIMITED" : "ERROR",
      author: {
        externalAuthorId: parsed.formatted,
        displayName: null,
        orcid: parsed.formatted,
        source: "ORCID",
      },
      providerReported: null,
      works: [],
      truncationStatus: "UNKNOWN",
      completeness: "UNAVAILABLE",
      errorCode: e?.code ?? "ERROR",
      sanitizedError: e?.message ?? "ORCID fetch failed",
      retryAfter: e?.retryAfterMs
        ? new Date(Date.now() + e.retryAfterMs).toISOString()
        : null,
      fetchedAt,
    };
  }
}

async function loadOrcidWorks(orcid: string): Promise<AdapterWork[]> {
  const url = `https://pub.orcid.org/v3.0/${orcid}/works`;
  const data = await adapterFetchJson<{
    group?: Array<{
      "work-summary"?: Array<{
        "put-code"?: number;
        title?: { title?: { value?: string } };
        "publication-date"?: { year?: { value?: string } };
        type?: string;
        "journal-title"?: { value?: string };
        "external-ids"?: {
          "external-id"?: Array<{
            "external-id-type"?: string;
            "external-id-value"?: string;
            "external-id-url"?: { value?: string };
          }>;
        };
        url?: { value?: string };
      }>;
    }>;
  }>(url, {
    headers: { Accept: "application/vnd.orcid+json" },
  });

  const works: AdapterWork[] = [];
  for (const group of data.group ?? []) {
    const summary = group["work-summary"]?.[0];
    if (!summary) continue;
    const title = summary.title?.title?.value?.trim();
    if (!title) continue;
    const yearRaw = summary["publication-date"]?.year?.value;
    const year = yearRaw ? Number.parseInt(yearRaw, 10) : null;
    const externalIds = summary["external-ids"]?.["external-id"] ?? [];
    const doiEntry = externalIds.find(
      (x) => x["external-id-type"]?.toLowerCase() === "doi"
    );
    const doi = normalizeDoi(doiEntry?.["external-id-value"] ?? null);
    works.push({
      title,
      year: Number.isFinite(year as number) ? year : null,
      doi,
      citations: null, // ORCID typically has no citation counts
      url:
        summary.url?.value ||
        doiEntry?.["external-id-url"]?.value ||
        (doi ? `https://doi.org/${doi}` : null),
      venue: summary["journal-title"]?.value ?? null,
      publicationType: summary.type ?? null,
      authors: [],
      isOpenAccess: null,
      openAlexWorkId: null,
      semanticScholarPaperId: null,
      orcidPutCode:
        typeof summary["put-code"] === "number"
          ? String(summary["put-code"])
          : null,
      scopusEid: null,
    });
  }
  return works;
}
