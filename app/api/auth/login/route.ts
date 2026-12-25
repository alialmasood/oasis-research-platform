import { NextRequest, NextResponse } from "next/server";
import { EmailNotVerifiedError, loginUser } from "@/lib/auth";
import {
  LOGIN_LIMIT_MESSAGE,
  registerLoginAttempt,
} from "@/lib/auth/loginRateLimit";
import { applySessionCookie } from "@/lib/sessionCookie";
import { loginSchema } from "@/lib/validations/auth";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const validatedData = loginSchema.parse(body);
    const rememberMe = validatedData.rememberMe !== false;

    // Support both email and username login
    const loginIdentifier = validatedData.email.includes("@")
      ? validatedData.email
      : validatedData.email;

    const attempt = await registerLoginAttempt({
      scope: "user",
      identifier: loginIdentifier,
      headers: request.headers,
    });
    if (!attempt.allowed) {
      return NextResponse.json({ error: LOGIN_LIMIT_MESSAGE }, { status: 429 });
    }

    const result = await loginUser(loginIdentifier, validatedData.password, {
      rememberMe,
      verifyToken: validatedData.verifyToken,
    });

    if (!result) {
      return NextResponse.json(
        { error: "البريد الإلكتروني أو كلمة المرور غير صحيحة" },
        { status: 401 }
      );
    }

    await attempt.succeeded();

    const response = NextResponse.json({
      success: true,
      user: result.user,
      rememberMe: true,
    });

    // دائماً كوكي دائمة — إغلاق التطبيق/المتصفح لا يسجّل خروجاً
    applySessionCookie(response, result.token);

    return response;
  } catch (error: any) {
    if (error instanceof EmailNotVerifiedError) {
      const detail =
        error.emailOutcome === "sent"
          ? "أرسلنا رابط تفعيل جديداً إلى بريدك الجامعي. افتحه ثم سجّل الدخول."
          : error.emailOutcome === "rate_limited"
            ? "افتح رابط التفعيل المرسل إلى بريدك الجامعي، أو انتظر قليلاً ثم أعد المحاولة لإرسال رابط جديد."
            : "تعذّر إرسال رابط التفعيل الآن. حاول لاحقاً أو راجع إدارة المنصة.";
      return NextResponse.json(
        { error: `لم يُفعَّل الحساب بعد. ${detail}`, code: "EMAIL_NOT_VERIFIED" },
        { status: 403 }
      );
    }
    console.error("Login error:", error);

    if (error.name === "ZodError") {
      return NextResponse.json(
        { error: "البيانات المدخلة غير صحيحة", details: error.errors },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { error: "حدث خطأ أثناء تسجيل الدخول" },
      { status: 500 }
    );
  }
}
