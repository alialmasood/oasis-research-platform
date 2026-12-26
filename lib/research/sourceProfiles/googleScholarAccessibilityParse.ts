import { isRealScholarPublication } from "./googleScholarValidity";
import type { GoogleScholarPublication } from "./types";
import type { GoogleScholarDomMetrics } from "./googleScholarScreenshot";

export type ScholarAccessibilityLink = {
  name: string;
  value: string;
};

export type ScholarAccessibilityDump = {
  text: string;
  links?: ScholarAccessibilityLink[];
};

function cleanNum(raw: string | undefined | null): number | null {
  if (!raw) return null;
  const n = Number(String(raw).replace(/,/g, "").trim());
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
}

function linesOf(text: string): string[] {
  return String(text || "")
    .replace(/\u00a0/g, " ")
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

function nextNumbers(lines: string[], start: number, count: number): number[] {
  const out: number[] = [];
  for (let i = start; i < lines.length && out.length < count; i += 1) {
    const line = lines[i]!;
    if (/^(citations|h-?index|i10-?index|all|since\b)/i.test(line)) continue;
    const n = cleanNum(line);
    if (n == null) {
      if (out.length > 0) break;
      continue;
    }
    out.push(n);
  }
  return out;
}

function metricPair(
  lines: string[],
  label: RegExp
): { all: number | null; recent: number | null } {
  const idx = lines.findIndex((line) => label.test(line));
  if (idx < 0) return { all: null, recent: null };
  const nums = nextNumbers(lines, idx + 1, 2);
  return { all: nums[0] ?? null, recent: nums[1] ?? nums[0] ?? null };
}

function citationUrlForTitle(
  title: string,
  links: ScholarAccessibilityLink[]
): string | null {
  const needle = title.slice(0, 48).toLowerCase();
  const hit = links.find((link) => {
    const name = link.name.toLowerCase();
    return (
      /citation_for_view=|view_op=view_citation/i.test(link.value) &&
      (name.startsWith(needle) || needle.startsWith(name.slice(0, 32)))
    );
  });
  if (!hit?.value) return null;
  if (/^https?:\/\//i.test(hit.value)) return hit.value;
  if (hit.value.startsWith("/")) return `https://scholar.google.com${hit.value}`;
  return hit.value;
}

function parsePublications(
  lines: string[],
  links: ScholarAccessibilityLink[]
): GoogleScholarPublication[] {
  const start = lines.findIndex((line) => /^articles$/i.test(line));
  if (start < 0) return [];
  const pubs: GoogleScholarPublication[] = [];
  let i = start + 1;
  while (i < lines.length && /^(title|cited by|year|sort by)$/i.test(lines[i]!)) {
    i += 1;
  }

  while (i < lines.length) {
    const line = lines[i]!;
    if (/^(show more|privacy|terms|help)$/i.test(line)) break;

    const next = lines[i + 1] || "";
    const title =
      next && line.toLowerCase().startsWith(next.toLowerCase()) && next.length >= 12
        ? next
        : line;
    if (title.length < 8 || /^(co-authors|follow)$/i.test(title)) {
      i += 1;
      continue;
    }

    let cursor = next === title ? i + 2 : i + 1;
    let citedBy: number | null = null;
    let year: number | null = null;
    while (cursor < lines.length) {
      const cur = lines[cursor]!;
      if (/^(show more|privacy|terms|help)$/i.test(cur)) break;
      const n = cleanNum(cur);
      if (n != null && n >= 1900 && n <= 2100 && year == null) {
        year = n;
        cursor += 1;
        break;
      }
      if (n != null && citedBy == null) {
        citedBy = n;
        cursor += 1;
        continue;
      }
      if (n != null && citedBy != null && n === citedBy) {
        cursor += 1;
        continue;
      }
      break;
    }

    const combined = line !== title ? line : "";
    let authors: string | null = null;
    let venue: string | null = null;
    if (combined.startsWith(title)) {
      const rest = combined.slice(title.length).trim();
      const yearTail = rest.match(/^(.*?)(?:\s+((?:19|20)\d{2}))?$/);
      const body = (yearTail?.[1] || rest).trim();
      if (year == null && yearTail?.[2]) year = cleanNum(yearTail[2]);
      const authorSplit = body.match(
        /^((?:[A-Z]{1,4}\s+[\p{L}'’.-]+,\s+)*)([A-Z]{1,4}\s+[\p{L}'’.-]+)(?:\s+(.*))?$/u
      );
      if (authorSplit) {
        authors = `${authorSplit[1] || ""}${authorSplit[2] || ""}`
          .replace(/,\s*$/, "")
          .trim() || null;
        venue = authorSplit[3]?.trim() || null;
      } else if (body) {
        authors = body;
      }
    }

    const pub: GoogleScholarPublication = {
      title,
      authors,
      venue,
      year,
      citedBy,
      url: citationUrlForTitle(title, links),
    };
    if (isRealScholarPublication(pub)) pubs.push(pub);
    i = Math.max(cursor, i + 1);
    if (pubs.length >= 200) break;
  }
  return pubs;
}

function parseYears(lines: string[]): Record<string, number> {
  const citedIdx = lines.findIndex((line) => /^cited by$/i.test(line));
  const articlesIdx = lines.findIndex((line) => /^articles$/i.test(line));
  if (citedIdx < 0) return {};
  const slice = lines.slice(citedIdx, articlesIdx > citedIdx ? articlesIdx : citedIdx + 40);
  const years = slice.filter((line) => /^(19|20)\d{2}$/.test(line));
  if (years.length < 2) return {};
  const yearStart = slice.findIndex((line) => line === years[0]);
  const values: number[] = [];
  for (let i = yearStart - 1; i >= 0 && values.length < years.length; i -= 1) {
    const n = cleanNum(slice[i]);
    if (n == null) {
      if (values.length) break;
      continue;
    }
    values.unshift(n);
  }
  const out: Record<string, number> = {};
  if (values.length === years.length) {
    years.forEach((year, idx) => {
      out[year] = values[idx]!;
    });
  }
  return out;
}

function trustedYearMap(
  years: Record<string, number>,
  citationsAll: number | null
): Record<string, number> {
  const sum = Object.values(years).reduce((total, n) => total + n, 0);
  if (!Object.keys(years).length) return {};
  if (citationsAll != null && sum > citationsAll) return {};
  return years;
}

/** Parse a Windows accessibility dump of a public Scholar citations profile. */
export function parseScholarAccessibilityDump(
  dump: ScholarAccessibilityDump
): GoogleScholarDomMetrics | null {
  const lines = linesOf(dump.text);
  if (!lines.some((line) => /^cited by$/i.test(line))) return null;
  if (lines.some((line) => /not a robot|unusual traffic/i.test(line))) return null;

  const citations = metricPair(lines, /^citations$/i);
  const hIndex = metricPair(lines, /^h-?index$/i);
  const i10 = metricPair(lines, /^i10-?index$/i);
  const followIdx = lines.findIndex((line) => /^follow$/i.test(line));
  const displayName =
    followIdx >= 0 ? lines[followIdx + 1] || lines[followIdx + 2] || null : null;
  const affiliation =
    followIdx >= 0
      ? [lines[followIdx + 3], lines[followIdx + 4]]
          .filter((part) => part && !/^verified email/i.test(part) && !/^homepage$/i.test(part))
          .join(" ")
          .replace(/\s+,/g, ",")
          .trim() || null
      : null;
  const verified = dump.text.match(/Verified email at\s+([a-z0-9.-]+\.[a-z]{2,})/i);
  const interests: string[] = [];
  const articlesIdx = lines.findIndex((line) => /^articles$/i.test(line));
  if (articlesIdx > 0) {
    for (let i = Math.max(0, articlesIdx - 8); i < articlesIdx; i += 1) {
      const line = lines[i]!;
      if (
        /^(homepage|follow|articles)$/i.test(line) ||
        /^verified email/i.test(line) ||
        line === displayName ||
        (affiliation && affiliation.includes(line))
      ) {
        continue;
      }
      if (line.length >= 3 && line.length <= 40) interests.push(line);
    }
  }

  const publications = parsePublications(lines, dump.links ?? []);
  if (
    citations.all == null &&
    hIndex.all == null &&
    i10.all == null &&
    publications.length === 0
  ) {
    return null;
  }

  return {
    displayName,
    affiliation,
    verifiedEmail: verified?.[1] ?? null,
    interests: [...new Set(interests)],
    citationsAll: citations.all,
    citationsRecent: citations.recent,
    hIndexAll: hIndex.all,
    hIndexRecent: hIndex.recent,
    i10IndexAll: i10.all,
    i10IndexRecent: i10.recent,
    citationsByYear: trustedYearMap(parseYears(lines), citations.all),
    publications,
    publicationsTruncated: false,
  };
}
