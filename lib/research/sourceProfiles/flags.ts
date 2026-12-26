/**
 * Independent research source profiles (ORCID / Scopus / ResearchGate / Google Scholar).
 * Single global switch — no per-user allowlist in the final path.
 * Keep disabled in production until explicit rollout approval.
 */
export type SourceProfilesEnv = Record<string, string | undefined>;

export function isSourceProfilesEnabled(
  env: SourceProfilesEnv = process.env
): boolean {
  const raw = (env.RESEARCH_SOURCE_PROFILES_ENABLED || "").trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes" || raw === "on";
}

export function getSourceProfileCacheTtlMs(
  env: SourceProfilesEnv = process.env
): number {
  const n = Number(env.RESEARCH_SOURCE_PROFILES_TTL_MS);
  if (Number.isFinite(n) && n >= 60_000) return Math.floor(n);
  return 24 * 60 * 60 * 1000; // 24h
}

export function getSourceProfileManualCooldownMs(
  env: SourceProfilesEnv = process.env
): number {
  const n = Number(env.RESEARCH_SOURCE_PROFILES_MANUAL_COOLDOWN_MS);
  if (Number.isFinite(n) && n >= 0) return Math.floor(n);
  return 5 * 60 * 1000; // 5 minutes
}

/**
 * When Author Retrieval metrics are unavailable, allow Preview-page text/DOM
 * extraction (TXT-like). Screenshot+OCR image fallback stays OFF unless
 * SCOPUS_OCR_IMAGE_FALLBACK is explicitly enabled.
 */
export function isScopusScreenshotOcrEnabled(
  env: SourceProfilesEnv = process.env
): boolean {
  const raw = (env.SCOPUS_SCREENSHOT_OCR_ENABLED || "").trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes" || raw === "on";
}

/**
 * Last-resort ROI screenshot OCR. Default OFF — production must use text/DOM.
 */
export function isScopusOcrImageFallbackEnabled(
  env: SourceProfilesEnv = process.env
): boolean {
  const raw = (env.SCOPUS_OCR_IMAGE_FALLBACK || "").trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes" || raw === "on";
}

/**
 * Refresh window for screenshot_ocr metrics (metrics change over time).
 * Default **10 days** from each successful capture (`fetchedAt` → `expiresAt`).
 * Override with SCOPUS_SCREENSHOT_OCR_TTL_DAYS (clamped 10–15).
 */
export function getScopusScreenshotOcrTtlMs(
  env: SourceProfilesEnv = process.env
): number {
  const dayMs = 24 * 60 * 60 * 1000;
  const raw = Number(env.SCOPUS_SCREENSHOT_OCR_TTL_DAYS);
  if (Number.isFinite(raw)) {
    const days = Math.min(15, Math.max(10, Math.floor(raw)));
    return days * dayMs;
  }
  return 10 * dayMs;
}

/** WoS author-page Metrics / documents capture (TXT-first + DOM fallback). */
export function isWosScreenshotOcrEnabled(
  env: SourceProfilesEnv = process.env
): boolean {
  const raw = (env.WOS_SCREENSHOT_OCR_ENABLED || "").trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes" || raw === "on";
}

/** TTL for WoS screenshot_dom metrics — default 10 days (clamped 10–15). */
export function getWosScreenshotOcrTtlMs(
  env: SourceProfilesEnv = process.env
): number {
  const dayMs = 24 * 60 * 60 * 1000;
  const raw = Number(
    env.WOS_SCREENSHOT_OCR_TTL_DAYS || env.SCOPUS_SCREENSHOT_OCR_TTL_DAYS
  );
  if (Number.isFinite(raw)) {
    const days = Math.min(15, Math.max(10, Math.floor(raw)));
    return days * dayMs;
  }
  return 10 * dayMs;
}

/**
 * ResearchGate as an independent source (UI + sync).
 * Default OFF — RG blocks automated capture with Verification/CAPTCHA.
 * Re-enable only with an explicit RESEARCHGATE_SOURCE_ENABLED=true.
 */
export function isResearchGateSourceEnabled(
  env: SourceProfilesEnv = process.env
): boolean {
  const raw = (env.RESEARCHGATE_SOURCE_ENABLED || "").trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes" || raw === "on";
}

/** ResearchGate profile header capture (DOM / screenshot). Requires source enabled. */
export function isResearchGateScreenshotEnabled(
  env: SourceProfilesEnv = process.env
): boolean {
  if (!isResearchGateSourceEnabled(env)) return false;
  const raw = (env.RESEARCHGATE_SCREENSHOT_ENABLED || "").trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes" || raw === "on";
}

/** TTL for ResearchGate screenshot_dom metrics — default 10 days (clamped 10–15). */
export function getResearchGateScreenshotTtlMs(
  env: SourceProfilesEnv = process.env
): number {
  const dayMs = 24 * 60 * 60 * 1000;
  const raw = Number(
    env.RESEARCHGATE_SCREENSHOT_TTL_DAYS || env.SCOPUS_SCREENSHOT_OCR_TTL_DAYS
  );
  if (Number.isFinite(raw)) {
    const days = Math.min(15, Math.max(10, Math.floor(raw)));
    return days * dayMs;
  }
  return 10 * dayMs;
}

/**
 * Google Scholar as an independent source (sync + tab).
 * Default ON — metrics are read from the researcher's Scholar profile,
 * the same way Scopus Preview metrics are captured. Set
 * GOOGLE_SCHOLAR_SOURCE_ENABLED=false to turn the source off.
 */
export function isGoogleScholarSourceEnabled(
  env: SourceProfilesEnv = process.env
): boolean {
  const raw = (env.GOOGLE_SCHOLAR_SOURCE_ENABLED || "").trim().toLowerCase();
  if (!raw) return true;
  return raw === "1" || raw === "true" || raw === "yes" || raw === "on";
}

/**
 * الجلب الحي من صفحة الباحث والتحديث التلقائي متوقفان حالياً.
 * الفحص يتم من تبويب الإدارة في بيئة التطوير، ثم تُوزَّع النتائج على الحسابات.
 * أعد التفعيل لاحقاً بـ GOOGLE_SCHOLAR_LIVE_FETCH=true.
 */
export function isGoogleScholarLiveFetchEnabled(
  env: SourceProfilesEnv = process.env
): boolean {
  if (!isGoogleScholarSourceEnabled(env)) return false;
  const raw = (env.GOOGLE_SCHOLAR_LIVE_FETCH || "").trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes" || raw === "on";
}

/** فحص ملفات سكولار من تبويب الإدارة يعمل في التطوير فقط. */
export function isScholarDistributionScanEnabled(
  env: SourceProfilesEnv = process.env
): boolean {
  const raw = (env.GOOGLE_SCHOLAR_ADMIN_SCAN || "").trim().toLowerCase();
  if (raw) return ["1", "true", "yes", "on"].includes(raw);
  return (env.NODE_ENV || process.env.NODE_ENV) !== "production";
}

/** OpenAlex counts change slowly and requests have a daily budget. */
export const OPENALEX_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * على جهاز المطوّر تُفتح نافذة متصفح مرئية: إن طلبت Google تحققاً ننتظر أن يكمله
 * الشخص الجالس أمام الجهاز. على الخادم لا يوجد من يكمله، فلا ننتظر.
 */
export function shouldWaitForScholarVerification(): boolean {
  const raw = process.env.GOOGLE_SCHOLAR_WAIT_HUMAN?.trim().toLowerCase();
  if (raw) return ["1", "true", "yes", "on"].includes(raw);
  return process.env.NODE_ENV !== "production" && process.platform !== "linux";
}

/**
 * Google Scholar citations profile capture. Requires source enabled.
 * Default ON when the source is on, matching Scopus page capture.
 * Set GOOGLE_SCHOLAR_SCREENSHOT_ENABLED=false to turn capture off.
 */
export function isGoogleScholarScreenshotEnabled(
  env: SourceProfilesEnv = process.env
): boolean {
  if (!isGoogleScholarSourceEnabled(env)) return false;
  const raw = (env.GOOGLE_SCHOLAR_SCREENSHOT_ENABLED || "").trim().toLowerCase();
  if (!raw) return true;
  return raw === "1" || raw === "true" || raw === "yes" || raw === "on";
}

/** TTL for Google Scholar screenshot_dom metrics — default 10 days (clamped 10–15). */
export function getGoogleScholarScreenshotTtlMs(
  env: SourceProfilesEnv = process.env
): number {
  const dayMs = 24 * 60 * 60 * 1000;
  const raw = Number(
    env.GOOGLE_SCHOLAR_SCREENSHOT_TTL_DAYS || env.SCOPUS_SCREENSHOT_OCR_TTL_DAYS
  );
  if (Number.isFinite(raw)) {
    const days = Math.min(15, Math.max(10, Math.floor(raw)));
    return days * dayMs;
  }
  return 10 * dayMs;
}
