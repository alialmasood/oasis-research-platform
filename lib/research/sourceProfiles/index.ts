export {
  isSourceProfilesEnabled,
  getSourceProfileCacheTtlMs,
  getSourceProfileManualCooldownMs,
  isScopusScreenshotOcrEnabled,
  getScopusScreenshotOcrTtlMs,
  isResearchGateSourceEnabled,
  isResearchGateScreenshotEnabled,
  getResearchGateScreenshotTtlMs,
  isGoogleScholarSourceEnabled,
  isGoogleScholarLiveFetchEnabled,
  isScholarDistributionScanEnabled,
  isGoogleScholarScreenshotEnabled,
  getGoogleScholarScreenshotTtlMs,
  isWosScreenshotOcrEnabled,
  getWosScreenshotOcrTtlMs,
} from "./flags";
export type {
  IndependentSource,
  SourceProfileView,
  SourcePayload,
  OrcidWorkRecord,
  ScopusDocumentRecord,
  ResearchGatePayload,
  ResearchGateItem,
  GoogleScholarPayload,
  GoogleScholarPublication,
  OpenAlexPayload,
  NullableMetric,
} from "./types";
export {
  syncIndependentSource,
  startManualScholarRefresh,
  syncChangedSourceLinks,
  resolveExternalId,
  refreshExpiredSources,
} from "./sync";
export {
  readIndependentSourceProfiles,
  getOrcidWorksFromCache,
  getOrcidExtractedPublicationsForPlatform,
} from "./reader";
