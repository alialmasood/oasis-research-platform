/**
 * Independent research source profiles (ORCID / Scopus / Web of Science).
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
