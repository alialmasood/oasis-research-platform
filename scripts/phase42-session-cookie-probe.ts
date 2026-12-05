/**
 * Phase 4.2 — inspect Set-Cookie attributes from live login (no secrets printed).
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { prisma } from "../lib/db";

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

async function main() {
  const base = process.env.PHASE42_BASE_URL || "http://127.0.0.1:3000";
  const stamp = Date.now();
  const email = `phase42.session.${stamp}@local.test`;
  const password = `Phase42_Test_${stamp}_Aa1!`;

  const role = await prisma.role.findUnique({ where: { name: "RESEARCHER" } });
  assert(role, "RESEARCHER role missing");

  const user = await prisma.user.create({
    data: {
      email,
      passwordHash: await bcrypt.hash(password, 10),
      fullNameAr: "اختبار جلسة",
      fullNameEn: "Session Test",
      role: "RESEARCHER",
      isActive: true,
      userRoles: { create: { roleId: role.id } },
    },
    select: { id: true },
  });

  try {
    const res = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, rememberMe: true }),
    });

    const setCookie =
      typeof res.headers.getSetCookie === "function"
        ? res.headers.getSetCookie()
        : [res.headers.get("set-cookie") || ""].filter(Boolean);

    console.log("login_status", res.status);
    assert(res.ok, `login failed: ${res.status}`);

    const raw = setCookie[0] || "";
    const parts = raw.split(";").map((s) => s.trim());
    const nameValue = parts[0] || "";
    assert(nameValue.toLowerCase().startsWith("session="), "missing session cookie");
    const tokenLen = nameValue.slice("session=".length).length;

    const attrs = parts.slice(1);
    const lower = attrs.map((a) => a.toLowerCase());
    const maxAgeAttr = attrs.find((a) => a.toLowerCase().startsWith("max-age="));
    const maxAge = maxAgeAttr ? Number(maxAgeAttr.split("=")[1]) : NaN;
    const hasExpires = lower.some((a) => a.startsWith("expires="));
    const hasHttpOnly = lower.includes("httponly");
    const hasPathRoot = lower.includes("path=/");
    const sameSite = attrs.find((a) => a.toLowerCase().startsWith("samesite="));
    const hasSecure = lower.includes("secure");

    console.log(
      JSON.stringify(
        {
          cookieName: "session",
          tokenLength: tokenLen,
          hasMaxAge: Number.isFinite(maxAge),
          maxAgeSeconds: Number.isFinite(maxAge) ? maxAge : null,
          maxAgeDays: Number.isFinite(maxAge) ? Math.round(maxAge / 86400) : null,
          hasExpires,
          httpOnly: hasHttpOnly,
          pathRoot: hasPathRoot,
          sameSite: sameSite || null,
          secure: hasSecure,
          // Session cookie = no Max-Age and no Expires → deleted on browser close
          isBrowserSessionCookie: !Number.isFinite(maxAge) && !hasExpires,
        },
        null,
        2
      )
    );

    assert(Number.isFinite(maxAge) && maxAge > 0, "cookie must have positive Max-Age");
    assert(hasHttpOnly, "cookie must be HttpOnly");
    assert(hasPathRoot, "cookie path must be /");

    const cookieHeader = nameValue;
    const me = await fetch(`${base}/api/auth/me`, {
      headers: { Cookie: cookieHeader },
    });
    const meJson = (await me.json()) as { user?: { email?: string } | null };
    console.log("me_status", me.status, "hasUser", Boolean(meJson.user));
    assert(me.ok && meJson.user, "/api/auth/me must succeed with cookie");

    const meSetCookie =
      typeof me.headers.getSetCookie === "function"
        ? me.headers.getSetCookie()
        : [me.headers.get("set-cookie") || ""].filter(Boolean);
    const meRaw = meSetCookie.find((c) => c.toLowerCase().startsWith("session=")) || "";
    const meMaxAge = meRaw
      .split(";")
      .map((s) => s.trim())
      .find((a) => a.toLowerCase().startsWith("max-age="));
    console.log("me_refresh_max_age", meMaxAge || null);

    const dash = await fetch(`${base}/researcher/dashboard`, {
      headers: { Cookie: cookieHeader },
      redirect: "manual",
    });
    console.log("dashboard_status", dash.status);
    assert(
      dash.status === 200 || dash.status === 307 || dash.status === 308,
      `unexpected dashboard status ${dash.status}`
    );
    if (dash.status >= 300 && dash.status < 400) {
      const loc = dash.headers.get("location") || "";
      assert(!loc.includes("/login"), `dashboard redirected to login: ${loc}`);
    }

    // محاكاة إعادة فتح PWA على start_url=/ مع بقاء الكوكي
    const home = await fetch(`${base}/`, {
      headers: { Cookie: cookieHeader },
      redirect: "manual",
    });
    const homeLoc = home.headers.get("location") || "";
    console.log("home_status", home.status, "location", homeLoc || null);
    assert(
      home.status === 307 || home.status === 303 || home.status === 302 || home.status === 308,
      `home should redirect authenticated users, got ${home.status}`
    );
    assert(
      homeLoc.includes("/researcher/dashboard") || homeLoc.includes("/admin/dashboard"),
      `home should send session to dashboard, got ${homeLoc}`
    );

    const loginPage = await fetch(`${base}/login`, {
      headers: { Cookie: cookieHeader },
      redirect: "manual",
    });
    const loginLoc = loginPage.headers.get("location") || "";
    console.log("login_status_page", loginPage.status, "location", loginLoc || null);
    assert(
      loginPage.status === 307 ||
        loginPage.status === 303 ||
        loginPage.status === 302 ||
        loginPage.status === 308,
      `login should redirect authenticated users, got ${loginPage.status}`
    );

    console.log("PHASE42_COOKIE_PROBE_OK");
  } finally {
    await prisma.user.delete({ where: { id: user.id } }).catch(() => undefined);
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error("PHASE42_COOKIE_PROBE_FAIL", e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
