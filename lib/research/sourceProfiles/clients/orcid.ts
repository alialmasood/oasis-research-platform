import { parseAndValidateOrcid } from "@/lib/research/intelligence/orcid";
import { normalizeDoi } from "@/lib/research/intelligence/normalize";
import { fetchJson, SourceHttpError } from "../http";
import type { FetchOutcome, OrcidWorkRecord } from "../types";

type OrcidExternalId = {
  "external-id-type"?: string;
  "external-id-value"?: string;
  "external-id-url"?: { value?: string };
};

type OrcidWorkSummary = {
  "put-code"?: number;
  title?: { title?: { value?: string } };
  "publication-date"?: {
    year?: { value?: string };
    month?: { value?: string };
    day?: { value?: string };
  };
  type?: string;
  "journal-title"?: { value?: string };
  "external-ids"?: { "external-id"?: OrcidExternalId[] };
  url?: { value?: string };
};

type OrcidWorkDetail = {
  title?: { title?: { value?: string } };
  "journal-title"?: { value?: string };
  type?: string;
  "publication-date"?: OrcidWorkSummary["publication-date"];
  "external-ids"?: { "external-id"?: OrcidExternalId[] };
  url?: { value?: string };
  contributors?: {
    contributor?: Array<{
      "credit-name"?: { value?: string };
    }>;
  };
  "short-description"?: string;
  "citation"?: { "citation-type"?: string; "citation-value"?: string };
};

function formatDate(
  d: OrcidWorkSummary["publication-date"] | undefined
): { date: string | null; year: number | null } {
  const y = d?.year?.value?.trim() || null;
  const m = d?.month?.value?.trim() || null;
  const day = d?.day?.value?.trim() || null;
  const year = y ? Number.parseInt(y, 10) : NaN;
  const parts = [y, m, day].filter(Boolean);
  return {
    date: parts.length ? parts.join("-") : null,
    year: Number.isFinite(year) ? year : null,
  };
}

function pickExternalIds(ids: OrcidExternalId[] | undefined) {
  const list = ids ?? [];
  const find = (type: string) =>
    list.find((x) => x["external-id-type"]?.toLowerCase() === type)?.[
      "external-id-value"
    ] ?? null;
  const doiRaw = find("doi");
  const doi = normalizeDoi(doiRaw);
  const eid = find("eid") || find("scopus");
  const issn = find("issn") || find("eissn");
  const urlFromIds = list.find((x) => x["external-id-url"]?.value)?.[
    "external-id-url"
  ]?.value;
  return { doi, eid, issn, urlFromIds: urlFromIds ?? null };
}

function mapSummary(summary: OrcidWorkSummary): OrcidWorkRecord | null {
  const title = summary.title?.title?.value?.trim();
  if (!title) return null;
  const { date, year } = formatDate(summary["publication-date"]);
  const ids = pickExternalIds(summary["external-ids"]?.["external-id"]);
  const putCode =
    typeof summary["put-code"] === "number" ? String(summary["put-code"]) : null;
  return {
    putCode,
    title,
    publicationDate: date,
    year,
    journal: summary["journal-title"]?.value?.trim() || null,
    type: summary.type ?? null,
    doi: ids.doi,
    eid: ids.eid,
    issn: ids.issn,
    contributors: [],
    url:
      summary.url?.value ||
      ids.urlFromIds ||
      (ids.doi ? `https://doi.org/${ids.doi}` : null),
    extra: {},
  };
}

function mapDetail(
  base: OrcidWorkRecord,
  detail: OrcidWorkDetail
): OrcidWorkRecord {
  const { date, year } = formatDate(detail["publication-date"]);
  const ids = pickExternalIds(detail["external-ids"]?.["external-id"]);
  const contributors =
    detail.contributors?.contributor
      ?.map((c) => c["credit-name"]?.value?.trim())
      .filter((n): n is string => Boolean(n)) ?? [];
  return {
    ...base,
    title: detail.title?.title?.value?.trim() || base.title,
    publicationDate: date ?? base.publicationDate,
    year: year ?? base.year,
    journal: detail["journal-title"]?.value?.trim() || base.journal,
    type: detail.type ?? base.type,
    doi: ids.doi ?? base.doi,
    eid: ids.eid ?? base.eid,
    issn: ids.issn ?? base.issn,
    contributors: contributors.length ? contributors : base.contributors,
    url:
      detail.url?.value ||
      ids.urlFromIds ||
      base.url ||
      (ids.doi || base.doi
        ? `https://doi.org/${ids.doi ?? base.doi}`
        : null),
    extra: {
      shortDescription: detail["short-description"]?.trim() || null,
      citationType: detail.citation?.["citation-type"] ?? null,
    },
  };
}

async function enrichPutCodes(
  orcid: string,
  works: OrcidWorkRecord[]
): Promise<OrcidWorkRecord[]> {
  const putCodes = works
    .map((w) => w.putCode)
    .filter((c): c is string => Boolean(c));
  if (!putCodes.length) return works;

  const byCode = new Map(works.map((w) => [w.putCode!, w]));
  const chunkSize = 50;
  for (let i = 0; i < putCodes.length; i += chunkSize) {
    const chunk = putCodes.slice(i, i + chunkSize);
    const url = `https://pub.orcid.org/v3.0/${orcid}/works/${chunk.join(",")}`;
    try {
      const data = await fetchJson<{
        bulk?: Array<{ work?: OrcidWorkDetail & { "put-code"?: number } }>;
      }>(url, {
        headers: { Accept: "application/vnd.orcid+json" },
        timeoutMs: 45_000,
      });
      for (const row of data.bulk ?? []) {
        const work = row.work;
        if (!work || typeof work["put-code"] !== "number") continue;
        const code = String(work["put-code"]);
        const base = byCode.get(code);
        if (!base) continue;
        byCode.set(code, mapDetail(base, work));
      }
    } catch {
      // Keep summaries if detail enrichment fails — still return available data.
      break;
    }
  }
  return works.map((w) => (w.putCode ? byCode.get(w.putCode) ?? w : w));
}

/**
 * ORCID Public API — works only. One entry per work group (deduped sources).
 */
export async function fetchOrcidSource(rawOrcid: string): Promise<FetchOutcome> {
  const parsed = parseAndValidateOrcid(rawOrcid);
  if (!parsed.ok || !parsed.formatted) {
    return {
      status: "MISSING_LINK",
      externalId: "",
      errorCode: parsed.reason === "empty" ? "MISSING_ORCID" : "INVALID_ORCID",
      errorMessage:
        parsed.reason === "empty"
          ? "لم تتم إضافة ORCID في الروابط البحثية."
          : "معرّف ORCID غير صالح.",
      payload: null,
    };
  }

  const orcid = parsed.formatted;
  try {
    const data = await fetchJson<{
      group?: Array<{ "work-summary"?: OrcidWorkSummary[] }>;
    }>(`https://pub.orcid.org/v3.0/${orcid}/works`, {
      headers: { Accept: "application/vnd.orcid+json" },
    });

    const groups = data.group ?? [];
    const works: OrcidWorkRecord[] = [];
    for (const group of groups) {
      // Prefer the first summary in each group — ORCID groups duplicate sources.
      const summary = group["work-summary"]?.[0];
      if (!summary) continue;
      const mapped = mapSummary(summary);
      if (mapped) works.push(mapped);
    }

    const enriched = await enrichPutCodes(orcid, works);

    return {
      status: "READY",
      externalId: orcid,
      errorCode: null,
      errorMessage: null,
      payload: {
        source: "ORCID",
        externalId: orcid,
        profileUrl: `https://orcid.org/${orcid}`,
        // Group count on ORCID (may exceed mapped works if a group has no title).
        totalWorks: groups.length,
        works: enriched,
      },
    };
  } catch (err) {
    const e = err instanceof SourceHttpError ? err : null;
    return {
      status: e?.code === "RATE_LIMITED" ? "UNAVAILABLE" : "ERROR",
      externalId: orcid,
      errorCode: e?.code ?? "ORCID_FETCH_FAILED",
      errorMessage:
        e?.code === "RATE_LIMITED"
          ? "تجاوز حد طلبات ORCID. أعد المحاولة لاحقاً."
          : "تعذر جلب أعمال ORCID.",
      payload: null,
    };
  }
}
