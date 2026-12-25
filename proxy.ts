import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  applySessionCookie,
  SESSION_COOKIE_MAX_AGE_SECONDS,
} from "@/lib/sessionCookie";

const isProduction = process.env.NODE_ENV === "production";

/** مسارات عامة بمطابقة دقيقة بالكامل */
const PUBLIC_EXACT = new Set([
  "/",
  "/login",
  "/ios",
  "/register",
  "/reset-password",
  "/robots.txt",
  "/sitemap.xml",
  "/humans.txt",
  "/google0732d40585048df.html",
  "/google07d32d40585b48df.html",
  "/super-admin/login",
  "/sw.js",
  "/firebase-messaging-sw.js",
  "/manifest.webmanifest",
  "/manifest.json",
]);

/**
 * بادئات عامة: المسار نفسه أو أي مسار فرعي بعده مباشرة.
 * لا تستخدم "/" هنا أبداً — ذلك يمرّر كل الطلبات.
 */
const PUBLIC_PREFIXES = [
  "/cv",
  "/researchers",
  "/about",
  "/api/auth/login",
  "/api/auth/logout",
  "/api/auth/me",
  "/api/push/public-config",
  "/api/university-catalog",
  "/api/auth/forgot-password",
  "/api/auth/reset-password",
  "/api/avatar",
  "/api/super-admin/login",
] as const;

function matchesPublicPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function isPublicPath(pathname: string): boolean {
  if (PUBLIC_EXACT.has(pathname)) return true;
  return PUBLIC_PREFIXES.some((prefix) => matchesPublicPrefix(pathname, prefix));
}

/** Exact match only — never treat as a prefix under /api/internal. */
export const INTERNAL_METRICS_SYNC_PATH = "/api/internal/metrics-sync";

/**
 * Worker tick uses Bearer INTERNAL_METRICS_SYNC_SECRET (validated in the route),
 * not a session cookie. Only POST to this exact path bypasses the proxy session gate.
 */
export function isInternalMetricsSyncWorkerRequest(
  pathname: string,
  method: string
): boolean {
  return (
    pathname === INTERNAL_METRICS_SYNC_PATH &&
    method.trim().toUpperCase() === "POST"
  );
}

function isPasswordResetSurface(pathname: string): boolean {
  return (
    pathname === "/reset-password" ||
    matchesPublicPrefix(pathname, "/api/auth/forgot-password") ||
    matchesPublicPrefix(pathname, "/api/auth/reset-password")
  );
}

function isLocalHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "[::1]" ||
    host === "::1"
  );
}

/** في الإنتاج: إجبار HTTPS لحماية بيانات الاعتماد أثناء النقل */
function ensureHttps(request: NextRequest): NextResponse | null {
  if (!isProduction) return null;
  const forwardedHost = request.headers.get("x-forwarded-host");
  const hostname = (forwardedHost ?? request.nextUrl.hostname).split(":")[0] ?? "";
  // السماح ببناء الإنتاج محلياً بدون TLS (التحقق والقبول على localhost فقط)
  if (isLocalHostname(hostname)) return null;
  const proto =
    request.headers.get("x-forwarded-proto") ??
    request.nextUrl.protocol.replace(":", "");
  if (proto === "https") return null;
  const url = request.nextUrl.clone();
  url.protocol = "https:";
  url.host = forwardedHost ?? request.nextUrl.host;
  return NextResponse.redirect(url, 301);
}

export function proxy(request: NextRequest) {
  const httpsRedirect = ensureHttps(request);
  if (httpsRedirect) return httpsRedirect;

  const pathname = request.nextUrl.pathname;
  const publicRoute = isPublicPath(pathname);

  if (publicRoute) {
    const res = NextResponse.next();
    addSecurityHeaders(res, { passwordReset: isPasswordResetSurface(pathname) });
    return res;
  }

  // Internal sync worker: exact POST path only. Auth remains Bearer secret in the route.
  if (isInternalMetricsSyncWorkerRequest(pathname, request.method)) {
    const res = NextResponse.next();
    addSecurityHeaders(res);
    return res;
  }

  // حماية المسارات الداخلية عند الحافة — التحقق التفصيلي يبقى في الخادم/API
  const session = request.cookies.get("session");
  if (!session) {
    // واجهات API المحمية تُرجع JSON 401 بدل تحويل HTML لصفحة الدخول
    if (pathname.startsWith("/api/")) {
      const res = NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      addSecurityHeaders(res);
      return res;
    }
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  const response = NextResponse.next();
  // تمديد منزلق مخفَّف: ليس مع كل طلب RSC/تنقّل (يبطئ التطوير والتصفح).
  // نحدّث الكوكي كل 12 ساعة فقط، مع الإبقاء على عمر الجلسة الطويل.
  if (session?.value) {
    const SLIDE_MARKER = "session_slid_at";
    const SLIDE_EVERY_MS = 12 * 60 * 60 * 1000;
    const lastRaw = request.cookies.get(SLIDE_MARKER)?.value;
    const lastAt = lastRaw ? Number(lastRaw) : 0;
    const now = Date.now();
    const shouldSlide =
      !Number.isFinite(lastAt) || lastAt <= 0 || now - lastAt >= SLIDE_EVERY_MS;

    if (shouldSlide) {
      applySessionCookie(response, session.value, SESSION_COOKIE_MAX_AGE_SECONDS);
      response.cookies.set(SLIDE_MARKER, String(now), {
        httpOnly: true,
        secure: isProduction,
        sameSite: "lax",
        path: "/",
        maxAge: SESSION_COOKIE_MAX_AGE_SECONDS,
      });
    }
  }
  addSecurityHeaders(response);
  return response;
}

function addSecurityHeaders(
  response: NextResponse,
  options?: { passwordReset?: boolean }
) {
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-XSS-Protection", "1; mode=block");
  response.headers.set(
    "Referrer-Policy",
    options?.passwordReset ? "no-referrer" : "strict-origin-when-cross-origin"
  );
  if (options?.passwordReset) {
    response.headers.set("Cache-Control", "no-store");
  }
  if (isProduction) {
    response.headers.set(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains; preload"
    );
  }
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sw\\.js|manifest\\.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
