import type {
  BibliometricSource,
  MetricCompleteness,
  TruncationStatus,
} from "../types";

export type AdapterAvailability =
  | "AVAILABLE"
  | "UNAVAILABLE"
  | "ERROR"
  | "RATE_LIMITED"
  | "UNSUPPORTED"
  | "PARTIAL";

export type AdapterAuthorIdentity = {
  externalAuthorId: string | null;
  displayName: string | null;
  orcid: string | null;
  source: BibliometricSource;
};

export type AdapterProviderMetrics = {
  publicationsCount: number | null;
  citationsCount: number | null;
  hIndex: number | null;
  i10Index: number | null;
};

export type AdapterWork = {
  title: string;
  year: number | null;
  doi: string | null;
  /** null = unknown citations; never coerce missing to 0 */
  citations: number | null;
  url: string | null;
  venue: string | null;
  publicationType: string | null;
  authors: string[];
  isOpenAccess: boolean | null;
  openAlexWorkId: string | null;
  semanticScholarPaperId: string | null;
  orcidPutCode: string | null;
  scopusEid: string | null;
  /** Explicit provider retraction flag when the source exposes one (never inferred from title alone). */
  providerIsRetracted?: boolean | null;
};

export type SourceAdapterResult = {
  source: BibliometricSource;
  availability: AdapterAvailability;
  author: AdapterAuthorIdentity;
  providerReported: AdapterProviderMetrics | null;
  works: AdapterWork[];
  truncationStatus: TruncationStatus;
  /** Overall/provider metric completeness (not the same as list completeness). */
  completeness: MetricCompleteness;
  /** Completeness of the retrieved publication list vs provider-declared counts. */
  listCompleteness?: MetricCompleteness;
  providerWorksCount?: number | null;
  retrievedWorksCount?: number;
  identityConfidence?: number | null;
  identityStatus?: "VERIFIED" | "NEEDS_REVIEW" | "INSUFFICIENT" | "UNAVAILABLE";
  errorCode: string | null;
  sanitizedError: string | null;
  retryAfter: string | null; // ISO
  fetchedAt: string;
  /** Optional pagination resume token for source-level checkpoints. */
  pageCursor?: string | null;
  pageOffset?: number | null;
  sourcePagesComplete?: boolean;
};

export type SourceAdapterInput = {
  orcid?: string | null;
  scopusAuthorId?: string | null;
  openAlexAuthorId?: string | null;
  semanticScholarAuthorId?: string | null;
  researcherDisplayNames?: string[];
  maxWorks?: number;
  /** Resume tokens for source-level pagination. */
  pageCursor?: string | null;
  pageOffset?: number | null;
  pageBudget?: number;
};
