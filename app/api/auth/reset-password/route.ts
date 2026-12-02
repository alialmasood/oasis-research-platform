import { NextRequest, NextResponse } from "next/server";
import { resetPasswordSchema } from "@/lib/validations/auth";
import { consumePasswordResetToken } from "@/lib/auth/passwordReset";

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
    const parsed = resetPasswordSchema.safeParse(body);

    if (!parsed.success) {
      return noStoreJson(
        { error: parsed.error.issues[0]?.message || "البيانات المدخلة غير صحيحة" },
        { status: 400 }
      );
    }

    const result = await consumePasswordResetToken({
      rawToken: parsed.data.token,
      password: parsed.data.password,
      confirmPassword: parsed.data.confirmPassword,
      headers: request.headers,
    });

    if (!result.ok) {
      return noStoreJson({ error: result.error, status: result.status }, { status: 400 });
    }

    return noStoreJson({
      success: true,
      message:
        "تم تغيير كلمة المرور بنجاح. يمكنك الآن تسجيل الدخول باستخدام كلمة المرور الجديدة.",
    });
  } catch {
    return noStoreJson(
      { error: "تعذر تحديث كلمة المرور. يرجى المحاولة لاحقًا." },
      { status: 500 }
    );
  }
}
