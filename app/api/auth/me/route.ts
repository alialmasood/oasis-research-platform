import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { refreshSessionToken, resolveAuthenticatedSession } from "@/lib/auth";
import { applySessionCookie } from "@/lib/sessionCookie";

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) {
    return NextResponse.json({ user: null }, { status: 401 });
  }

  const user = await resolveAuthenticatedSession(token);
  if (!user) {
    return NextResponse.json({ user: null }, { status: 401 });
  }

  const response = NextResponse.json({ user });

  // تجديد منزلق: يطيل الكوكي وJWT عند كل زيارة/عودة للتطبيق
  const refreshed = await refreshSessionToken(token);
  if (refreshed) {
    applySessionCookie(response, refreshed);
  } else {
    applySessionCookie(response, token);
  }

  return response;
}
