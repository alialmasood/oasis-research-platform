export type PublicationSourceKind =
  | "openalex"
  | "orcid"
  | "semanticscholar"
  | "local"
  | "scopus"
  | "webofscience"
  | "googlescholar";

export type ExtractedPublication = {
  title: string;
  year: number | null;
  citedByCount: number;
  doi: string | null;
  venue?: string | null;
  openAlexUrl: string | null;
  url: string | null;
  sources: PublicationSourceKind[];
  categories: string[];
};

const SOURCE_LABELS_AR: Record<PublicationSourceKind, string> = {
  openalex: "OpenAlex",
  orcid: "ORCID",
  semanticscholar: "Semantic Scholar",
  local: "محلي",
  scopus: "Scopus",
  webofscience: "Web of Science",
  googlescholar: "Google Scholar",
};

const SOURCE_LABELS_EN: Record<PublicationSourceKind, string> = {
  openalex: "OpenAlex",
  orcid: "ORCID",
  semanticscholar: "Semantic Scholar",
  local: "Local",
  scopus: "Scopus",
  webofscience: "Web of Science",
  googlescholar: "Google Scholar",
};

export function formatPublicationSources(
  sources: PublicationSourceKind[],
  locale: "ar" | "en" = "ar"
): string {
  const map = locale === "en" ? SOURCE_LABELS_EN : SOURCE_LABELS_AR;
  return sources
    .filter((s) => s !== "local")
    .map((s) => map[s] ?? s)
    .join(" · ");
}

/** منشورات خارجية غير مكررة مع البحوث اليدوية */
export function filterExtractedOnly(
  works: ExtractedPublication[]
): ExtractedPublication[] {
  return works.filter(
    (w) =>
      Boolean(w.title?.trim()) &&
      Array.isArray(w.sources) &&
      !w.sources.includes("local")
  );
}
