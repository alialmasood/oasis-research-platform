/**
 * Parse Web of Science researcher profile text (Save-as-TXT / body.innerText).
 */
import type { ClarivateDocument } from "./types";

export type ParsedWosProfile = {
  displayName: string | null;
  affiliation: string | null;
  researcherId: string | null;
  orcid: string | null;
  profileSummary: {
    totalDocuments: number | null;
    publicationsIndexedInWos: number | null;
    coreCollectionPublications: number | null;
    preprints: number | null;
    dissertationsOrTheses: number | null;
    nonIndexedPublications: number | null;
    verifiedPeerReviews: number | null;
    verifiedEditorRecords: number | null;
    awardedGrants: number | null;
  };
  core: {
    hIndex: number | null;
    publications: number | null;
    sumTimesCited: number | null;
    citingArticles: number | null;
    sumTimesCitedWithoutSelf: number | null;
    citingArticlesWithoutSelf: number | null;
    sumTimesCitedByPatents: number | null;
    citingPatents: number | null;
    sumTimesCitedByPolicy: number | null;
    citingPolicyDocuments: number | null;
  };
  documents: ClarivateDocument[];
  documentsTruncated: boolean;
};

function cleanNum(raw: string | undefined | null): number | null {
  if (!raw) return null;
  const n = Number(String(raw).replace(/,/g, "").trim());
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
}

function normalizeLines(text: string): string[] {
  return String(text || "")
    .replace(/\u00a0/g, " ")
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

function joinBrokenAngleUrls(text: string): string {
  let out = "";
  let i = 0;
  const src = String(text || "");
  while (i < src.length) {
    if (src[i] === "<" && /^https?:\/\//i.test(src.slice(i + 1, i + 12))) {
      let j = i + 1;
      let buf = "<";
      while (j < src.length && src[j] !== ">") {
        if (src[j] !== "\n" && src[j] !== "\r" && src[j] !== " ") buf += src[j];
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

function pickLabeled(
  text: string,
  label: string,
  opts?: { gluedOk?: boolean }
): number | null {
  const esc = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // "1 Total documents" or "1\nTotal documents"
  const before = text.match(
    new RegExp(
      String.raw`([0-9][0-9,]*)\s*(?:\n|\r\n|\s)+${esc}\b`,
      "i"
    )
  );
  if (before) return cleanNum(before[1]);
  // "Total documents 1"
  const after = text.match(
    new RegExp(String.raw`\b${esc}\b[ \t]*[:\-]?\s*([0-9][0-9,]*)\b`, "i")
  );
  if (after) return cleanNum(after[1]);
  if (opts?.gluedOk) {
    const glued = text.match(
      new RegExp(String.raw`([0-9][0-9,]*)\s*${esc}\b`, "i")
    );
    if (glued) return cleanNum(glued[1]);
  }
  return null;
}

function pickCoreAboveLabel(lines: string[], label: RegExp): number | null {
  for (let i = 0; i < lines.length; i += 1) {
    if (!label.test(lines[i] || "")) continue;
    const prev = lines[i - 1] || "";
    if (/^[0-9][0-9,]*$/.test(prev)) return cleanNum(prev);
    // same line "0 H-Index"
    const m = (lines[i] || "").match(/^([0-9][0-9,]*)\s+/);
    if (m) return cleanNum(m[1]);
  }
  return null;
}

const CHROME_NAME =
  /^(WOS|Web of Science|Skip|English|Products|apps|Sign In|Register|MENU|Profile|share|Share|create|Identifiers|Metrics|Documents|Peer Review|Open|Legal|Privacy|Cookie|Clarivate|Author|Research|My Web|Submit|correction|You are|Learn More|expand_more)/i;

function looksLikePersonName(line: string): boolean {
  if (!line || line.length < 5 || line.length > 80) return false;
  if (CHROME_NAME.test(line)) return false;
  if (/https?:\/\//i.test(line) || /@/.test(line)) return false;
  // "Mezher, Ali Hussien" or "Ali Hussien Mezher"
  if (/^[A-Z][A-Za-z.'\-]+,\s+[A-Z][A-Za-z.'\-]+(?:\s+[A-Z][A-Za-z.'\-]+)*$/.test(line)) {
    return true;
  }
  return /^[A-Z][A-Za-z.'\-]+(?:\s+[A-Z][A-Za-z.'\-]+){1,5}$/.test(line);
}

function parseHeader(lines: string[]): {
  displayName: string | null;
  affiliation: string | null;
  researcherId: string | null;
  orcid: string | null;
} {
  let displayName: string | null = null;
  let affiliation: string | null = null;
  let researcherId: string | null = null;
  let orcid: string | null = null;

  // Prefer the block just above Identifiers / affiliation.
  const idIdx = lines.findIndex((l) => /^Identifiers$/i.test(l));
  const scanEnd = idIdx > 0 ? idIdx : Math.min(lines.length, 90);
  const scanStart = Math.max(0, scanEnd - 25);

  for (let i = scanStart; i < scanEnd; i += 1) {
    const line = lines[i] || "";
    if (!looksLikePersonName(line)) continue;
    // Prefer "Ali Hussien Mezher" over "Mezher, Ali Hussien"
    if (!/,/.test(line)) {
      displayName = line;
    } else if (!displayName) {
      displayName = line;
    } else if (/,/.test(displayName) && !/,/.test(line)) {
      displayName = line;
    }
  }

  for (let i = 0; i < Math.min(lines.length, 120); i += 1) {
    const line = lines[i] || "";
    if (
      !affiliation &&
      /University|College|Institute|Hospital/i.test(line) &&
      line.length < 160
    ) {
      affiliation = line
        .replace(/([a-z])([A-Z])/g, "$1 $2")
        .replace(/\s+/g, " ")
        .trim();
    }
    if (!researcherId) {
      const glued = line.match(
        /ResearcherID\s*([A-Z]{2,}[A-Z0-9]*-\d{3,}-\d{3,})/i
      );
      if (glued) researcherId = glued[1]!.toUpperCase();
    }
    if (!researcherId) {
      const spaced = line.match(
        /ResearcherID\s+([A-Z0-9][A-Z0-9._-]{3,})/i
      );
      if (spaced) researcherId = spaced[1]!.toUpperCase();
    }
    const om = line.match(
      /orcid\.org\/(\d{4}-\d{4}-\d{4}-\d{3}[\dX])/i
    );
    if (om) orcid = om[1]!;
  }

  if (!researcherId) {
    const blob = lines.join("\n");
    const m = blob.match(/ResearcherID\s*([A-Z]{2,}[A-Z0-9]*-\d{3,}-\d{3,})/i);
    if (m) researcherId = m[1]!.toUpperCase();
  }

  if (!displayName) {
    for (let i = 0; i < Math.min(lines.length, 100); i += 1) {
      const line = lines[i] || "";
      if (looksLikePersonName(line)) {
        displayName = line;
        if (!/,/.test(line)) break;
      }
    }
  }

  return { displayName, affiliation, researcherId, orcid };
}

const DOC_TYPES =
  /^(Published Erratum|Article|Review|Editorial|Letter|Meeting Abstract|Proceeding Paper|Book Chapter|Early Access|Correction|Corrigendum|Data Paper|Retracted Publication)$/i;

function parseDocuments(text: string): {
  documents: ClarivateDocument[];
  truncated: boolean;
} {
  const lines = normalizeLines(joinBrokenAngleUrls(text));
  const docs: ClarivateDocument[] = [];
  const start = lines.findIndex(
    (l) => /^Documents$/i.test(l) || DOC_TYPES.test(l)
  );
  if (start < 0) {
    return {
      documents: [],
      truncated: /Sign In or Register to view more/i.test(text),
    };
  }

  let i = start;
  while (i < lines.length && docs.length < 200) {
    const line = lines[i] || "";
    if (
      /^(Peer Review|Co-authors|Legal Center|Privacy|Cookie|©\s*20\d{2}\s*Clarivate)/i.test(
        line
      )
    ) {
      break;
    }
    if (!DOC_TYPES.test(line)) {
      i += 1;
      continue;
    }
    const type = line;
    i += 1;
    const titleParts: string[] = [];
    while (i < lines.length) {
      const cur = lines[i] || "";
      if (
        DOC_TYPES.test(cur) ||
        /^(Author Position|Filters|Sort by|Peer Review|of \d+|Page size)/i.test(
          cur
        )
      ) {
        break;
      }
      if (
        /,\s*[A-Z]/.test(cur) &&
        titleParts.length > 0 &&
        cur.length < 220 &&
        !/\(\d{4}\)/.test(cur)
      ) {
        // likely authors line
        break;
      }
      if (/^\d{4}(-[A-Za-z]{3}-\d{2})?$/.test(cur)) break;
      if (/^\d+\s*References?$/i.test(cur)) break;
      titleParts.push(cur);
      i += 1;
      if (titleParts.join(" ").length > 500) break;
    }
    const title = titleParts.join(" ").replace(/\s+/g, " ").trim();
    if (!title || title.length < 8) continue;

    let authors: string | null = null;
    if (i < lines.length) {
      const maybeAuthors = lines[i] || "";
      if (
        /[A-Za-z]/.test(maybeAuthors) &&
        (maybeAuthors.includes(";") ||
          maybeAuthors.includes(",") ||
          /\band\b/i.test(maybeAuthors)) &&
        maybeAuthors.length < 400
      ) {
        authors = maybeAuthors;
        i += 1;
      }
    }

    let venue: string | null = null;
    if (i < lines.length) {
      const maybeVenue = lines[i] || "";
      if (
        !/^\d{4}/.test(maybeVenue) &&
        !/^\d+\s*References?/i.test(maybeVenue) &&
        !DOC_TYPES.test(maybeVenue) &&
        maybeVenue.length > 3 &&
        maybeVenue.length < 300
      ) {
        venue = maybeVenue;
        i += 1;
      }
    }

    let publicationDate: string | null = null;
    let year: number | null = null;
    if (i < lines.length) {
      const d = lines[i] || "";
      const dm = d.match(/^((?:19|20)\d{2})(?:-[A-Za-z]{3}-\d{2})?$/);
      if (dm) {
        publicationDate = d;
        year = cleanNum(dm[1]);
        i += 1;
      }
    }

    let referencesCount: number | null = null;
    if (i < lines.length) {
      const r = (lines[i] || "").match(/^(\d+)\s*References?$/i);
      if (r) {
        referencesCount = cleanNum(r[1]);
        i += 1;
      }
    }

    docs.push({
      title,
      authors,
      venue,
      year,
      publicationDate,
      type,
      url: null,
      referencesCount,
    });
  }

  return {
    documents: docs,
    truncated: /Sign In or Register to view more|Viewing up to \d+/i.test(text),
  };
}

export function parseWosProfileText(rawText: string): ParsedWosProfile | null {
  const original = String(rawText || "").replace(/\u00a0/g, " ");
  if (!original.trim()) return null;
  const text = joinBrokenAngleUrls(original);
  const lines = normalizeLines(text);
  const header = parseHeader(lines);

  const profileSummary = {
    totalDocuments: pickLabeled(text, "Total documents"),
    publicationsIndexedInWos: pickLabeled(
      text,
      "Publications indexed in Web of Science"
    ),
    coreCollectionPublications: pickLabeled(
      text,
      "Web of Science Core Collection publications",
      { gluedOk: true }
    ),
    preprints: pickLabeled(text, "Preprints", { gluedOk: true }),
    dissertationsOrTheses: pickLabeled(text, "Dissertations or Theses"),
    nonIndexedPublications: pickLabeled(text, "Non-indexed publications"),
    verifiedPeerReviews: pickLabeled(text, "Verified peer reviews", {
      gluedOk: true,
    }),
    verifiedEditorRecords: pickLabeled(text, "Verified editor records", {
      gluedOk: true,
    }),
    awardedGrants: pickLabeled(text, "Awarded grants", { gluedOk: true }),
  };

  const core = {
    hIndex: pickCoreAboveLabel(lines, /^H-?Index$/i),
    publications: pickCoreAboveLabel(lines, /^Publications$/i),
    sumTimesCited: pickCoreAboveLabel(lines, /^Sum of Times Cited$/i),
    citingArticles: pickCoreAboveLabel(lines, /^Citing Articles$/i),
    sumTimesCitedWithoutSelf: null as number | null,
    citingArticlesWithoutSelf: null as number | null,
    sumTimesCitedByPatents: pickCoreAboveLabel(
      lines,
      /^Sum of Times Cited by Patents$/i
    ),
    citingPatents: pickCoreAboveLabel(lines, /^Citing Patents$/i),
    sumTimesCitedByPolicy: pickCoreAboveLabel(
      lines,
      /^Sum of Times Cited by Policy$/i
    ),
    citingPolicyDocuments: pickCoreAboveLabel(
      lines,
      /^Citing Policy Documents$/i
    ),
  };

  // "without self-citations" pairs — take the number above the qualifier block.
  for (let i = 0; i < lines.length; i += 1) {
    if (/^without self-citations$/i.test(lines[i] || "")) {
      const label = lines[i - 1] || "";
      const num = lines[i - 2] || "";
      const n = /^[0-9][0-9,]*$/.test(num) ? cleanNum(num) : null;
      if (/Sum of Times Cited/i.test(label) && core.sumTimesCitedWithoutSelf == null) {
        core.sumTimesCitedWithoutSelf = n;
      }
      if (/Citing Articles/i.test(label) && core.citingArticlesWithoutSelf == null) {
        core.citingArticlesWithoutSelf = n;
      }
    }
  }

  // Deduplicate: first "Sum of Times Cited" / "Citing Articles" are with-self.
  // Already handled by first-match pickCoreAboveLabel.

  const docs = parseDocuments(text);

  const hasAny =
    Object.values(profileSummary).some((v) => v != null) ||
    Object.values(core).some((v) => v != null) ||
    docs.documents.length > 0 ||
    Boolean(header.displayName);

  if (!hasAny) return null;

  return {
    ...header,
    profileSummary,
    core,
    documents: docs.documents,
    documentsTruncated: docs.truncated,
  };
}
