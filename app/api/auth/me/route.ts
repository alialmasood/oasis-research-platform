import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  refreshSessionToken,
  resolveAuthenticatedSession,
  verifySession,
} from "@/lib/auth";
import { applySessionCookie } from "@/lib/sessionCookie";

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (!token) {
    return NextResponse.json({ user: null }, { status: 401 });
  }

  // فصل انتهاء/بطلان الجلسة عن أعطال البنية المؤقتة
  const verified = await verifySession(token);
  if (!verified) {
    return NextResponse.json({ user: null }, { status: 401 });
  }

  let user: Awaited<ReturnType<typeof resolveAuthenticatedSession>>;
  try {
    user = await resolveAuthenticatedSession(token);
  } catch {
    return NextResponse.json(
      { error: "temporary_unavailable", user: null },
      { status: 503 }
    );
  }

  if (!user) {
    // JWT صالح تشفيرياً لكن الحساب معطّل أو الجلسة مُبطَلة — بدون مسح الكوكي هنا
    return NextResponse.json({ user: null }, { status: 401 });
  }

  const response = NextResponse.json({ user });

  // تجديد منزلق عند زيارة/عودة حقيقية عبر SessionKeepAlive أو فتح الصفحة
  try {
    const refreshed = await refreshSessionToken(token);
    if (refreshed) {
      applySessionCookie(response, refreshed);
    } else {
      applySessionCookie(response, token);
    }
  } catch {
    // فشل التجديد المؤقت لا يُسقط الجلسة الحالية
    applySessionCookie(response, token);
  }

  return response;
}
