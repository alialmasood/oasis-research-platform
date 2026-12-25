import { z } from "zod";
import {
  PASSWORD_RESET_MAX_BYTES,
  PASSWORD_RESET_MIN_LENGTH,
} from "@/lib/auth/passwordResetConfig";

export const loginSchema = z.object({
  email: z.string().min(1, "اسم المستخدم أو البريد الإلكتروني مطلوب"),
  password: z.string().min(6, "كلمة المرور يجب أن تكون 6 أحرف على الأقل"),
  /** عند التفعيل تبقى الجلسة على الجهاز حتى تسجيل الخروج */
  rememberMe: z.boolean().optional().default(true),
  /** رمز رابط تفعيل البريد — يُرسل مع أول دخول بعد التسجيل */
  verifyToken: z.string().max(1000).optional(),
});

export const registerSchema = z.object({
  fullName: z.string().min(2, "الاسم يجب أن يكون حرفين على الأقل"),
  email: z.string().email("البريد الإلكتروني غير صحيح"),
  username: z.string().min(3, "اسم المستخدم يجب أن يكون 3 أحرف على الأقل"),
  password: z.string().min(6, "كلمة المرور يجب أن تكون 6 أحرف على الأقل"),
  department: z.string().optional(),
});

export const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "البريد الإلكتروني الجامعي مطلوب")
    .email("صيغة البريد الإلكتروني غير صحيحة")
    .max(254, "البريد الإلكتروني غير صالح"),
});

export const resetPasswordSchema = z
  .object({
    token: z.string().min(20, "رابط الاستعادة غير صالح").max(200, "رابط الاستعادة غير صالح"),
    password: z
      .string()
      .min(PASSWORD_RESET_MIN_LENGTH, `كلمة المرور يجب أن تكون ${PASSWORD_RESET_MIN_LENGTH} أحرف على الأقل`)
      .refine(
        (value) => Buffer.byteLength(value, "utf8") <= PASSWORD_RESET_MAX_BYTES,
        "كلمة المرور طويلة جدًا. يرجى اختيار كلمة أقصر."
      ),
    confirmPassword: z.string().min(1, "تأكيد كلمة المرور مطلوب"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "كلمتا المرور غير متطابقتين",
    path: ["confirmPassword"],
  });

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
