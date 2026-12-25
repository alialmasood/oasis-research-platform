/**
 * Parse Google Scholar profile text (browser Save-as-TXT / body.innerText).
 * Layout-independent — preferred over brittle CSS-only scraping.
 */
import { isRealScholarPublication } from "./googleScholarValidity";
import type { GoogleScholarPublication } from "./types";

export type ParsedGoogleScholarProfile = {
  displayName: string | null;
  affiliation: string | null;
  verifiedEmail: string | null;
  interests: string[];
  citationsAll: number | null;
  citationsRecent: number | null;
  hIndexAll: number | null;
  hIndexRecent: number | null;
  i10IndexAll: number | null;
  i10IndexRecent: number | null;
  citationsByYear: Record<string, number>;
  publications: GoogleScholarPublication[];
  publicationsTruncated: boolean;
};

function cleanNum(raw: string | undefined | null): number | null {
  if (!raw) return null;
  const n = Number(String(raw).replace(/,/g, "").trim());
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
}

/** Scholar TXT exports often break URLs across lines inside <...>. */
function joinBrokenAngleUrls(text: string): string {
  let out = "";
  let i = 0;
  const src = String(text || "");
  while (i < src.length) {
    if (src[i] === "<" && /^https?:\/\//i.test(src.slice(i + 1, i + 12))) {
      let j = i + 1;
      let buf = "<";
      while (j < src.length && src[j] !== ">") {
        if (src[j] !== "\n" && src[j] !== "\r" && src[j] !== " ") {
          buf += src[j];
        } else if (src[j] === " " && !buf.endsWith("=") && !buf.endsWith("?")) {
          // keep spaces that are not inside query breaks — usually drop newlines only
          // drop whitespace entirely inside URL tags
        }
        j += 1;
      }
      if (src[j] === ">") {
        buf += ">";
        j += 1;
      }
      out += buf;
      i = j;
      continue;
    }
    out += src[i];
    i += 1;
  }
  return out;
}

function normalizeLines(text: string): string[] {
  return String(text || "")
    .replace(/\u00a0/g, " ")
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

function stripJsNoise(line: string): string {
  return line
    .replace(/<javascript:void\(0\)>/gi, "")
    .replace(/javascript:void\(0\)/gi, "")
    .trim();
}

function extractUrl(line: string): {
  text: string;
  url: string | null;
  trailing: string;
} {
  const m = line.match(/^(.*?)<(https?:\/\/[^>]+)>(.*)$/i);
  if (m) {
    return {
      text: `${m[1] || ""} ${m[3] || ""}`.replace(/\s+/g, " ").trim(),
      url: m[2]!.trim(),
      trailing: (m[3] || "").trim(),
    };
  }
  const m2 = line.match(/^(.*?)\s+(https?:\/\/\S+)(.*)$/i);
  if (m2) {
    return {
      text: `${m2[1] || ""} ${m2[3] || ""}`.replace(/\s+/g, " ").trim(),
      url: m2[2]!.trim(),
      trailing: (m2[3] || "").trim(),
    };
  }
  return { text: line, url: null, trailing: "" };
}

function parseMetricsTable(text: string): {
  citationsAll: number | null;
  citationsRecent: number | null;
  hIndexAll: number | null;
  hIndexRecent: number | null;
  i10IndexAll: number | null;
  i10IndexRecent: number | null;
} {
  // TXT form:
  // Citations <...>  69  61
  // h-index <...>    6   6
  // i10-index <...>  2   1
  const pick = (label: RegExp) => {
    const re = new RegExp(
      label.source +
        String.raw`(?:\s*<[^>]*>)?\s+([0-9][0-9,]*)(?:\s+([0-9][0-9,]*))?`,
      "i"
    );
    const m = text.match(re);
    return {
      all: cleanNum(m?.[1]),
      recent: cleanNum(m?.[2]),
    };
  };

  const citations = pick(/Citations/);
  const h = pick(/h-?\s*index/);
  const i10 = pick(/i10-?\s*index/);

  // Compact single-line fallback: "Citations 69 61"
  const compactCit = text.match(
    /\bCitations\b[^\d]{0,40}(\d{1,7})\s+(\d{1,7})/i
  );
  const compactH = text.match(/\bh-?\s*index\b[^\d]{0,40}(\d{1,7})\s+(\d{1,7})/i);
  const compactI10 = text.match(
    /\bi10-?\s*index\b[^\d]{0,40}(\d{1,7})\s+(\d{1,7})/i
  );

  return {
    citationsAll: citations.all ?? cleanNum(compactCit?.[1]),
    citationsRecent: citations.recent ?? cleanNum(compactCit?.[2]),
    hIndexAll: h.all ?? cleanNum(compactH?.[1]),
    hIndexRecent: h.recent ?? cleanNum(compactH?.[2]),
    i10IndexAll: i10.all ?? cleanNum(compactI10?.[1]),
    i10IndexRecent: i10.recent ?? cleanNum(compactI10?.[2]),
  };
}

function parseCitationsByYear(text: string): Record<string, number> {
  const out: Record<string, number> = {};
  const cleaned = String(text || "").replace(/javascript:void\(0\)/gi, " ");
  // Glued years: 201620172018...2026
  const glued = cleaned.match(/(?:19|20)\d{2}(?:(?:19|20)\d{2}){3,}/);
  if (!glued) return out;
  const years: string[] = [];
  const blob = glued[0];
  for (let i = 0; i + 4 <= blob.length; i += 4) {
    years.push(blob.slice(i, i + 4));
  }
  if (years.length < 3) return out;

  // Bar heights often start with a digit glued after the last year ("...20261"),
  // then continue as separate numbers.
  let afterStart = (glued.index ?? 0) + blob.length;
  const nums: number[] = [];
  if (/^\d/.test(cleaned.slice(afterStart))) {
    const m = cleaned.slice(afterStart).match(/^(\d{1,3})/);
    if (m) {
      const n = cleanNum(m[1]);
      if (n != null) nums.push(n);
      afterStart += m[1]!.length;
    }
  }
  const after = cleaned.slice(afterStart, afterStart + 220);
  for (const m of after.matchAll(/\b(\d{1,3})\b/g)) {
    const n = cleanNum(m[1]);
    if (n != null) nums.push(n);
  }

  if (nums.length === years.length) {
    years.forEach((y, i) => {
      out[y] = nums[i]!;
    });
    return out;
  }

  // Fewer bars than year labels → align to the most recent years.
  if (nums.length >= 3 && nums.length <= years.length) {
    const start = years.length - nums.length;
    for (let i = 0; i < start; i += 1) out[years[i]!] = 0;
    for (let i = 0; i < nums.length; i += 1) {
      out[years[start + i]!] = nums[i]!;
    }
  }
  return out;
}

function parseProfileHeader(lines: string[]): {
  displayName: string | null;
  affiliation: string | null;
  verifiedEmail: string | null;
  interests: string[];
} {
  let displayName: string | null = null;
  let affiliation: string | null = null;
  let verifiedEmail: string | null = null;
  const interests: string[] = [];

  // Find "Follow" then name, or a doubled name line pattern.
  for (let i = 0; i < lines.length; i += 1) {
    const line = stripJsNoise(lines[i]!);
    if (/^Follow$/i.test(line)) {
      const n1 = stripJsNoise(lines[i + 1] || "");
      const n2 = stripJsNoise(lines[i + 2] || "");
      if (n1 && n2 && n1 === n2) {
        displayName = n1;
        const aff = stripJsNoise(lines[i + 3] || "");
        const { text: affText } = extractUrl(aff);
        if (affText && !/^Verified email/i.test(affText)) {
          affiliation = affText.replace(/\s*,\s*/g, ", ").trim();
        }
        const ver = stripJsNoise(lines[i + 4] || "");
        const vm = ver.match(/Verified email at\s+(\S+)/i);
        if (vm) verifiedEmail = vm[1]!.replace(/[>,].*$/, "").trim();
        const interestLine = stripJsNoise(lines[i + 5] || "");
        const { text: interestText } = extractUrl(interestLine);
        if (
          interestText &&
          !/^Articles$/i.test(interestText) &&
          !/^Cited by$/i.test(interestText) &&
          !/^Title$/i.test(interestText)
        ) {
          interests.push(interestText);
        }
        break;
      }
    }
  }

  if (!displayName) {
    // Fallback: line before "College of" / "University"
    for (let i = 0; i < lines.length; i += 1) {
      const line = stripJsNoise(lines[i]!);
      if (/College|University|Institute|Hospital/i.test(line)) {
        const prev = stripJsNoise(lines[i - 1] || "");
        if (prev && prev.length > 3 && !/Follow|Cited|Articles/i.test(prev)) {
          displayName = prev;
          const { text: affText } = extractUrl(line);
          affiliation = affText;
        }
        break;
      }
    }
  }

  if (!verifiedEmail) {
    const m = lines.join("\n").match(/Verified email at\s+([a-z0-9.-]+\.[a-z]{2,})/i);
    if (m) verifiedEmail = m[1]!;
  }

  return { displayName, affiliation, verifiedEmail, interests };
}

function isNoisePubLine(line: string): boolean {
  return /^(Articles|Cited by|Title|Sort|Year|Show more|Privacy|Terms|Help|Follow|Done|Loading|Duplicate citations|Merged citations|Add co-authors|Co-authors|New articles|Email address|Citations per year|All|Since\s+\d{4})$/i.test(
    line
  );
}

function parsePublications(text: string): {
  publications: GoogleScholarPublication[];
  truncated: boolean;
} {
  const lines = normalizeLines(text).map(stripJsNoise).filter(Boolean);
  const publications: GoogleScholarPublication[] = [];
  const push = (p: GoogleScholarPublication) => {
    if (isRealScholarPublication(p)) publications.push(p);
  };

  // Start after header "Title" / "Cited by" table region.
  let start = lines.findIndex(
    (l, idx) =>
      /^Title$/i.test(l) &&
      idx + 1 < lines.length &&
      /Sort|Cited by|Year/i.test(lines[idx + 1] || "")
  );
  if (start < 0) {
    start = lines.findIndex((l) => /view_op=view_citation/i.test(l));
    // Title often wraps onto the line before the citation URL.
    if (start > 0) {
      const prev = lines[start - 1] || "";
      if (
        prev.length > 20 &&
        !isNoisePubLine(prev) &&
        !/Verified email|College|University|Follow/i.test(prev) &&
        !/view_op=view_citation/i.test(prev)
      ) {
        start -= 1;
      }
    }
  } else {
    // skip Title/Sort/Cited by/Year chrome
    while (
      start < lines.length &&
      /^(Title|Sort|Cited by|Year|Sort by)/i.test(lines[start] || "")
    ) {
      start += 1;
    }
  }
  if (start < 0) start = 0;

  const chunk = lines.slice(start);
  let i = 0;
  while (i < chunk.length) {
    let line = chunk[i] || "";
    if (
      isNoisePubLine(line) ||
      /^Articles\s+\d/i.test(line) ||
      /^Show more/i.test(line) ||
      /^Privacy/i.test(line)
    ) {
      break;
    }

    // Accumulate title until citation URL appears (TXT export),
    // or stop after the first line when next looks like authors (Playwright innerText).
    let titleParts: string[] = [];
    let url: string | null = null;
    while (i < chunk.length) {
      const cur = chunk[i] || "";
      if (isNoisePubLine(cur) && titleParts.length === 0) {
        i += 1;
        continue;
      }
      const extracted = extractUrl(cur);
      titleParts.push(extracted.text);
      if (
        extracted.url &&
        /view_op=view_citation|citation_for_view=/i.test(extracted.url)
      ) {
        url = extracted.url;
        i += 1;
        break;
      }
      // Stop title accumulation if we hit a cited-by/year row early.
      if (/^\d{1,5}\s+\d{4}$/.test(cur) || /^\d{4}$/.test(cur)) {
        titleParts.pop();
        break;
      }
      i += 1;
      if (titleParts.join(" ").length > 400) break;
      // innerText mode: titles are usually one visual line; next is authors.
      if (!url && titleParts.length >= 1) {
        const next = chunk[i] || "";
        if (
          next &&
          !/view_op=view_citation|citation_for_view=/i.test(next) &&
          !/^https?:\/\//i.test(next)
        ) {
          break;
        }
      }
    }

    const title = titleParts.join(" ").replace(/\s+/g, " ").trim();
    if (!title || title.length < 8) {
      i += 1;
      continue;
    }

    const authors = (chunk[i] || "").trim() || null;
    if (authors && !isNoisePubLine(authors)) i += 1;
    else {
      // invalid block
      continue;
    }

    // Venue may wrap across lines until we hit citedBy/year row.
    const venueParts: string[] = [];
    while (i < chunk.length) {
      const cur = chunk[i] || "";
      const extracted = extractUrl(cur);
      // cited by + year row: "14 <url> 2014" or "2014" or "\t14\t2014"
      if (
        /^\d{1,6}(\s*<[^>]+>)?\s+\d{4}$/.test(cur) ||
        /^\d{4}$/.test(cur) ||
        /^\d{1,6}$/.test(extracted.text)
      ) {
        break;
      }
      if (/view_op=view_citation/i.test(extracted.url || "")) {
        // next publication started
        break;
      }
      if (isNoisePubLine(cur)) break;
      venueParts.push(extracted.text);
      i += 1;
      if (venueParts.join(" ").length > 300) break;
    }

    let citedBy: number | null = null;
    let year: number | null = null;
    if (i < chunk.length) {
      const cur = chunk[i] || "";
      const extracted = extractUrl(cur);
      const pair = extracted.text.match(/^(\d{1,6})\s+(\d{4})$/);
      const yearOnly = extracted.text.match(/^(\d{4})$/);
      const citedOnly = extracted.text.match(/^(\d{1,6})$/);
      if (pair) {
        citedBy = cleanNum(pair[1]);
        year = cleanNum(pair[2]);
        i += 1;
      } else if (
        citedOnly &&
        /cites=|scholar\?/i.test(extracted.url || "") &&
        /^\d{4}$/.test(extracted.trailing)
      ) {
        citedBy = cleanNum(citedOnly[1]);
        year = cleanNum(extracted.trailing);
        i += 1;
      } else if (yearOnly) {
        year = cleanNum(yearOnly[1]);
        i += 1;
      } else if (citedOnly) {
        citedBy = cleanNum(citedOnly[1]);
        i += 1;
        const yLine = chunk[i] || "";
        const y = extractUrl(yLine).text.match(/^(\d{4})$/);
        if (y) {
          year = cleanNum(y[1]);
          i += 1;
        }
      }
    }

    let venue = venueParts.join(" ").replace(/\s+/g, " ").trim() || null;
    if (venue && year == null) {
      const ym = venue.match(/,\s*((?:19|20)\d{2})\s*$/);
      if (ym) {
        year = cleanNum(ym[1]);
        venue = venue.replace(/,\s*((?:19|20)\d{2})\s*$/, "").trim() || venue;
      }
    }

    // Authors line sanity: skip if it looks like a title of next paper.
    const authorsClean =
      authors &&
      authors.length < 300 &&
      !/view_op=view_citation/i.test(authors)
        ? authors
        : null;

    push({
      title,
      authors: authorsClean,
      venue,
      year,
      citedBy,
      url,
    });

    if (publications.length >= 200) {
      return { publications, truncated: true };
    }
  }

  const truncated = /Articles\s+\d+\s*[–-]\s*\d+\s*Show more/i.test(text);
  return { publications, truncated: truncated || publications.length >= 200 };
}

/**
 * Full Scholar profile parse from TXT / innerText.
 */
export function parseGoogleScholarProfileText(
  rawText: string
): ParsedGoogleScholarProfile | null {
  const original = String(rawText || "").replace(/\u00a0/g, " ");
  // Year chart is often a glued digit strip; parse before URL joining.
  const citationsByYear = parseCitationsByYear(original);
  const text = joinBrokenAngleUrls(original);
  if (!text.trim()) return null;

  const metrics = parseMetricsTable(text);
  const lines = normalizeLines(text);
  const header = parseProfileHeader(lines);
  const pubs = parsePublications(text);

  if (
    metrics.citationsAll == null &&
    metrics.hIndexAll == null &&
    metrics.i10IndexAll == null &&
    pubs.publications.length === 0
  ) {
    return null;
  }

  return {
    displayName: header.displayName,
    affiliation: header.affiliation,
    verifiedEmail: header.verifiedEmail,
    interests: header.interests,
    citationsAll: metrics.citationsAll,
    citationsRecent: metrics.citationsRecent,
    hIndexAll: metrics.hIndexAll,
    hIndexRecent: metrics.hIndexRecent,
    i10IndexAll: metrics.i10IndexAll,
    i10IndexRecent: metrics.i10IndexRecent,
    citationsByYear,
    publications: pubs.publications,
    publicationsTruncated: pubs.truncated,
  };
}
