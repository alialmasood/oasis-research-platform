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

/** WoS author-page Metrics capture fallback (legacy; UI replaced by ResearchGate). */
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

/** Google Scholar citations profile capture (DOM / screenshot). */
export function isGoogleScholarScreenshotEnabled(
  env: SourceProfilesEnv = process.env
): boolean {
  const raw = (env.GOOGLE_SCHOLAR_SCREENSHOT_ENABLED || "").trim().toLowerCase();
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
