import { NextRequest, NextResponse } from "next/server";
import { forgotPasswordSchema } from "@/lib/validations/auth";
import { requestPasswordReset } from "@/lib/auth/passwordReset";
import { PASSWORD_RESET_GENERIC_MESSAGE } from "@/lib/auth/passwordResetConfig";

export const runtime = "nodejs";

function noStoreJson(body: unknown, init?: ResponseInit) {
  const response = NextResponse.json(body, init);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = forgotPasswordSchema.safeParse(body);

    if (!parsed.success) {
      return noStoreJson(
        { error: parsed.error.issues[0]?.message || "البيانات المدخلة غير صحيحة" },
        { status: 400 }
      );
    }

    const result = await requestPasswordReset({
      email: parsed.data.email,
      headers: request.headers,
    });

    return noStoreJson({
      success: true,
      message: result.message || PASSWORD_RESET_GENERIC_MESSAGE,
    });
  } catch {
    return noStoreJson({
      success: true,
      message: PASSWORD_RESET_GENERIC_MESSAGE,
    });
  }
}
