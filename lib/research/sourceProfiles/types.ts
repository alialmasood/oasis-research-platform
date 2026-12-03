export type IndependentSource = "ORCID" | "SCOPUS" | "WEB_OF_SCIENCE";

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

export type ScopusPayload = {
  source: "SCOPUS";
  externalId: string;
  profileUrl: string;
  displayName: string | null;
  citationsCount: NullableMetric;
  citingDocumentsCount: NullableMetric;
  documentsCount: NullableMetric;
  hIndex: NullableMetric;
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

export type ClarivatePayload = {
  source: "WEB_OF_SCIENCE";
  externalId: string;
  profileUrl: string;
  displayName: string | null;
  core: ClarivateCoreMetrics;
  profileSummary: ClarivateProfileSummary;
  apiNotes: string[];
};

export type SourcePayload = OrcidPayload | ScopusPayload | ClarivatePayload;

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
