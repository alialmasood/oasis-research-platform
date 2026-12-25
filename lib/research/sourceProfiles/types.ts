export type IndependentSource =
  | "ORCID"
  | "SCOPUS"
  | "RESEARCHGATE"
  | "GOOGLE_SCHOLAR"
  | "OPENALEX"
  | "WEB_OF_SCIENCE";

export type SourceFetchStatus =
  | "READY"
  | "MISSING_LINK"
  | "UNAVAILABLE"
  | "ERROR"
  | "SYNCING"
  | "STALE";

export type NullableMetric = {
  value: number | null;
  available: boolean;
  reason: string | null;
};

export type OrcidWorkRecord = {
  putCode: string | null;
  title: string;
  publicationDate: string | null;
  year: number | null;
  journal: string | null;
  type: string | null;
  doi: string | null;
  eid: string | null;
  issn: string | null;
  contributors: string[];
  url: string | null;
  extra: Record<string, string | null>;
};

export type OrcidPayload = {
  source: "ORCID";
  externalId: string;
  profileUrl: string;
  totalWorks: number;
  works: OrcidWorkRecord[];
};

export type ScopusDocumentRecord = {
  title: string;
  year: number | null;
  coverDate: string | null;
  doi: string | null;
  eid: string | null;
  /** Per-document cited-by from Scopus Search (not author-level metric). */
  citedByCount: number | null;
  publicationName: string | null;
  aggregationType: string | null;
  url: string | null;
};

export type ScopusPayload = {
  source: "SCOPUS";
  externalId: string;
  profileUrl: string;
  displayName: string | null;
  /** Official author-level Citations Count from Author Retrieval. */
  citationsCount: NullableMetric;
  /** Official Citing Documents Count from Author Retrieval. */
  citingDocumentsCount: NullableMetric;
  /** Official Documents Count from Author Retrieval. */
  documentsCount: NullableMetric;
  /** Official H-Index from Author Retrieval — never locally calculated. */
  hIndex: NullableMetric;
  /**
   * author_retrieval = Elsevier Author Retrieval METRICS.
   * screenshot_dom = Preview page body/DOM text (preferred capture fallback).
   * screenshot_ocr = digit ROI OCR when text/DOM incomplete.
   * unavailable = no metrics obtained.
   */
  metricsSource:
    | "author_retrieval"
    | "screenshot_dom"
    | "screenshot_ocr"
    | "unavailable";
  documents: ScopusDocumentRecord[];
  documentsTotalReported: number | null;
  documentsRetrieved: number;
  documentsTruncated: boolean;
  documentsError: string | null;
  notes: string[];
};

export type ClarivateCoreMetrics = {
  hIndex: NullableMetric;
  publications: NullableMetric;
  sumTimesCited: NullableMetric;
  citingArticles: NullableMetric;
  sumTimesCitedWithoutSelf: NullableMetric;
  citingArticlesWithoutSelf: NullableMetric;
  sumTimesCitedByPatents: NullableMetric;
  citingPatents: NullableMetric;
  sumTimesCitedByPolicy: NullableMetric;
  citingPolicyDocuments: NullableMetric;
};

export type ClarivateProfileSummary = {
  totalDocuments: NullableMetric;
  publicationsIndexedInWos: NullableMetric;
  coreCollectionPublications: NullableMetric;
  preprints: NullableMetric;
  dissertationsOrTheses: NullableMetric;
  nonIndexedPublications: NullableMetric;
  verifiedPeerReviews: NullableMetric;
  verifiedEditorRecords: NullableMetric;
  awardedGrants: NullableMetric;
};

/** One document row from a Web of Science researcher profile. */
export type ClarivateDocument = {
  title: string;
  authors: string | null;
  venue: string | null;
  year: number | null;
  publicationDate: string | null;
  type: string | null;
  url: string | null;
  referencesCount: number | null;
};

export type ClarivatePayload = {
  source: "WEB_OF_SCIENCE";
  externalId: string;
  profileUrl: string;
  displayName: string | null;
  affiliation: string | null;
  /** Web of Science ResearcherID when shown on the page */
  researcherId: string | null;
  orcid: string | null;
  core: ClarivateCoreMetrics;
  profileSummary: ClarivateProfileSummary;
  documents: ClarivateDocument[];
  documentsRetrieved: number;
  documentsTruncated: boolean;
  /**
   * researcher_api = Clarivate Researcher API.
   * screenshot_dom = Metrics/TXT from author page (text-first capture).
   * unavailable = no metrics obtained.
   */
  metricsSource: "researcher_api" | "screenshot_dom" | "unavailable";
  apiNotes: string[];
};

/** One publication row from a Google Scholar citations profile. */
export type GoogleScholarPublication = {
  title: string;
  authors: string | null;
  venue: string | null;
  year: number | null;
  citedBy: number | null;
  url: string | null;
};

export type GoogleScholarPayload = {
  source: "GOOGLE_SCHOLAR";
  externalId: string;
  profileUrl: string;
  displayName: string | null;
  affiliation: string | null;
  /** e.g. uobasrah.edu.iq from "Verified email at …" */
  verifiedEmail: string | null;
  interests: string[];
  citationsAll: NullableMetric;
  citationsRecent: NullableMetric;
  hIndexAll: NullableMetric;
  hIndexRecent: NullableMetric;
  i10IndexAll: NullableMetric;
  i10IndexRecent: NullableMetric;
  /** e.g. { "2019": 4, "2020": 7, ... } from the citations bar chart */
  citationsByYear: Record<string, number>;
  publications: GoogleScholarPublication[];
  publicationsRetrieved: number;
  publicationsTruncated: boolean;
  metricsSource: "screenshot_dom" | "unavailable";
  notes: string[];
};

/** One research item from ResearchGate profile / Research tab. */
export type ResearchGateItem = {
  title: string;
  publicationDate: string | null;
  year: number | null;
  reads: number | null;
  citations: number | null;
  url: string | null;
  type: string | null;
  authors: string[];
  description: string | null;
};

/** Profile header metrics + research list from ResearchGate (DOM / screenshot). */
export type ResearchGatePayload = {
  source: "RESEARCHGATE";
  externalId: string;
  profileUrl: string;
  displayName: string | null;
  affiliation: string | null;
  position: string | null;
  verified: boolean;
  /** e.g. 3.0 — may be fractional */
  researchInterestScore: NullableMetric;
  citations: NullableMetric;
  hIndex: NullableMetric;
  /** Profile-level Reads (About / Overview) */
  reads: NullableMetric;
  /** Count from Research (N) / Publications (N) tab */
  researchItemsCount: NullableMetric;
  items: ResearchGateItem[];
  itemsRetrieved: number;
  itemsTruncated: boolean;
  metricsSource: "screenshot_dom" | "unavailable";
  notes: string[];
};

export type OpenAlexWorkRecord = {
  doi: string;
  title: string;
  year: number | null;
  citedBy: number;
  url: string;
  citationsByYear: Record<string, number>;
};

export type OpenAlexPayload = {
  source: "OPENALEX";
  /** ORCID — OpenAlex is looked up by the researcher's ORCID. */
  externalId: string;
  profileUrl: string;
  displayName: string | null;
  citations: NullableMetric;
  hIndex: NullableMetric;
  i10Index: NullableMetric;
  worksCount: number;
  citationsByYear: Record<string, number>;
  /**
   * author = OpenAlex author profile linked to the ORCID.
   * works = computed by us from the researcher's own DOIs (no linked profile).
   */
  metricsSource: "author" | "works";
  /** DOIs looked up in "works" mode; worksCount of them were found. */
  doisRequested: number;
  works: OpenAlexWorkRecord[];
};

export type SourcePayload =
  | OrcidPayload
  | ScopusPayload
  | ResearchGatePayload
  | GoogleScholarPayload
  | OpenAlexPayload
  | ClarivatePayload;

export type SourceProfileView = {
  source: IndependentSource;
  externalId: string | null;
  profileUrl: string | null;
  status: SourceFetchStatus;
  syncing: boolean;
  fetchedAt: string | null;
  expiresAt: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  payload: SourcePayload | null;
};

export type FetchOutcome = {
  status: Exclude<SourceFetchStatus, "SYNCING" | "STALE">;
  externalId: string;
  errorCode: string | null;
  errorMessage: string | null;
  payload: SourcePayload | null;
  ttlMs?: number;
};
