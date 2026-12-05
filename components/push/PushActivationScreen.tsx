"use client";

import Image from "next/image";
import { BellRing, CheckCircle2, Loader2, LogOut, RefreshCw, Share } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PushSupportKind } from "@/lib/push/client/support";

type Props = {
  busy: boolean;
  error: string | null;
  supportKind: PushSupportKind;
  permissionDenied: boolean;
  onActivate: () => void;
  onRecheck: () => void;
  onLogout: () => void;
};

const BENEFITS = [
  "استلام التوجيهات والإشعارات الرسمية.",
  "متابعة الرسائل والتواصل الأكاديمي.",
  "متابعة فرص التعاون العلمي.",
  "استلام الإشعارات حتى عند إغلاق المنصة.",
];

export function PushActivationScreen({
  busy,
  error,
  supportKind,
  permissionDenied,
  onActivate,
  onRecheck,
  onLogout,
}: Props) {
  const showIosInstall = supportKind === "ios_requires_pwa";
  const showUnsupported = supportKind === "unsupported";
  const canActivate =
    supportKind === "supported" && !permissionDenied && !busy;

  return (
    <div
      className="fixed inset-0 z-[100000] flex items-stretch justify-center overflow-y-auto bg-[#0B1F36]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="push-activation-title"
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-50"
        style={{
          background:
            "radial-gradient(ellipse at top, rgba(37,99,235,0.35), transparent 55%), radial-gradient(ellipse at bottom, rgba(13,148,136,0.22), transparent 50%)",
        }}
      />

      <div className="relative z-10 flex w-full max-w-lg flex-col justify-center px-4 py-8 sm:px-6">
        <div className="rounded-3xl border border-white/10 bg-white p-5 shadow-2xl sm:p-7">
          <div className="flex flex-col items-center text-center">
            <div className="relative mb-4 h-20 w-20 overflow-hidden rounded-2xl bg-white shadow ring-2 ring-[#2563EB]/25">
              <Image
                src="/uob-logo.png"
                alt="شعار جامعة البصرة"
                fill
                sizes="80px"
                className="object-contain p-2"
                priority
              />
            </div>
            <p className="text-xs font-semibold tracking-wide text-[#2563EB]">
              جامعة البصرة · واحة الباحث
            </p>
            <h1
              id="push-activation-title"
              className="mt-2 text-2xl font-black text-slate-900"
            >
              تفعيل الإشعارات
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              حرصاً على تعزيز التواصل الأكاديمي وضمان وصول التوجيهات والمستجدات
              العلمية، يتطلب استخدام منصة واحة الباحث تفعيل الإشعارات على جهازك.
            </p>
          </div>

          <ul className="mt-5 space-y-2">
            {BENEFITS.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2.5 rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-700"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          {showIosInstall ? (
            <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-3 text-sm leading-relaxed text-amber-950">
              <p className="font-semibold">مطلوب التثبيت على الشاشة الرئيسية</p>
              <ol className="mt-2 list-decimal space-y-1 pr-5 text-xs sm:text-sm">
                <li>
                  اضغط زر المشاركة <Share className="inline h-3.5 w-3.5" /> في Safari.
                </li>
                <li>اختر «إضافة إلى الشاشة الرئيسية».</li>
                <li>افتح المنصة من أيقونة «واحة الباحث» ثم أعد المحاولة.</li>
              </ol>
            </div>
          ) : null}

          {showUnsupported ? (
            <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-3 py-3 text-sm leading-relaxed text-red-900">
              هذا المتصفح أو نظام التشغيل لا يدعم إشعارات الويب المطلوبة. استخدم
              جهازًا أو متصفحًا مدعومًا (Chrome / Edge / Firefox، أو تطبيق الشاشة
              الرئيسية على آيفون المدعوم).
            </div>
          ) : null}

          {permissionDenied ? (
            <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-3 text-sm leading-relaxed text-amber-950">
              تم حظر الإشعارات على هذا الجهاز. يرجى السماح بالإشعارات من إعدادات
              المتصفح، ثم الضغط على إعادة التحقق للمتابعة.
            </div>
          ) : null}

          {error && !permissionDenied ? (
            <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-3 py-3 text-sm leading-relaxed text-red-900">
              {error}
            </div>
          ) : null}

          <div className="mt-6 space-y-2">
            {permissionDenied || showIosInstall || showUnsupported ? (
              <Button
                type="button"
                className="h-12 w-full rounded-2xl bg-[#2563EB] text-base font-bold hover:bg-[#1d4ed8]"
                disabled={busy}
                onClick={onRecheck}
              >
                {busy ? (
                  <Loader2 className="h-5 w-5 animate-spin ms-1" />
                ) : (
                  <RefreshCw className="h-5 w-5 ms-1" />
                )}
                إعادة التحقق
              </Button>
            ) : (
              <Button
                type="button"
                className="h-12 w-full rounded-2xl bg-[#2563EB] text-base font-bold hover:bg-[#1d4ed8]"
                disabled={!canActivate}
                onClick={onActivate}
              >
                {busy ? (
                  <Loader2 className="h-5 w-5 animate-spin ms-1" />
                ) : (
                  <BellRing className="h-5 w-5 ms-1" />
                )}
                تفعيل الإشعارات والمتابعة
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              className="h-11 w-full rounded-2xl"
              disabled={busy}
              onClick={onLogout}
            >
              <LogOut className="h-4 w-4 ms-1" />
              تسجيل الخروج
            </Button>
          </div>

          <p className="mt-5 text-center text-[11px] leading-relaxed text-slate-500">
            يتطلب الدخول إلى المنصة تفعيل الإشعارات بنجاح.
          </p>
        </div>
      </div>
    </div>
  );
}
