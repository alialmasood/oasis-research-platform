/**
 * Parse ResearchGate profile text (browser Save-as-TXT / body.innerText / HTML).
 * Layout-independent — preferred over brittle CSS-only scraping.
 */
import type { ResearchGateItem } from "./types";

export type ParsedResearchGateProfile = {
  displayName: string | null;
  affiliation: string | null;
  position: string | null;
  verified: boolean;
  researchInterestScore: number | null;
  citations: number | null;
  hIndex: number | null;
  reads: number | null;
  researchItemsCount: number | null;
  items: ResearchGateItem[];
  itemsTruncated: boolean;
};

function cleanNum(raw: string | undefined | null): number | null {
  if (!raw) return null;
  const n = Number(String(raw).replace(/,/g, "").trim());
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
}

function cleanDec(raw: string | undefined | null): number | null {
  if (!raw) return null;
  const n = Number(String(raw).replace(/,/g, "").trim());
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** Scholar/RG TXT exports often break URLs across lines inside <...>. */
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

function extractUrl(line: string): {
  text: string;
  url: string | null;
} {
  const m = line.match(/^(.*?)<(https?:\/\/[^>]+)>(.*)$/i);
  if (m) {
    return {
      text: `${m[1] || ""} ${m[3] || ""}`.replace(/\s+/g, " ").trim(),
      url: m[2]!.trim(),
    };
  }
  const m2 = line.match(/^(.*?)\s+(https?:\/\/\S+)(.*)$/i);
  if (m2) {
    return {
      text: `${m2[1] || ""} ${m2[3] || ""}`.replace(/\s+/g, " ").trim(),
      url: m2[2]!.trim(),
    };
  }
  return { text: line, url: null };
}

function absRgUrl(href: string): string {
  const h = String(href || "").trim();
  if (!h) return "";
  if (/^https?:\/\//i.test(h)) return h;
  if (h.startsWith("/")) return `https://www.researchgate.net${h}`;
  return `https://www.researchgate.net/${h}`;
}

function monthYearToParts(raw: string): {
  publicationDate: string | null;
  year: number | null;
} {
  const m = String(raw || "").match(
    /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+((?:19|20)\d{2})\b/i
  );
  if (!m) {
    const y = String(raw || "").match(/\b((?:19|20)\d{2})\b/);
    return {
      publicationDate: y ? y[1]! : null,
      year: y ? cleanNum(y[1]) : null,
    };
  }
  const publicationDate = `${m[1]} ${m[2]}`.replace(/\s+/g, " ");
  return { publicationDate, year: cleanNum(m[2]) };
}

function classifyMetricLabel(
  line: string
):
  | "researchInterestScore"
  | "citations"
  | "hIndex"
  | "reads"
  | "researchItemsCount"
  | null {
  const t = line.replace(/^\*+|\*+$/g, "").trim();
  if (/^Research\s*Interest(?:\s*Score)?$/i.test(t)) return "researchInterestScore";
  if (/^Citations?$/i.test(t)) return "citations";
  if (/^h-?\s*index$/i.test(t)) return "hIndex";
  if (/^Reads?$/i.test(t)) return "reads";
  if (/^Publications?$/i.test(t) || /^Research$/i.test(t)) {
    return "researchItemsCount";
  }
  return null;
}

function parseHeaderMetrics(text: string): {
  researchInterestScore: number | null;
  citations: number | null;
  hIndex: number | null;
  reads: number | null;
  researchItemsCount: number | null;
} {
  const body = String(text || "");
  const lines = normalizeLines(body);
  const out: {
    researchInterestScore: number | null;
    citations: number | null;
    hIndex: number | null;
    reads: number | null;
    researchItemsCount: number | null;
  } = {
    researchInterestScore: null,
    citations: null,
    hIndex: null,
    reads: null,
    researchItemsCount: null,
  };

  const setMetric = (
    key: keyof typeof out,
    raw: string | null | undefined,
    decimal = false
  ) => {
    if (out[key] != null || raw == null) return;
    const n = decimal ? cleanDec(raw) : cleanNum(raw);
    if (n != null) out[key] = n;
  };

  // Parenthetical counts win early: Publications (17) / Research (12)
  setMetric(
    "researchItemsCount",
    body.match(/\bPublications?\s*\(\s*([0-9][0-9,]*)\s*\)/i)?.[1]
  );
  setMetric(
    "researchItemsCount",
    body.match(/\bResearch\s*\(\s*([0-9][0-9,]*)\s*\)/i)?.[1]
  );

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] || "";
    const next = lines[i + 1] || "";
    const bareNum = line.match(/^([0-9][0-9,]*(?:\.[0-9]+)?)$/);
    const nextLabel = classifyMetricLabel(next);
    const thisLabel = classifyMetricLabel(line);

    // About-card style: value then label
    if (bareNum && nextLabel) {
      setMetric(
        nextLabel,
        bareNum[1],
        nextLabel === "researchInterestScore"
      );
      i += 1;
      continue;
    }

    // Header-card style: label then value
    if (thisLabel) {
      const nextNum = next.match(/^([0-9][0-9,]*(?:\.[0-9]+)?)$/);
      if (nextNum) {
        setMetric(
          thisLabel,
          nextNum[1],
          thisLabel === "researchInterestScore"
        );
        i += 1;
        continue;
      }
      const same = line.match(
        /^(Research\s*Interest(?:\s*Score)?|Citations?|h-?\s*index|Reads?|Publications?|Research)\s*[:\-]?\s*([0-9][0-9,]*(?:\.[0-9]+)?)\s*$/i
      );
      if (same) {
        const label = classifyMetricLabel(same[1] || "");
        if (label) {
          setMetric(label, same[2], label === "researchInterestScore");
        }
      }
    }
  }

  return out;
}

function parseProfileHeader(lines: string[]): {
  displayName: string | null;
  affiliation: string | null;
  position: string | null;
  verified: boolean;
} {
  let displayName: string | null = null;
  let affiliation: string | null = null;
  let position: string | null = null;
  let verified = false;

  for (let i = 0; i < Math.min(lines.length, 80); i += 1) {
    const line = lines[i] || "";
    if (/\bVerified\b/i.test(line)) verified = true;

    // Prefer doubled name (common in RG TXT)
    if (
      !displayName &&
      line.length > 3 &&
      line.length < 90 &&
      lines[i + 1] === line &&
      !/Home|University|College|About|Publications|Network|Contact/i.test(line)
    ) {
      displayName = line;
    }

    if (/Faculty Member|Lecturer|Professor|Researcher|Assistant/i.test(line)) {
      const { text } = extractUrl(line);
      if (/at\s+/i.test(text) || /Faculty|Lecturer|Professor/i.test(text)) {
        position = position || text.replace(/^\*\s*/, "").trim();
        const at = text.match(/\bat\s+(.+)$/i);
        if (at) affiliation = affiliation || at[1]!.trim();
      }
    }

    if (
      !affiliation &&
      /University of|College of|Institute|Hospital/i.test(line) &&
      line.length < 120
    ) {
      const { text } = extractUrl(line);
      if (!/^Home$/i.test(text)) affiliation = text;
    }
  }

  if (!displayName) {
    for (const line of lines.slice(0, 40)) {
      if (
        line.length > 4 &&
        line.length < 90 &&
        !/Home|University|College|About|Publications|Network|Contact|Verified|Join|Log in/i.test(
          line
        ) &&
        !/^https?:/i.test(line) &&
        !/researchgate\.net/i.test(line)
      ) {
        displayName = extractUrl(line).text;
        break;
      }
    }
  }

  return { displayName, affiliation, position, verified };
}

const PUB_TYPES =
  /^(Article|Corrigendum|Preprint|Chapter|Conference Paper|Data|Thesis|Book|Poster|Presentation|Technical Report|Research)$/i;

function isNoiseAroundPubs(line: string): boolean {
  return /^(About|Network|Current institution|Current position|Additional affiliations|Top co-authors|Lab members|Cited By|Advertisement|Join ResearchGate|Skills and expertise|Followers|Following)$/i.test(
    line
  );
}

function parsePublications(text: string): {
  items: ResearchGateItem[];
  truncated: boolean;
} {
  const joined = joinBrokenAngleUrls(text);
  const lines = normalizeLines(joined);
  const items: ResearchGateItem[] = [];

  // Collect publication anchors: title <.../publication/ID...>
  type Hit = { lineIdx: number; title: string; url: string };
  const hits: Hit[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] || "";
    const { text: titlePart, url } = extractUrl(line);
    if (!url || !/researchgate\.net\/publication\/\d+/i.test(url)) continue;
    // Skip "View" links that repeat the same URL without a real title
    if (/^View$/i.test(titlePart)) continue;
    if (/^Figure\s+\d+/i.test(titlePart)) continue;
    let title = titlePart;
    // Title may wrap onto previous non-URL lines
    if ((!title || title.length < 12) && i > 0) {
      const prevParts: string[] = [];
      for (let j = i - 1; j >= Math.max(0, i - 4); j -= 1) {
        const prev = lines[j] || "";
        if (
          extractUrl(prev).url ||
          /^Figure\s+\d+/i.test(prev) ||
          PUB_TYPES.test(prev) ||
          isNoiseAroundPubs(prev) ||
          /^Publications/i.test(prev)
        ) {
          break;
        }
        prevParts.unshift(extractUrl(prev).text);
      }
      title = [...prevParts, title].filter(Boolean).join(" ").trim();
    }
    title = title.replace(/\s+/g, " ").trim();
    if (!title || title.length < 8) continue;
    if (/^(View|Download|Request|Full-text)/i.test(title)) continue;
    hits.push({ lineIdx: i, title, url });
  }

  // Deduplicate by publication id / title
  const seen = new Set<string>();
  for (let h = 0; h < hits.length; h += 1) {
    const hit = hits[h]!;
    const idMatch = hit.url.match(/\/publication\/(\d+)/i);
    const key = idMatch?.[1] || hit.title.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const nextIdx = h + 1 < hits.length ? hits[h + 1]!.lineIdx : lines.length;
    const block = lines.slice(hit.lineIdx + 1, nextIdx);

    let type: string | null = null;
    let publicationDate: string | null = null;
    let year: number | null = null;
    const authors: string[] = [];
    let description: string | null = null;
    let venue: string | null = null;
    let reads: number | null = null;
    let citations: number | null = null;

    for (let i = 0; i < block.length; i += 1) {
      const raw = block[i] || "";
      const { text: t, url } = extractUrl(raw);

      if (PUB_TYPES.test(t)) {
        type = t;
        continue;
      }
      if (/^Full-text available$/i.test(t)) continue;
      if (/^\*$/.test(t)) continue;

      if (/^\*?\s*(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/i.test(t)) {
        const parts = monthYearToParts(t.replace(/^\*\s*/, ""));
        publicationDate = parts.publicationDate;
        year = parts.year;
        continue;
      }

      const readsM = t.match(/^([0-9][0-9,]*)\s*Reads?$/i);
      if (readsM) {
        reads = cleanNum(readsM[1]);
        continue;
      }
      const citM = t.match(/^([0-9][0-9,]*)\s*Citations?$/i);
      if (citM) {
        citations = cleanNum(citM[1]);
        continue;
      }

      if (
        url &&
        (/\/profile\//i.test(url) || /\/scientific-contributions\//i.test(url))
      ) {
        const name = t.replace(/\s+/g, " ").trim();
        if (
          name &&
          name.length > 1 &&
          name.length < 90 &&
          !authors.includes(name)
        ) {
          authors.push(name);
        }
        continue;
      }

      if (/^View$/i.test(t) && url) continue;
      if (/^Figure\s+\d+/i.test(t)) continue;
      if (isNoiseAroundPubs(t)) break;

      // Journal / venue: short line after date, before authors
      if (
        !venue &&
        !url &&
        publicationDate &&
        authors.length === 0 &&
        t.length > 3 &&
        t.length < 120 &&
        !/^(Background|Objective|Methods|Introduction|Abstract|General Background)/i.test(
          t
        )
      ) {
        venue = t;
        continue;
      }

      if (
        !description &&
        t.length > 60 &&
        /^(Background|Objective|Methods|Introduction|Abstract|General Background|To assess|The |This |A )/i.test(
          t
        )
      ) {
        description = t.slice(0, 600);
        continue;
      }
      if (
        !description &&
        t.length > 100 &&
        authors.length > 0 &&
        !url
      ) {
        description = t.slice(0, 600);
      }
    }

    items.push({
      title: hit.title,
      publicationDate,
      year,
      reads,
      citations,
      url: hit.url,
      type,
      authors: authors.slice(0, 16),
      description,
    });

    if (items.length >= 200) {
      return { items, truncated: true };
    }
  }

  const truncated =
    /Show more|Load more|See all/i.test(text) || items.length >= 200;
  return { items, truncated };
}

/** Direct HTML publication anchors. */
export function parseResearchGatePublicationsFromHtml(
  html: string
): ResearchGateItem[] {
  const out: ResearchGateItem[] = [];
  const seen = new Set<string>();
  const re =
    /href=["']([^"']*\/publication\/\d+[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) && out.length < 200) {
    const url = absRgUrl(m[1] || "");
    const title = String(m[2] || "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!title || title.length < 8) continue;
    if (/^(View|Download|Request|Full-text|Figure)/i.test(title)) continue;
    const id = url.match(/\/publication\/(\d+)/i)?.[1] || title.toLowerCase();
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({
      title,
      publicationDate: null,
      year: null,
      reads: null,
      citations: null,
      url: url || null,
      type: null,
      authors: [],
      description: null,
    });
  }
  return out;
}

/**
 * Full ResearchGate profile parse from TXT / innerText.
 */
export function parseResearchGateProfileText(
  rawText: string
): ParsedResearchGateProfile | null {
  const original = String(rawText || "").replace(/\u00a0/g, " ");
  if (!original.trim()) return null;
  const text = joinBrokenAngleUrls(original);
  const lines = normalizeLines(text);
  const metrics = parseHeaderMetrics(text);
  const header = parseProfileHeader(lines);
  const pubs = parsePublications(text);

  if (
    metrics.researchInterestScore == null &&
    metrics.citations == null &&
    metrics.hIndex == null &&
    metrics.reads == null &&
    metrics.researchItemsCount == null &&
    pubs.items.length === 0
  ) {
    return null;
  }

  return {
    displayName: header.displayName,
    affiliation: header.affiliation,
    position: header.position,
    verified: header.verified,
    researchInterestScore: metrics.researchInterestScore,
    citations: metrics.citations,
    hIndex: metrics.hIndex,
    reads: metrics.reads,
    researchItemsCount:
      metrics.researchItemsCount ??
      (pubs.items.length > 0 ? pubs.items.length : null),
    items: pubs.items,
    itemsTruncated: pubs.truncated,
  };
}
