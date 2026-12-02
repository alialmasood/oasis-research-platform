"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CheckCircle2, Eye, EyeOff, Loader2, Lock } from "lucide-react";

type VerifyState =
  | "verifying"
  | "valid"
  | "invalid"
  | "expired"
  | "used"
  | "revoked"
  | "ineligible"
  | "error";

function strengthLabel(password: string): { label: string; width: string; color: string } {
  const length = password.length;
  const hasLetter = /[A-Za-z\u0600-\u06FF]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasSymbol = /[^A-Za-z0-9\u0600-\u06FF]/.test(password);
  let score = 0;
  if (length >= 8) score += 1;
  if (length >= 12) score += 1;
  if (hasLetter && hasNumber) score += 1;
  if (hasSymbol) score += 1;

  if (!password) return { label: "", width: "0%", color: "bg-slate-200" };
  if (score <= 1) return { label: "ضعيفة", width: "33%", color: "bg-rose-500" };
  if (score === 2) return { label: "متوسطة", width: "66%", color: "bg-amber-500" };
  return { label: "قوية", width: "100%", color: "bg-emerald-500" };
}

export function ResetPasswordClient() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";

  const [verifyState, setVerifyState] = useState<VerifyState>(
    token ? "verifying" : "invalid"
  );
  const [verifyMessage, setVerifyMessage] = useState(
    "رابط استعادة كلمة المرور غير صالح أو انتهت مدة صلاحيته. يرجى طلب رابط جديد."
  );
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState("");
  const [success, setSuccess] = useState(false);

  const strength = useMemo(() => strengthLabel(password), [password]);

  useEffect(() => {
    if (!token) {
      setVerifyState("invalid");
      return;
    }

    let cancelled = false;
    const run = async () => {
      setVerifyState("verifying");
      try {
        const response = await fetch(
          `/api/auth/reset-password/verify?token=${encodeURIComponent(token)}`,
          { method: "GET", cache: "no-store" }
        );
        const data = await response.json().catch(() => ({}));
        if (cancelled) return;

        if (response.ok && data?.valid) {
          setVerifyState("valid");
          return;
        }

        const status = (data?.status as VerifyState) || "invalid";
        setVerifyState(status);
        setVerifyMessage(
          typeof data?.message === "string" && data.message
            ? data.message
            : "رابط استعادة كلمة المرور غير صالح أو انتهت مدة صلاحيته. يرجى طلب رابط جديد."
        );
      } catch {
        if (!cancelled) {
          setVerifyState("error");
          setVerifyMessage("تعذر التحقق من الرابط. حاول مرة أخرى.");
        }
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || verifyState !== "valid") return;

    if (password.length < 8) {
      setFormError("كلمة المرور يجب أن تكون 8 أحرف على الأقل.");
      return;
    }
    if (new TextEncoder().encode(password).length > 72) {
      setFormError("كلمة المرور طويلة جدًا. يرجى اختيار كلمة أقصر.");
      return;
    }
    if (password !== confirmPassword) {
      setFormError("كلمتا المرور غير متطابقتين.");
      return;
    }

    setLoading(true);
    setFormError("");

    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          password,
          confirmPassword,
        }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setFormError(
          typeof data?.error === "string" && data.error
            ? data.error
            : "تعذر تحديث كلمة المرور. يرجى المحاولة لاحقًا."
        );
        if (data?.status && data.status !== "valid") {
          setVerifyState(data.status as VerifyState);
          setVerifyMessage(
            typeof data?.error === "string"
              ? data.error
              : "رابط استعادة كلمة المرور غير صالح أو انتهت مدة صلاحيته. يرجى طلب رابط جديد."
          );
        }
        return;
      }

      setSuccess(true);
      setPassword("");
      setConfirmPassword("");
    } catch {
      setFormError("تعذر الاتصال بالخادم. تحقق من الشبكة ثم حاول مرة أخرى.");
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="space-y-6 text-center sm:text-right">
        <div className="space-y-2">
          <div className="mx-auto sm:mx-0 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">تم التحديث بنجاح</h1>
          <p className="text-sm leading-relaxed text-slate-600">
            تم تغيير كلمة المرور بنجاح. يمكنك الآن تسجيل الدخول باستخدام كلمة المرور الجديدة.
          </p>
        </div>
        <Button asChild className="w-full h-12 rounded-xl bg-[#2563EB] text-white hover:bg-[#1D4ED8]">
          <Link href="/login">العودة إلى تسجيل الدخول</Link>
        </Button>
      </div>
    );
  }

  if (verifyState === "verifying") {
    return (
      <div className="flex min-h-[240px] flex-col items-center justify-center gap-3 text-slate-600">
        <Loader2 className="h-6 w-6 animate-spin text-[#2563EB]" />
        <p className="text-sm">جاري التحقق من رابط الاستعادة...</p>
      </div>
    );
  }

  if (verifyState !== "valid") {
    return (
      <div className="space-y-6 text-center sm:text-right">
        <div className="space-y-2">
          <h1 className="text-xl font-bold text-slate-900">رابط غير صالح</h1>
          <p className="text-sm leading-relaxed text-slate-600">{verifyMessage}</p>
        </div>
        <div className="flex flex-col gap-2">
          <Button asChild className="w-full h-12 rounded-xl bg-[#2563EB] text-white hover:bg-[#1D4ED8]">
            <Link href="/login">العودة إلى تسجيل الدخول</Link>
          </Button>
          <Button asChild variant="secondary" className="w-full h-11 rounded-xl">
            <Link href="/login">طلب رابط جديد</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1 text-center sm:text-right">
        <h1 className="text-xl font-bold text-slate-900">تعيين كلمة مرور جديدة</h1>
        <p className="text-sm leading-relaxed text-slate-500">
          يرجى اختيار كلمة مرور جديدة وآمنة لحسابك في منصة واحة الباحث.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="newPassword" className="text-xs font-medium text-slate-600">
            كلمة المرور الجديدة
          </Label>
          <div className="relative">
            <Lock className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              id="newPassword"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (formError) setFormError("");
              }}
              disabled={loading}
              className="h-12 rounded-xl border-slate-200 bg-white pr-10 pl-10 text-sm focus-visible:ring-2 focus-visible:ring-[#2563EB]/20 focus-visible:border-[#2563EB]"
            />
            <button
              type="button"
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {password && (
            <div className="space-y-1 pt-1">
              <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div className={`h-full ${strength.color}`} style={{ width: strength.width }} />
              </div>
              <p className="text-[11px] text-slate-500">قوة كلمة المرور: {strength.label}</p>
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="confirmPassword" className="text-xs font-medium text-slate-600">
            تأكيد كلمة المرور الجديدة
          </Label>
          <div className="relative">
            <Lock className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              id="confirmPassword"
              type={showConfirm ? "text" : "password"}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (formError) setFormError("");
              }}
              disabled={loading}
              className="h-12 rounded-xl border-slate-200 bg-white pr-10 pl-10 text-sm focus-visible:ring-2 focus-visible:ring-[#2563EB]/20 focus-visible:border-[#2563EB]"
            />
            <button
              type="button"
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              onClick={() => setShowConfirm((v) => !v)}
              aria-label={showConfirm ? "إخفاء تأكيد كلمة المرور" : "إظهار تأكيد كلمة المرور"}
            >
              {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {formError && (
          <p className="text-xs text-red-600" role="alert">
            {formError}
          </p>
        )}

        <Button
          type="submit"
          className="w-full h-12 rounded-xl bg-[#2563EB] text-white font-semibold hover:bg-[#1D4ED8]"
          disabled={loading}
        >
          {loading ? (
            <>
              <Loader2 className="ml-2 h-4 w-4 animate-spin" />
              جاري الحفظ...
            </>
          ) : (
            "حفظ كلمة المرور الجديدة"
          )}
        </Button>
      </form>
    </div>
  );
}
