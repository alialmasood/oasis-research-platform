export {
  isSourceProfilesEnabled,
  getSourceProfileCacheTtlMs,
  getSourceProfileManualCooldownMs,
  isScopusScreenshotOcrEnabled,
  getScopusScreenshotOcrTtlMs,
  isResearchGateSourceEnabled,
  isResearchGateScreenshotEnabled,
  getResearchGateScreenshotTtlMs,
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
  NullableMetric,
} from "./types";
export {
  syncIndependentSource,
  syncChangedSourceLinks,
  resolveExternalId,
  maybeRefreshExpiredScopusScreenshotOcr,
} from "./sync";
export {
  readIndependentSourceProfiles,
  getOrcidWorksFromCache,
  getOrcidExtractedPublicationsForPlatform,
} from "./reader";
