"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card } from "@/components/ui/card";
import {
  Eye,
  EyeOff,
  Loader2,
  Mail,
  Lock,
  Phone,
  ArrowRight,
  ArrowLeft,
} from "lucide-react";
import { register } from "./actions";
import { Toast } from "@/components/ui/toast";
import { useRouter } from "next/navigation";
import { useUniversityCatalog } from "@/lib/useUniversityCatalog";
import { cn } from "@/lib/utils";

const ACADEMIC_TITLES = ["أستاذ", "أستاذ مساعد", "مدرس", "مدرس مساعد"];

/** أحرف عربية + مسافات فقط */
const ARABIC_NAME_RE =
  /^[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]+(?:\s+[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]+)*$/;
/** أحرف إنجليزية مع رموز الاسم الشائعة في النشر: نقطة، شرطة، فاصلة عليا، فاصلة */
const ENGLISH_NAME_RE = /^(?=.*[A-Za-z])[A-Za-z\s.'’‘`,\-]+$/;
/** هاتف عراقي: 11 رقماً يبدأ بـ 07 */
const IRAQI_PHONE_RE = /^07\d{9}$/;

function filterArabicName(value: string): string {
  return value.replace(/[^\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\s]/g, "");
}

function filterEnglishName(value: string): string {
  return value.replace(/[^A-Za-z\s.'’‘`,\-]/g, "");
}

function filterIraqiPhone(value: string): string {
  return value.replace(/\D/g, "").slice(0, 11);
}

/** تطبيع للتخزين: +964 ثم الرقم الوطني بدون صفر البداية */
function normalizeIraqiPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  const national = digits.startsWith("0") ? digits.slice(1) : digits;
  return `+964${national}`;
}

export default function RegisterPage() {
  const router = useRouter();
  const catalog = useUniversityCatalog();
  const entityDepartments = (entity: string): string[] =>
    catalog.departmentsByEntity[entity] ?? [];
  const entityHasDepartments = (entity: string): boolean =>
    Boolean(entity) && entityDepartments(entity).length > 0;
  const [currentStep, setCurrentStep] = useState(1);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string>("");
  const [showToast, setShowToast] = useState(false);

  const [formData, setFormData] = useState({
    email: "",
    password: "",
    confirmPassword: "",
    fullNameAr: "",
    fullNameEn: "",
    phone: "",
    academicTitle: "",
    entity: "",
    department: "",
  });

  const showDepartmentField = entityHasDepartments(formData.entity);

  const validateStep1 = () => {
    const newErrors: Record<string, string> = {};

    if (!formData.email) {
      newErrors.email = "البريد الإلكتروني مطلوب";
    } else if (!formData.email.trim().toLowerCase().endsWith("@uobasrah.edu.iq")) {
      newErrors.email = "يجب أن يكون البريد من نطاق @uobasrah.edu.iq";
    }

    if (!formData.password) {
      newErrors.password = "كلمة المرور مطلوبة";
    } else if (formData.password.length < 8) {
      newErrors.password = "كلمة المرور يجب أن تكون 8 أحرف على الأقل";
    }

    if (!formData.confirmPassword) {
      newErrors.confirmPassword = "تأكيد كلمة المرور مطلوب";
    } else if (formData.password !== formData.confirmPassword) {
      newErrors.confirmPassword = "كلمات المرور غير متطابقة";
    }

    if (!formData.fullNameAr.trim()) {
      newErrors.fullNameAr = "الاسم بالعربية مطلوب";
    } else if (!ARABIC_NAME_RE.test(formData.fullNameAr.trim())) {
      newErrors.fullNameAr = "الاسم بالعربية يجب أن يحتوي أحرفاً عربية فقط";
    }

    if (!formData.fullNameEn.trim()) {
      newErrors.fullNameEn = "الاسم بالإنجليزية مطلوب";
    } else if (!ENGLISH_NAME_RE.test(formData.fullNameEn.trim())) {
      newErrors.fullNameEn =
        "الاسم بالإنجليزية يجب أن يحتوي أحرفاً إنجليزية، ويُسمح برموز الاسم مثل النقطة والشرطة";
    }

    if (!formData.phone) {
      newErrors.phone = "رقم الهاتف مطلوب";
    } else if (!IRAQI_PHONE_RE.test(formData.phone)) {
      newErrors.phone = "أدخل رقم هاتف عراقي من 11 رقماً يبدأ بـ 07 (مثل 07XXXXXXXXX)";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const validateStep2 = () => {
    const newErrors: Record<string, string> = {};

    if (!formData.academicTitle) {
      newErrors.academicTitle = "اللقب العلمي مطلوب";
    }

    if (!formData.entity) {
      newErrors.entity = "الكلية/التشكيل مطلوب";
    } else if (
      entityHasDepartments(formData.entity) &&
      !formData.department.trim()
    ) {
      newErrors.department = "القسم مطلوب";
    }

    if (!acceptedTerms) {
      newErrors.terms = "يجب الموافقة على الشروط والأحكام";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleNext = () => {
    if (validateStep1()) {
      setCurrentStep(2);
    }
  };

  const handleBack = () => {
    setCurrentStep(1);
  };

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, phone: filterIraqiPhone(e.target.value) });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateStep2()) return;

    setLoading(true);
    setSubmitError("");
    setErrors({});

    try {
      const formDataToSubmit = new FormData();
      formDataToSubmit.append("email", formData.email);
      formDataToSubmit.append("password", formData.password);
      formDataToSubmit.append("confirmPassword", formData.confirmPassword);
      formDataToSubmit.append("fullNameAr", formData.fullNameAr.trim());
      formDataToSubmit.append("fullNameEn", formData.fullNameEn.trim());
      formDataToSubmit.append("phone", normalizeIraqiPhone(formData.phone));
      formDataToSubmit.append("academicTitle", formData.academicTitle);
      formDataToSubmit.append("entity", formData.entity);
      if (showDepartmentField && formData.department.trim()) {
        formDataToSubmit.append("department", formData.department.trim());
      }

      const result = await register(formDataToSubmit);

      console.log("[Client] Register result:", result);

      if (!result) {
        console.error("[Client] No result returned from server action");
        setSubmitError("حدث خطأ غير متوقع. يرجى المحاولة مرة أخرى.");
        setLoading(false);
        return;
      }

      if (result.error) {
        console.log("[Client] Error:", result.error);
        if (result.field) {
          setErrors({ [result.field]: result.error });
        } else {
          setSubmitError(result.error);
        }
        setLoading(false);
        return;
      }

      if (result.success) {
        console.log("[Client] Success! Showing toast...");
        setShowToast(true);
        setLoading(false);

        setTimeout(() => {
          console.log("[Client] Redirecting to login...");
          router.push(
            result.pendingVerification
              ? "/login?registered=true&pending=true"
              : "/login?registered=true"
          );
        }, 2000);
        return;
      }

      console.error("[Client] Unexpected result:", result);
      setSubmitError("حدث خطأ غير متوقع. يرجى المحاولة مرة أخرى.");
      setLoading(false);
    } catch {
      setSubmitError("حدث خطأ غير متوقع. يرجى المحاولة مرة أخرى.");
      setLoading(false);
    }
  };

  const inputClass = (hasError?: boolean) =>
    cn(
      "h-11 rounded-xl border bg-white text-sm focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:border-primary",
      hasError ? "border-red-300" : "border-slate-200"
    );

  return (
    <div className="min-h-screen bg-[#F8FAFC]" dir="rtl">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_top,_rgba(219,234,254,0.55),_transparent_55%)]" />

      <div className="relative z-10 mx-auto max-w-3xl px-4 sm:px-6 py-8 md:py-12">
        <div className="mb-8 flex flex-col items-center text-center gap-3">
          <div className="relative h-16 w-16 rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
            <Image
              src="/uob-logo.png"
              alt="شعار جامعة البصرة"
              width={64}
              height={64}
              className="object-contain w-full h-full"
              priority
            />
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-slate-900">إنشاء حساب جديد</h1>
            <p className="mt-1 text-sm text-slate-500">
              تسجيل حساب تدريسي في واحة الباحث – جامعة البصرة
            </p>
            <p className="font-inter text-xs text-slate-500 mt-1">Oasis Research Platform</p>
          </div>
        </div>

        <Card className="rounded-xl border border-slate-200 bg-white p-5 sm:p-8 shadow-[0_16px_40px_-28px_rgba(15,23,42,0.35)]">
          <div className="mb-6 flex flex-wrap items-center justify-center gap-2 sm:gap-4 pb-5 border-b border-slate-100">
            <button
              type="button"
              onClick={() => setCurrentStep(1)}
              className={cn(
                "flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
                currentStep === 1
                  ? "bg-blue-50 border border-blue-200 text-primary"
                  : "text-slate-500"
              )}
            >
              <span
                className={cn(
                  "flex h-6 w-6 items-center justify-center rounded-full text-xs text-white",
                  currentStep === 1 ? "bg-primary" : "bg-slate-300"
                )}
              >
                1
              </span>
              المعلومات الشخصية
            </button>
            <ArrowLeft className="h-4 w-4 text-slate-300 rotate-180 sm:rotate-0" aria-hidden="true" />
            <button
              type="button"
              onClick={() => currentStep === 2 && setCurrentStep(2)}
              className={cn(
                "flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
                currentStep === 2
                  ? "bg-blue-50 border border-blue-200 text-primary"
                  : "text-slate-500"
              )}
            >
              <span
                className={cn(
                  "flex h-6 w-6 items-center justify-center rounded-full text-xs text-white",
                  currentStep === 2 ? "bg-primary" : "bg-slate-300"
                )}
              >
                2
              </span>
              المعلومات الأكاديمية
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            {submitError && (
              <div
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                role="alert"
              >
                {submitError}
              </div>
            )}

            {currentStep === 1 && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email" className="text-sm font-medium text-slate-700">
                    البريد الإلكتروني *
                  </Label>
                  <div className="relative">
                    <Mail className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500 pointer-events-none" />
                    <Input
                      id="email"
                      type="email"
                      placeholder="name@uobasrah.edu.iq"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      className={cn(inputClass(!!errors.email), "pr-10")}
                      dir="ltr"
                      required
                      disabled={loading}
                    />
                  </div>
                  {errors.email && <p className="text-xs text-red-600">{errors.email}</p>}
                  <p className="text-xs text-slate-500">يجب إدخال البريد الجامعي الرسمي</p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="password" className="text-sm font-medium text-slate-700">
                    كلمة المرور *
                  </Label>
                  <div className="relative">
                    <Lock className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500 pointer-events-none" />
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      placeholder="••••••••"
                      value={formData.password}
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      className={cn(inputClass(!!errors.password), "pr-10 pl-10")}
                      required
                      disabled={loading}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-600"
                      aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {errors.password && <p className="text-xs text-red-600">{errors.password}</p>}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="confirmPassword" className="text-sm font-medium text-slate-700">
                    تأكيد كلمة المرور *
                  </Label>
                  <div className="relative">
                    <Lock className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500 pointer-events-none" />
                    <Input
                      id="confirmPassword"
                      type={showConfirmPassword ? "text" : "password"}
                      placeholder="••••••••"
                      value={formData.confirmPassword}
                      onChange={(e) =>
                        setFormData({ ...formData, confirmPassword: e.target.value })
                      }
                      className={cn(inputClass(!!errors.confirmPassword), "pr-10 pl-10")}
                      required
                      disabled={loading}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-600"
                      aria-label={
                        showConfirmPassword ? "إخفاء تأكيد كلمة المرور" : "إظهار تأكيد كلمة المرور"
                      }
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {errors.confirmPassword && (
                    <p className="text-xs text-red-600">{errors.confirmPassword}</p>
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="fullNameAr" className="text-sm font-medium text-slate-700">
                      الاسم بالعربية *
                    </Label>
                    <Input
                      id="fullNameAr"
                      type="text"
                      placeholder="أدخل الاسم الكامل بالعربية"
                      value={formData.fullNameAr}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          fullNameAr: filterArabicName(e.target.value),
                        })
                      }
                      className={cn(inputClass(!!errors.fullNameAr), "text-right")}
                      dir="rtl"
                      lang="ar"
                      inputMode="text"
                      autoComplete="name"
                      required
                      disabled={loading}
                    />
                    {errors.fullNameAr && (
                      <p className="text-xs text-red-600">{errors.fullNameAr}</p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="fullNameEn" className="text-sm font-medium text-slate-700">
                      الاسم بالإنجليزية *
                    </Label>
                    <Input
                      id="fullNameEn"
                      type="text"
                      placeholder="Enter full name in English"
                      value={formData.fullNameEn}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          fullNameEn: filterEnglishName(e.target.value),
                        })
                      }
                      className={cn(inputClass(!!errors.fullNameEn), "text-left")}
                      dir="ltr"
                      lang="en"
                      inputMode="text"
                      autoComplete="name"
                      required
                      disabled={loading}
                    />
                    {errors.fullNameEn && (
                      <p className="text-xs text-red-600">{errors.fullNameEn}</p>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="phone" className="text-sm font-medium text-slate-700">
                    رقم الهاتف *
                  </Label>
                  <div className="relative">
                    <Phone className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500 pointer-events-none" />
                    <Input
                      id="phone"
                      type="tel"
                      placeholder="07XXXXXXXXX"
                      value={formData.phone}
                      onChange={handlePhoneChange}
                      className={cn(inputClass(!!errors.phone), "pr-10")}
                      dir="ltr"
                      inputMode="numeric"
                      autoComplete="tel"
                      maxLength={11}
                      minLength={11}
                      required
                      disabled={loading}
                    />
                  </div>
                  <p className="text-xs text-slate-500">
                    رقم عراقي من 11 رقماً يبدأ بـ 07
                  </p>
                  {errors.phone && <p className="text-xs text-red-600">{errors.phone}</p>}
                </div>

                <Button
                  type="button"
                  onClick={handleNext}
                  className="w-full h-11 rounded-xl bg-primary text-white font-medium hover:bg-blue-700"
                  disabled={loading}
                >
                  التالي
                  <ArrowLeft className="mr-2 h-4 w-4" />
                </Button>
              </div>
            )}

            {currentStep === 2 && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="academicTitle" className="text-sm font-medium text-slate-700">
                    اللقب العلمي *
                  </Label>
                  <Select
                    value={formData.academicTitle}
                    onValueChange={(value) => setFormData({ ...formData, academicTitle: value })}
                  >
                    <SelectTrigger className={inputClass(!!errors.academicTitle)}>
                      <SelectValue placeholder="اختر اللقب العلمي" />
                    </SelectTrigger>
                    <SelectContent>
                      {ACADEMIC_TITLES.map((title) => (
                        <SelectItem key={title} value={title}>
                          {title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {errors.academicTitle && (
                    <p className="text-xs text-red-600">{errors.academicTitle}</p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="entity" className="text-sm font-medium text-slate-700">
                    الكلية/التشكيل *
                  </Label>
                  <Select
                    value={formData.entity || undefined}
                    onValueChange={(value) => {
                      setFormData({
                        ...formData,
                        entity: value,
                        department: "",
                      });
                      setErrors((prev) => {
                        const next = { ...prev };
                        delete next.entity;
                        delete next.department;
                        return next;
                      });
                    }}
                  >
                    <SelectTrigger className={inputClass(!!errors.entity)}>
                      <SelectValue placeholder="اختر الكلية/التشكيل" />
                    </SelectTrigger>
                    <SelectContent>
                      {catalog.names.map((entity) => (
                        <SelectItem key={entity} value={entity}>
                          {entity}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {errors.entity && <p className="text-xs text-red-600">{errors.entity}</p>}
                </div>

                {showDepartmentField ? (
                  <div className="space-y-2">
                    <Label htmlFor="department" className="text-sm font-medium text-slate-700">
                      القسم *
                    </Label>
                    <Select
                      value={formData.department || undefined}
                      onValueChange={(value) => {
                        setFormData({ ...formData, department: value });
                        setErrors((prev) => {
                          const next = { ...prev };
                          delete next.department;
                          return next;
                        });
                      }}
                    >
                      <SelectTrigger className={inputClass(!!errors.department)}>
                        <SelectValue placeholder="اختر القسم" />
                      </SelectTrigger>
                      <SelectContent>
                        {entityDepartments(formData.entity).map((dept) => (
                          <SelectItem key={dept} value={dept}>
                            {dept}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {errors.department && (
                      <p className="text-xs text-red-600">{errors.department}</p>
                    )}
                  </div>
                ) : formData.entity ? (
                  <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-600">
                    هذا التشكيل لا يحتوي أقساماً، لذلك لن يُطلب اختيار قسم.
                  </p>
                ) : null}

                <div className="space-y-2">
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={acceptedTerms}
                      onChange={(e) => setAcceptedTerms(e.target.checked)}
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary/20"
                      required
                    />
                    <span className="text-sm text-slate-700">
                      أوافق على{" "}
                      <Link href="/terms" className="text-primary hover:underline">
                        الشروط والأحكام
                      </Link>{" "}
                      و{" "}
                      <Link href="/privacy" className="text-primary hover:underline">
                        سياسة الخصوصية
                      </Link>
                    </span>
                  </label>
                  {errors.terms && <p className="text-xs text-red-600">{errors.terms}</p>}
                </div>

                <div className="flex gap-3">
                  <Button
                    type="button"
                    onClick={handleBack}
                    variant="outline"
                    className="flex-1 h-11 rounded-xl border-slate-200 text-slate-700 hover:bg-slate-50"
                    disabled={loading}
                  >
                    <ArrowRight className="ml-2 h-4 w-4" />
                    رجوع
                  </Button>
                  <Button
                    type="submit"
                    className="flex-1 h-11 rounded-xl bg-primary text-white font-medium hover:bg-blue-700"
                    disabled={loading || !acceptedTerms}
                  >
                    {loading ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        جاري الإنشاء...
                      </>
                    ) : (
                      "إنشاء حساب"
                    )}
                  </Button>
                </div>
              </div>
            )}

            <div className="text-center text-sm pt-4 border-t border-slate-100">
              <span className="text-slate-500">لديك حساب بالفعل؟ </span>
              <Link href="/login" className="font-medium text-primary hover:underline">
                تسجيل الدخول
              </Link>
            </div>
          </form>
        </Card>
      </div>

      {showToast && (
        <Toast
          message="تم إنشاء الحساب بنجاح"
          type="success"
          duration={2000}
          onClose={() => setShowToast(false)}
        />
      )}
    </div>
  );
}
