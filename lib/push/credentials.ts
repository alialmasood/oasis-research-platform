import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

export type ServiceAccountLike = {
  project_id?: string;
  client_email?: string;
  private_key?: string;
};

/**
 * Load service-account credentials without logging secret material.
 * Prefer FIREBASE_SERVICE_ACCOUNT_PATH (absolute path outside the repo).
 */
export function loadServiceAccount(): ServiceAccountLike | null {
  const pathRaw = process.env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim();
  if (pathRaw) {
    const absolute = resolve(pathRaw);
    if (!existsSync(absolute)) {
      console.error("[push] FIREBASE_SERVICE_ACCOUNT_PATH not found");
      return null;
    }
    try {
      const parsed = JSON.parse(readFileSync(absolute, "utf8")) as ServiceAccountLike;
      if (!parsed.client_email || !parsed.private_key) {
        console.error("[push] service account file missing required fields");
        return null;
      }
      return parsed;
    } catch {
      console.error("[push] failed to parse service account file");
      return null;
    }
  }

  const jsonRaw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (jsonRaw) {
    try {
      const parsed = JSON.parse(jsonRaw) as ServiceAccountLike;
      if (!parsed.client_email || !parsed.private_key) {
        console.error("[push] FIREBASE_SERVICE_ACCOUNT_JSON missing required fields");
        return null;
      }
      return parsed;
    } catch {
      console.error("[push] failed to parse FIREBASE_SERVICE_ACCOUNT_JSON");
      return null;
    }
  }

  return null;
}

export function isFirebaseAdminConfigured(): boolean {
  const pathRaw = process.env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim();
  if (pathRaw && existsSync(resolve(pathRaw))) return true;
  const jsonRaw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (!jsonRaw) return false;
  try {
    const parsed = JSON.parse(jsonRaw) as ServiceAccountLike;
    return Boolean(parsed.client_email && parsed.private_key);
  } catch {
    return false;
  }
}
