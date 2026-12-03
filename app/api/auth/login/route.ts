import { NextRequest, NextResponse } from "next/server";
import {
  loginUser,
  SESSION_REMEMBER_MAX_AGE_SECONDS,
} from "@/lib/auth";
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
      rememberMe,
    });

    // ضبط الكوكي على الاستجابة مباشرة لضمان بقاء الجلسة مع «تذكرني»
    if (rememberMe) {
      response.cookies.set("session", result.token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: SESSION_REMEMBER_MAX_AGE_SECONDS,
        expires: new Date(
          Date.now() + SESSION_REMEMBER_MAX_AGE_SECONDS * 1000
        ),
      });
    } else {
      // بدون تذكرني: كوكي جلسة المتصفح (تُحذف عند إغلاق المتصفح)
      response.cookies.set("session", result.token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
      });
    }

    return response;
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
