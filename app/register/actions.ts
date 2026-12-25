"use server";

import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import {
  canSendVerificationEmail,
  isEmailVerificationEnabled,
  isPendingVerification,
  sendVerificationEmail,
} from "@/lib/auth/emailVerification";

// Schema للتحقق من بيانات التسجيل
const registerSchema = z.object({
  email: z
    .string()
    .email("البريد الإلكتروني غير صحيح")
    .refine((email) => email.endsWith("@uobasrah.edu.iq"), {
      message: "يجب أن يكون البريد من نطاق @uobasrah.edu.iq",
    }),
  password: z.string().min(8, "كلمة المرور يجب أن تكون 8 أحرف على الأقل"),
  confirmPassword: z.string(),
  fullNameAr: z
    .string()
    .min(1, "الاسم بالعربية مطلوب")
    .regex(
      /^[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]+(?:\s+[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]+)*$/,
      "الاسم بالعربية يجب أن يحتوي أحرفاً عربية فقط"
    ),
  fullNameEn: z
    .string()
    .min(1, "الاسم بالإنجليزية مطلوب")
    .regex(
      /^(?=.*[A-Za-z])[A-Za-z\s.'’‘`,\-]+$/,
      "الاسم بالإنجليزية يجب أن يحتوي أحرفاً إنجليزية، ويُسمح برموز الاسم مثل النقطة والشرطة"
    ),
  phone: z
    .string()
    .regex(
      /^\+9647\d{9}$/,
      "رقم الهاتف غير صالح — استخدم رقماً عراقياً من 11 رقماً يبدأ بـ 07"
    ),
  academicTitle: z.string().min(1, "اللقب العلمي مطلوب"),
  entity: z.string().min(1, "الكلية/التشكيل مطلوب"),
  department: z.string().optional(),
}).refine((data) => data.password === data.confirmPassword, {
  message: "كلمات المرور غير متطابقة",
  path: ["confirmPassword"],
});

export async function register(formData: FormData) {
  try {
    // استخراج البيانات من FormData
    const departmentRaw = formData.get("department");
    const departmentValue =
      typeof departmentRaw === "string" &&
      departmentRaw.trim() &&
      departmentRaw.trim() !== "لا توجد أقسام"
        ? departmentRaw.trim()
        : undefined;

    const phoneRaw = String(formData.get("phone") ?? "").trim();
    const phoneDigits = phoneRaw.replace(/\D/g, "");
    // يقبل فقط 07XXXXXXXXX (11) أو الصيغة المخزّنة +9647XXXXXXXXX
    let phoneNormalized = phoneRaw;
    if (/^07\d{9}$/.test(phoneDigits)) {
      phoneNormalized = `+964${phoneDigits.slice(1)}`;
    } else if (/^9647\d{9}$/.test(phoneDigits)) {
      phoneNormalized = `+${phoneDigits}`;
    } else if (/^\+9647\d{9}$/.test(phoneRaw)) {
      phoneNormalized = phoneRaw;
    } else {
      phoneNormalized = phoneRaw; // سيُرفض لاحقاً عبر zod إن لم يطابق +9647…
    }

    const rawData = {
      email: String(formData.get("email") ?? "").trim().toLowerCase(),
      password: formData.get("password") as string,
      confirmPassword: formData.get("confirmPassword") as string,
      fullNameAr: String(formData.get("fullNameAr") ?? "").trim(),
      fullNameEn: String(formData.get("fullNameEn") ?? "").trim(),
      phone: phoneNormalized,
      academicTitle: formData.get("academicTitle") as string,
      entity: formData.get("entity") as string,
      department: departmentValue,
    };

    // التحقق من صحة البيانات
    const validatedData = registerSchema.parse(rawData);

    // التحقق من عدم وجود email مكرر
    const mustVerify = isEmailVerificationEnabled();
    if (mustVerify && !canSendVerificationEmail()) {
      console.error(
        "[register] Email verification needs SMTP_* and APP_BASE_URL. Registration is closed until they are set."
      );
      return {
        error: "التسجيل غير متاح مؤقتاً. يرجى المحاولة لاحقاً أو مراجعة إدارة المنصة.",
      };
    }

    const existingUser = await prisma.user.findFirst({
      where: { email: { equals: validatedData.email, mode: "insensitive" } },
      select: { id: true, isActive: true },
    });
    // تسجيل سابق لم يؤكد أحد بريده لا يحجز العنوان عن صاحبه الحقيقي.
    const replacePending =
      existingUser !== null &&
      !existingUser.isActive &&
      (await isPendingVerification(existingUser.id));

    if (existingUser && !replacePending) {
      return {
        error: "البريد الإلكتروني مستخدم بالفعل",
        field: "email",
      };
    }

    // تشفير كلمة المرور
    const passwordHash = await bcrypt.hash(validatedData.password, 10);

    // إنشاء المستخدم الجديد (عند تفعيل التحقق: غير نشط حتى يؤكد بريده)
    const profile = {
      email: validatedData.email,
      passwordHash,
      fullNameAr: validatedData.fullNameAr,
      fullNameEn: validatedData.fullNameEn,
      phone: validatedData.phone,
      academicTitle: validatedData.academicTitle,
      entity: validatedData.entity,
      department: validatedData.department ?? null,
      role: "RESEARCHER",
      isActive: !mustVerify,
    };
    const newUser = replacePending
      ? await prisma.user.update({
          // الشروط تُعاد هنا: قد يكون الحساب فُعّل بعد الفحص أعلاه.
          where: {
            id: existingUser!.id,
            isActive: false,
            emailVerification: { verifiedAt: null },
          },
          data: profile,
        })
      : await prisma.user.create({
          data: {
            ...profile,
            ...(mustVerify ? { emailVerification: { create: {} } } : {}),
          },
        });

    // البحث عن دور RESEARCHER أو إنشائه إذا لم يكن موجوداً
    let researcherRole = await prisma.role.findUnique({
      where: { name: "RESEARCHER" },
    });

    if (!researcherRole) {
      researcherRole = await prisma.role.create({
        data: {
          name: "RESEARCHER",
          description: "باحث",
        },
      });
    }

    // إضافة دور RESEARCHER للمستخدم الجديد
    await prisma.userRole.createMany({
      data: [{ userId: newUser.id, roleId: researcherRole.id }],
      skipDuplicates: true,
    });

    // إنشاء رابط السيرة العامة من الاسم الإنجليزي (للفهرسة والمشاركة)
    try {
      const { ensureUserProfileSlug } = await import("@/lib/cv/slug");
      await ensureUserProfileSlug(newUser.id);
    } catch (slugError) {
      console.error("[Server Action] Failed to create profile slug:", slugError);
    }

    const { notifyAdminsOfNewResearcherSafe } = await import(
      "@/lib/notifications/adminActivityNotifications"
    );
    await notifyAdminsOfNewResearcherSafe(newUser.id);

    if (!mustVerify) {
      const { notifyEntityPeersOfNewResearcherSafe } = await import(
        "@/lib/notifications/peerEntityNotifications"
      );
      await notifyEntityPeersOfNewResearcherSafe(newUser.id);
    }

    // إرجاع success بدلاً من redirect مباشرة
    console.log("[Server Action] User created successfully:", newUser.id);
    if (mustVerify) {
      // إن فشل الإرسال فأول محاولة دخول بكلمة المرور الصحيحة ترسل رابطاً جديداً.
      await sendVerificationEmail({
        id: newUser.id,
        email: newUser.email,
        name: newUser.fullNameAr,
      });
    }
    return {
      success: true,
      pendingVerification: mustVerify,
      message: "تم إنشاء الحساب بنجاح",
    };
  } catch (error) {
    // معالجة أخطاء Zod
    if (error instanceof z.ZodError) {
      const firstError = error.issues[0];
      return {
        error: firstError.message,
        field: firstError.path[0] as string,
      };
    }

    // معالجة أخطاء قاعدة البيانات
    if (error instanceof Error) {
      // التحقق من أخطاء Prisma المحددة
      if (error.message.includes("Unique constraint")) {
        return {
          error: "البريد الإلكتروني مستخدم بالفعل",
          field: "email",
        };
      }
      return {
        error: error.message || "حدث خطأ أثناء التسجيل",
      };
    }

    return {
      error: "حدث خطأ غير متوقع أثناء التسجيل",
    };
  }
}
