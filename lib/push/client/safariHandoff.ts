import { isSafeInternalNextPath } from "@/lib/auth/postLoginRedirect";

const HANDOFF_ATTEMPT_KEY = "oasis:safari-handoff-attempted";

function isBlockedHandoffPath(pathname: string): boolean {
  return (
    pathname.startsWith("/api/") ||
    pathname.startsWith("/_next/") ||
    pathname === "/sw.js" ||
    pathname === "/firebase-messaging-sw.js" ||
    pathname.startsWith("/super-admin") ||
    // Keep password-reset / auth recovery flows unintercepted by handoff targets
    pathname === "/reset-password" ||
    pathname.startsWith("/reset-password/")
  );
}

/**
 * Build a same-origin path+search+hash for Safari handoff.
 * Rejects open redirects and sensitive surfaces.
 */
export function resolveSafariHandoffPath(
  pathname: string,
  search = "",
  hash = ""
): string {
  const path = pathname?.trim() || "/";
  if (!path.startsWith("/") || path.startsWith("//") || isBlockedHandoffPath(path)) {
    return "/";
  }
  const allowed =
    path === "/" ||
    path === "/ios" ||
    path === "/login" ||
    path === "/register" ||
    isSafeInternalNextPath(path);
  if (!allowed) return "/";
  return `${path}${search || ""}${hash || ""}`;
}

export function buildHttpsAppUrl(pathWithQuery: string, origin?: string): string {
  const path = pathWithQuery.startsWith("/") ? pathWithQuery : `/${pathWithQuery}`;
  if (origin && /^https?:\/\//i.test(origin)) {
    return `${origin.replace(/\/$/, "")}${path}`;
  }
  if (typeof window !== "undefined" && window.location?.origin) {
    return `${window.location.origin}${path}`;
  }
  return `https://uobresearch.edu.iq${path}`;
}

/** x-safari-https scheme — best-effort, not guaranteed on all iOS/apps. */
export function buildSafariSchemeUrl(httpsUrl: string): string {
  return httpsUrl.replace(/^https:\/\//i, "x-safari-https://");
}

export function hasAttemptedSafariHandoff(): boolean {
  try {
    return sessionStorage.getItem(HANDOFF_ATTEMPT_KEY) === "1";
  } catch {
    return true; // fail closed: do not auto-loop
  }
}

export function markSafariHandoffAttempted(): void {
  try {
    sessionStorage.setItem(HANDOFF_ATTEMPT_KEY, "1");
  } catch {
    // ignore
  }
}

export function openInSafariBestEffort(httpsUrl: string): void {
  const scheme = buildSafariSchemeUrl(httpsUrl);
  markSafariHandoffAttempted();
  window.location.href = scheme;
}
