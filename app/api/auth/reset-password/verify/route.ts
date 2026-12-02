import { NextRequest, NextResponse } from "next/server";
import { verifyPasswordResetToken } from "@/lib/auth/passwordReset";

export const runtime = "nodejs";

function noStoreJson(body: unknown, init?: ResponseInit) {
  const response = NextResponse.json(body, init);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

export async function GET(request: NextRequest) {
  try {
    const token = request.nextUrl.searchParams.get("token") || "";
    const result = await verifyPasswordResetToken(token, request.headers);

    if (result.status !== "valid") {
      return noStoreJson(
        {
          valid: false,
          status: result.status,
          message:
            "رابط استعادة كلمة المرور غير صالح أو انتهت مدة صلاحيته. يرجى طلب رابط جديد.",
        },
        { status: 400 }
      );
    }

    return noStoreJson({ valid: true, status: "valid" });
  } catch {
    return noStoreJson(
      {
        valid: false,
        status: "invalid",
        message:
          "رابط استعادة كلمة المرور غير صالح أو انتهت مدة صلاحيته. يرجى طلب رابط جديد.",
      },
      { status: 400 }
    );
  }
}
