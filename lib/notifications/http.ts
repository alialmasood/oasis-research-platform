import { NextResponse } from "next/server";
import { isNotificationError } from "./errors";

export const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
} as const;

export function jsonNoStore(data: unknown, init?: { status?: number }) {
  return NextResponse.json(data, {
    status: init?.status ?? 200,
    headers: NO_STORE_HEADERS,
  });
}

export function notificationErrorResponse(error: unknown) {
  if (isNotificationError(error)) {
    return jsonNoStore(
      {
        error: error.message,
        code: error.code,
      },
      { status: error.status }
    );
  }
  const name = error instanceof Error ? error.name : typeof error;
  const message = error instanceof Error ? error.message : "unknown";
  // Avoid logging payloads/PII; keep a short diagnostic only.
  console.error(`[notifications] unexpected error: ${name}: ${message.slice(0, 180)}`);
  return jsonNoStore({ error: "Internal Server Error", code: "INTERNAL" }, { status: 500 });
}

/**
 * Lightweight CSRF mitigation for cookie-authenticated mutating requests.
 * Accepts same-origin Origin/Referer against trusted app hosts.
 */
export function assertSameOriginMutation(request: Request): NextResponse | null {
  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");
  const trusted = collectTrustedOrigins(request);

  if (origin) {
    if (!trusted.has(normalizeOrigin(origin))) {
      return jsonNoStore({ error: "Invalid origin", code: "FORBIDDEN" }, { status: 403 });
    }
    return null;
  }

  if (referer) {
    try {
      const refOrigin = normalizeOrigin(new URL(referer).origin);
      if (!trusted.has(refOrigin)) {
        return jsonNoStore({ error: "Invalid referer", code: "FORBIDDEN" }, { status: 403 });
      }
      return null;
    } catch {
      return jsonNoStore({ error: "Invalid referer", code: "FORBIDDEN" }, { status: 403 });
    }
  }

  // Non-browser clients without Origin/Referer are rejected for state-changing calls.
  return jsonNoStore(
    { error: "Origin required", code: "FORBIDDEN" },
    { status: 403 }
  );
}

function collectTrustedOrigins(request: Request): Set<string> {
  const set = new Set<string>();
  const candidates = [
    process.env.APP_BASE_URL,
    process.env.NEXTAUTH_URL,
    process.env.NEXT_PUBLIC_SITE_URL,
  ];
  for (const value of candidates) {
    if (!value) continue;
    try {
      set.add(normalizeOrigin(new URL(value).origin));
    } catch {
      // ignore invalid env URLs
    }
  }
  try {
    set.add(normalizeOrigin(new URL(request.url).origin));
  } catch {
    // ignore
  }
  return set;
}

function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/$/, "").toLowerCase();
}
