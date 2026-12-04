import { NextRequest, NextResponse } from "next/server";
import { loginUser } from "@/lib/auth";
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

    const result = await loginUser(loginIdentifier, validatedData.password, {
      rememberMe,
    });

    if (!result) {
      return NextResponse.json(
        { error: "البريد الإلكتروني أو كلمة المرور غير صحيحة" },
        { status: 401 }
      );
    }

    const response = NextResponse.json({
      success: true,
      user: result.user,
      rememberMe: true,
    });

    // دائماً كوكي دائمة — إغلاق التطبيق/المتصفح لا يسجّل خروجاً
    applySessionCookie(response, result.token);

    return response;
  } catch (error: any) {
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
