"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Toast } from "@/components/ui/toast";
import { CheckCircle2, Eye, EyeOff, Loader2, Lock, Mail } from "lucide-react";
import { OasisLoginShell } from "./OasisLoginShell";
import { resolvePostLoginPath } from "@/lib/auth/postLoginRedirect";

function LoginAuthFormInner() {
  const searchParams = useSearchParams();
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showToast, setShowToast] = useState(false);
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotSuccess, setForgotSuccess] = useState("");
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [validationErrors, setValidationErrors] = useState({
    identifier: "",
    password: "",
    forgotEmail: "",
  });
  const [rememberMe, setRememberMe] = useState(true);
  const [formData, setFormData] = useState({
    identifier: "",
    password: "",
  });

  useEffect(() => {
    if (searchParams.get("registered") === "true") {
      setShowToast(true);
    }
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    const nextErrors = {
      identifier: formData.identifier.trim() ? "" : "يرجى إدخال البريد الجامعي أو اسم المستخدم.",
      password: formData.password ? "" : "يرجى إدخال كلمة المرور.",
      forgotEmail: "",
    };
    setValidationErrors(nextErrors);
    if (nextErrors.identifier || nextErrors.password) {
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: formData.identifier,
          password: formData.password,
          // الإبقاء على الجلسة بعد إغلاق التطبيق/المتصفح
          rememberMe: true,
          verifyToken: searchParams.get("verify") ?? undefined,
        }),
        credentials: "include",
      });

      const data = await response.json();
      if (!response.ok) {
        setError(data?.error || "حدث خطأ أثناء تسجيل الدخول");
        setLoading(false);
        return;
      }

      if (!data?.success) {
        setError("فشل تسجيل الدخول، يرجى المحاولة مرة أخرى");
        setLoading(false);
        return;
      }

      const roles: string[] = Array.isArray(data?.user?.roles) ? data.user.roles : [];
      const nextParam = searchParams.get("next");
      const target = resolvePostLoginPath(roles, nextParam);
      window.location.href = target;
    } catch {
      setError("حدث خطأ أثناء تسجيل الدخول");
    } finally {
      setLoading(false);
    }
  };

  const openForgotModal = () => {
    setForgotSuccess("");
    setForgotLoading(false);
    setValidationErrors((prev) => ({ ...prev, forgotEmail: "" }));
    setShowForgotModal(true);
  };

  const closeForgotModal = () => {
    if (forgotLoading) return;
    setShowForgotModal(false);
    setForgotEmail("");
    setForgotSuccess("");
    setValidationErrors((prev) => ({ ...prev, forgotEmail: "" }));
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (forgotLoading) return;

    const trimmed = forgotEmail.trim();
    if (!trimmed) {
      setValidationErrors((prev) => ({
        ...prev,
        forgotEmail: "يرجى إدخال البريد الإلكتروني الجامعي.",
      }));
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setValidationErrors((prev) => ({
        ...prev,
        forgotEmail: "صيغة البريد الإلكتروني غير صحيحة.",
      }));
      return;
    }

    setForgotLoading(true);
    setForgotSuccess("");
    setValidationErrors((prev) => ({ ...prev, forgotEmail: "" }));

    try {
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmed }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok && response.status === 400 && data?.error) {
        setValidationErrors((prev) => ({
          ...prev,
          forgotEmail: String(data.error),
        }));
        return;
      }

      setForgotSuccess(
        typeof data?.message === "string" && data.message
          ? data.message
          : "إذا كان البريد الإلكتروني مرتبطًا بحساب مسجل ومؤهل في منصة واحة الباحث، فسيتم إرسال رابط استعادة كلمة المرور إليه. يرجى مراجعة صندوق البريد الوارد أو البريد غير المرغوب فيه."
      );
    } catch {
      setValidationErrors((prev) => ({
        ...prev,
        forgotEmail: "تعذر الاتصال بالخادم. تحقق من الشبكة ثم حاول مرة أخرى.",
      }));
    } finally {
      setForgotLoading(false);
    }
  };

  return (
    <>
      <div className="mb-7">
        {/* مكرر مع واجهة المقدمة على الهاتف — يظهر من sm فما فوق فقط */}
        <div className="oasis-form-brand hidden flex-col items-center gap-1.5 text-center sm:flex">
          <h1 className="text-2xl font-bold leading-tight tracking-tight text-slate-900 sm:text-3xl">
            واحة الباحث
          </h1>
          <p className="font-inter text-[0.8rem] font-medium tracking-[0.08em] text-slate-400 sm:text-[0.85rem]">
            Oasis Research Platform
          </p>
        </div>
        <div className="space-y-1 text-center sm:pt-5 sm:text-right">
          <h2 className="text-lg font-semibold text-slate-800">مرحبًا بك</h2>
          <p className="text-sm text-slate-500">أدخل بيانات حسابك للوصول إلى منصتك البحثية.</p>
        </div>
      </div>

      {searchParams.get("registered") === "true" && (
        <div
          className="mb-4 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          role="status"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 mt-0.5" aria-hidden="true" />
          <p>
            {searchParams.get("pending") === "true"
              ? "تم إنشاء الحساب. أرسلنا رابط تفعيل إلى بريدك الجامعي؛ افتحه ثم سجّل الدخول. راجع أيضاً مجلد الرسائل غير المرغوبة."
              : "تم إنشاء الحساب بنجاح، يمكنك الآن تسجيل الدخول."}
          </p>
        </div>
      )}

      {searchParams.get("verify") && (
        <div
          className="mb-4 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800"
          role="status"
        >
          خطوة أخيرة: سجّل الدخول بالبريد وكلمة المرور اللذين سجّلت بهما ليُفعَّل حسابك.
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            role="alert"
          >
            {error}
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="identifier" className="text-sm font-medium text-slate-700">
            البريد الجامعي أو اسم المستخدم
          </Label>
          <div className="relative">
            <Mail className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
            <Input
              id="identifier"
              type="text"
              placeholder="name@uobasrah.edu.iq"
              value={formData.identifier}
              onChange={(e) => {
                setFormData({ ...formData, identifier: e.target.value });
                if (validationErrors.identifier) {
                  setValidationErrors((prev) => ({ ...prev, identifier: "" }));
                }
              }}
              className="h-12 rounded-xl border-slate-200 bg-white pr-10 text-sm focus-visible:ring-2 focus-visible:ring-[#2563EB]/20 focus-visible:border-[#2563EB]"
              dir="ltr"
              required
              autoFocus
              disabled={loading}
            />
          </div>
          {validationErrors.identifier && (
            <p className="text-xs text-red-600">{validationErrors.identifier}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password" className="text-sm font-medium text-slate-700">
            كلمة المرور
          </Label>
          <div className="relative">
            <Lock className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              placeholder="••••••••"
              value={formData.password}
              onChange={(e) => {
                setFormData({ ...formData, password: e.target.value });
                if (validationErrors.password) {
                  setValidationErrors((prev) => ({ ...prev, password: "" }));
                }
              }}
              onKeyUp={(e) => setCapsLockOn(e.getModifierState("CapsLock"))}
              onKeyDown={(e) => setCapsLockOn(e.getModifierState("CapsLock"))}
              className="h-12 rounded-xl border-slate-200 bg-white pr-10 pl-10 text-sm focus-visible:ring-2 focus-visible:ring-[#2563EB]/20 focus-visible:border-[#2563EB]"
              required
              disabled={loading}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/30 rounded"
              aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {validationErrors.password && (
            <p className="text-xs text-red-600">{validationErrors.password}</p>
          )}
          {capsLockOn && (
            <p className="text-xs text-amber-600">تنبيه: زر Caps Lock مفعل.</p>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 text-sm">
          <button
            type="button"
            onClick={openForgotModal}
            className="shrink-0 whitespace-nowrap text-[#2563EB] hover:text-[#1D4ED8] focus-visible:outline-none focus-visible:underline"
            disabled={loading}
          >
            نسيت كلمة المرور؟
          </button>
          <label className="flex cursor-pointer items-center gap-2 text-slate-600">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-3.5 w-3.5 shrink-0 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]/20"
              disabled={loading}
            />
            <span className="leading-tight">
              تذكرني
              <span className="mt-0.5 hidden text-[11px] text-slate-400 sm:block">
                ابقَ مسجّلاً على هذا الجهاز حتى تضغط تسجيل الخروج.
              </span>
            </span>
          </label>
        </div>

        <Button
          type="submit"
          className="w-full h-12 rounded-xl bg-[#2563EB] text-white font-semibold hover:bg-[#1D4ED8]"
          disabled={loading}
        >
          {loading ? (
            <>
              <Loader2 className="ml-2 h-4 w-4 animate-spin" />
              جاري تسجيل الدخول...
            </>
          ) : (
            "تسجيل الدخول"
          )}
        </Button>

        <p className="text-center text-sm text-slate-500">
          ليس لديك حساب؟{" "}
          <Link
            href="/register"
            className="font-medium text-[#2563EB] hover:text-[#1D4ED8] focus-visible:underline"
          >
            إنشاء حساب جديد
          </Link>
        </p>
      </form>

      {showToast && (
        <Toast
          message="تم إنشاء الحساب بنجاح، يمكنك الآن تسجيل الدخول."
          type="success"
          duration={2000}
          onClose={() => setShowToast(false)}
        />
      )}

      {showForgotModal && (
        <ForgotPasswordModal
          email={forgotEmail}
          error={validationErrors.forgotEmail}
          success={forgotSuccess}
          loading={forgotLoading}
          onClose={closeForgotModal}
          onChange={(value) => {
            setForgotEmail(value);
            if (validationErrors.forgotEmail) {
              setValidationErrors((prev) => ({ ...prev, forgotEmail: "" }));
            }
          }}
          onSubmit={handleForgotSubmit}
        />
      )}
    </>
  );
}

type ForgotPasswordModalProps = {
  email: string;
  error: string;
  success: string;
  loading: boolean;
  onChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
};

function ForgotPasswordModal({
  email,
  error,
  success,
  loading,
  onChange,
  onSubmit,
  onClose,
}: ForgotPasswordModalProps) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !loading) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [loading, onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="forgot-password-title"
    >
      <button
        type="button"
        className="absolute inset-0 bg-slate-900/25 backdrop-blur-sm"
        aria-label="إغلاق نافذة استعادة كلمة المرور"
        onClick={onClose}
        disabled={loading}
      />
      <Card className="relative z-10 w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
        <div className="text-center space-y-1 mb-4">
          <div id="forgot-password-title" className="text-sm font-semibold text-slate-800">
            استعادة كلمة المرور
          </div>
          <div className="text-xs text-slate-500 leading-relaxed">
            أدخل البريد الإلكتروني الجامعي المرتبط بحسابك في منصة واحة الباحث، وسنرسل إليك رابطًا لتعيين كلمة مرور جديدة.
          </div>
        </div>

        {success ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-3 text-xs leading-relaxed text-emerald-800">
              <div className="mb-1 flex items-center justify-center gap-1.5 font-semibold">
                <CheckCircle2 className="h-4 w-4" />
                تم استلام الطلب
              </div>
              {success}
            </div>
            <div className="flex items-center justify-between gap-2">
              <Button type="button" variant="secondary" onClick={onClose}>
                إغلاق
              </Button>
              <Button
                type="button"
                className="bg-[#2563EB] text-white hover:bg-[#1D4ED8]"
                onClick={onClose}
              >
                العودة إلى تسجيل الدخول
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="forgotEmail" className="text-xs font-medium text-slate-600">
                البريد الإلكتروني الجامعي
              </Label>
              <Input
                id="forgotEmail"
                type="email"
                autoComplete="email"
                inputMode="email"
                placeholder="name@uobasrah.edu.iq"
                value={email}
                onChange={(e) => onChange(e.target.value)}
                disabled={loading}
                aria-invalid={Boolean(error)}
                className="h-10 rounded-xl border-slate-200 bg-white text-sm focus-visible:ring-2 focus-visible:ring-[#2563EB]/20 focus-visible:border-[#2563EB]"
              />
              {error && (
                <p className="text-xs text-red-600" role="alert">
                  {error}
                </p>
              )}
            </div>
            <div className="flex items-center justify-between gap-2">
              <Button type="button" variant="secondary" onClick={onClose} disabled={loading}>
                إلغاء
              </Button>
              <Button
                type="submit"
                className="bg-[#2563EB] text-white hover:bg-[#1D4ED8]"
                disabled={loading}
              >
                {loading ? (
                  <>
                    <Loader2 className="ml-2 h-4 w-4 animate-spin" />
                    جاري الإرسال...
                  </>
                ) : (
                  "إرسال رابط الاستعادة"
                )}
              </Button>
            </div>
          </form>
        )}
      </Card>
    </div>
  );
}

export function OasisLoginExperience({ presenceNote }: { presenceNote?: string }) {
  return (
    <OasisLoginShell presenceNote={presenceNote}>
      <Suspense fallback={<div className="min-h-[240px]" aria-hidden="true" />}>
        <LoginAuthFormInner />
      </Suspense>
    </OasisLoginShell>
  );
}
