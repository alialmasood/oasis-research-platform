import { NextRequest, NextResponse } from "next/server";
import {
  loginUser,
  SESSION_REMEMBER_MAX_AGE_SECONDS,
} from "@/lib/auth";
import { loginSchema } from "@/lib/validations/auth";
import { cookies } from "next/headers";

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

    const cookieStore = await cookies();
    const cookieOptions: {
      httpOnly: boolean;
      secure: boolean;
      sameSite: "lax";
      path: string;
      maxAge?: number;
    } = {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    };

    if (rememberMe) {
      // جلسة ممتدة على الجهاز حتى تسجيل الخروج أو انتهاء المدة
      cookieOptions.maxAge = SESSION_REMEMBER_MAX_AGE_SECONDS;
    }
    // بدون تذكرني: كوكي جلسة المتصفح (تُحذف عند إغلاق المتصفح)

    cookieStore.set("session", result.token, cookieOptions);

    return NextResponse.json({
      success: true,
      user: result.user,
      rememberMe,
    });
  } catch (error: any) {
    console.error("Login error:", error);

    if (error.name === "ZodError") {
      return NextResponse.json(
        { error: "البيانات المدخلة غير صحيحة", details: error.errors },
        { status: 400 }
      );
    }

    // عدم إرجاع تفاصيل الخطأ الداخلية للعميل (منع تسريب معلومات)
    return NextResponse.json(
      { error: "حدث خطأ أثناء تسجيل الدخول" },
      { status: 500 }
    );
  }
}
