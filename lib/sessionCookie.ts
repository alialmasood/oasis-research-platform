import type { NextResponse } from "next/server";

/** مدة كوكي الجلسة — مستقلة عن lib/auth حتى تُستخدم في Edge (proxy) بأمان */
export const SESSION_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 يوماً (سياسة Phase 4.2)

/**
 * خيارات كوكي الجلسة — دائماً دائمة (Max-Age + Expires)
 * حتى لا تُحذف عند إغلاق المتصفح/تطبيق أندرويد/PWA.
 * إغلاق التبويب/المتصفح/PWA ليس تسجيل خروج.
 */
export function getSessionCookieOptions(
  maxAgeSeconds: number = SESSION_COOKIE_MAX_AGE_SECONDS
) {
  const secureExplicit = (process.env.SESSION_COOKIE_SECURE || "")
    .trim()
    .toLowerCase();
  const secure =
    secureExplicit === "true"
      ? true
      : secureExplicit === "false"
        ? false
        : process.env.NODE_ENV === "production";

  return {
    httpOnly: true as const,
    secure,
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSeconds,
    expires: new Date(Date.now() + maxAgeSeconds * 1000),
  };
}

export function applySessionCookie(
  response: NextResponse,
  token: string,
  maxAgeSeconds: number = SESSION_COOKIE_MAX_AGE_SECONDS
) {
  response.cookies.set("session", token, getSessionCookieOptions(maxAgeSeconds));
  return response;
}

export function clearSessionCookie(response: NextResponse) {
  response.cookies.set("session", "", {
    ...getSessionCookieOptions(0),
    maxAge: 0,
    expires: new Date(0),
  });
  return response;
}
