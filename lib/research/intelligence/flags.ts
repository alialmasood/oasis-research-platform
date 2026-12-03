/**
 * Research Intelligence feature flags / runtime mode.
 * Default: LEGACY — never activate CACHE globally in Phase 2.
 */

export type IntelligenceMode = "LEGACY" | "SHADOW" | "CACHE";

/** Loose env bag so unit tests can pass partial objects without ProcessEnv casts. */
export type IntelligenceEnv = Record<string, string | undefined>;

export function getIntelligenceMode(
  env: IntelligenceEnv = process.env
): IntelligenceMode {
  const raw = (env.RESEARCH_INTELLIGENCE_MODE || "LEGACY").trim().toUpperCase();
  if (raw === "SHADOW" || raw === "CACHE" || raw === "LEGACY") return raw;
  return "LEGACY";
}

function parseUserIdAllowlist(raw: string | undefined): Set<string> {
  return new Set(
    (raw || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
  );
}

export function getShadowUserAllowlist(
  env: IntelligenceEnv = process.env
): Set<string> {
  return parseUserIdAllowlist(env.RESEARCH_INTELLIGENCE_SHADOW_USER_IDS);
}

/**
 * Isolated UI preview allowlist (Phase 3/4 dashboard).
 * Works even when RESEARCH_INTELLIGENCE_MODE=LEGACY so pilots can
 * preview stored analytics without enabling CACHE globally.
 */
export function getUiPreviewUserAllowlist(
  env: IntelligenceEnv = process.env
): Set<string> {
  return parseUserIdAllowlist(env.RESEARCH_INTELLIGENCE_UI_PREVIEW_USER_IDS);
}

/** Show the new Research Analytics dashboard for this user. */
export function canUseIntelligenceDashboard(
  userId: string,
  env: IntelligenceEnv = process.env
): boolean {
  if (getUiPreviewUserAllowlist(env).has(userId)) return true;
  if (isShadowEnabledForUser(userId, env)) return true;
  if (isCacheReadEnabledForUser(userId, env)) return true;
  return false;
}

/**
 * Enqueue sync for dashboard preview users without flipping global CACHE.
 * SHADOW/CACHE allowlists still apply via existing gates when mode ≠ LEGACY.
 */
export function canEnqueueIntelligenceSync(
  userId: string,
  env: IntelligenceEnv = process.env
): boolean {
  if (getUiPreviewUserAllowlist(env).has(userId)) return true;
  return shouldRunIntelligenceSync(userId, env);
}

export function isShadowEnabledForUser(
  userId: string,
  env: IntelligenceEnv = process.env
): boolean {
  if (getIntelligenceMode(env) !== "SHADOW") return false;
  const allow = getShadowUserAllowlist(env);
  // Empty allowlist in SHADOW = no users (safe default)
  return allow.has(userId);
}

export function isCacheReadEnabledForUser(
  userId: string,
  env: IntelligenceEnv = process.env
): boolean {
  if (getIntelligenceMode(env) !== "CACHE") return false;
  const allow = getShadowUserAllowlist(env);
  // CACHE also gated by allowlist in Phase 2 for safety
  if (allow.size === 0) return false;
  return allow.has(userId);
}

export function shouldRunIntelligenceSync(
  userId: string,
  env: IntelligenceEnv = process.env
): boolean {
  const mode = getIntelligenceMode(env);
  if (mode === "LEGACY") return false;
  if (mode === "SHADOW") return isShadowEnabledForUser(userId, env);
  if (mode === "CACHE") return isCacheReadEnabledForUser(userId, env);
  return false;
}

export function shouldServeIntelligenceCache(
  userId: string,
  env: IntelligenceEnv = process.env
): boolean {
  return isCacheReadEnabledForUser(userId, env);
}

/** In SHADOW/LEGACY the legacy extractedCount must remain the displayed source. */
export function shouldUpdateDisplayedExtractedCount(
  env: IntelligenceEnv = process.env
): boolean {
  return getIntelligenceMode(env) === "CACHE";
}
