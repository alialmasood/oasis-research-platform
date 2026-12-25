import { NextRequest, NextResponse } from "next/server";
import {
  createSuperAdminToken,
  isSuperAdminConfigured,
  setSuperAdminSessionCookie,
  verifySuperAdminCredentials,
} from "@/lib/superAdminAuth";
import { registerLoginAttempt } from "@/lib/auth/loginRateLimit";
import { superAdminLoginSchema } from "@/lib/validations/superAdminAuth";

export async function POST(request: NextRequest) {
  try {
    if (!isSuperAdminConfigured()) {
      return NextResponse.json({ ok: false, error: "INVALID_CREDENTIALS" }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const parsed = superAdminLoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: "INVALID_CREDENTIALS" }, { status: 401 });
    }

    const { email, password } = parsed.data;
    const attempt = await registerLoginAttempt({
      scope: "superadmin",
      identifier: email,
      headers: request.headers,
    });
    if (!attempt.allowed) {
      return NextResponse.json({ ok: false, error: "RATE_LIMITED" }, { status: 429 });
    }
    if (!verifySuperAdminCredentials(email, password)) {
      return NextResponse.json({ ok: false, error: "INVALID_CREDENTIALS" }, { status: 401 });
    }

    const token = await createSuperAdminToken(email);
    await setSuperAdminSessionCookie(token);
    await attempt.succeeded();

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: "INVALID_CREDENTIALS" }, { status: 401 });
  }
}
