"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { usePathname, useSearchParams } from "next/navigation";
import {
  BellRing,
  CheckCircle2,
  Copy,
  Home,
  Loader2,
  LogOut,
  RefreshCw,
  Share,
  Smartphone,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PushSupportKind } from "@/lib/push/client/support";
import {
  buildHttpsAppUrl,
  hasAttemptedSafariHandoff,
  openInSafariBestEffort,
  resolveSafariHandoffPath,
} from "@/lib/push/client/safariHandoff";

type Props = {
  busy: boolean;
  error: string | null;
  supportKind: PushSupportKind;
  permissionDenied: boolean;
  onActivate: () => void;
  onRecheck: () => void;
  onLogout: () => void;
  /** When true, hide logout (public /ios guide). */
  hideLogout?: boolean;
  /** Optional one-shot auto Safari handoff for in-app browsers. */
  enableAutoSafariHandoff?: boolean;
};

const BENEFITS = [
  "استلام التوجيهات والإشعارات الرسمية.",
  "متابعة الرسائل والتواصل الأكاديمي.",
  "متابعة فرص التعاون العلمي.",
  "استلام الإشعارات حتى عند إغلاق المنصة.",
];

const INSTALL_STEPS = [
  {
    icon: Smartphone,
    text: "افتح المنصة باستخدام Safari.",
  },
  {
    icon: Share,
    text: "اضغط على زر المشاركة في أسفل الشاشة.",
  },
  {
    icon: Home,
    text: "اختر «إضافة إلى الشاشة الرئيسية» (Add to Home Screen).",
  },
  {
    icon: CheckCircle2,
    text: "فعّل خيار Open as Web App إذا ظهر.",
  },
  {
    icon: Smartphone,
    text: "افتح المنصة من الأيقونة الجديدة على الشاشة الرئيسية.",
  },
  {
    icon: BellRing,
    text: "فعّل الإشعارات عند فتح المنصة من الأيقونة.",
  },
];

export function PushActivationScreen({
  busy,
  error,
  supportKind,
  permissionDenied,
  onActivate,
  onRecheck,
  onLogout,
  hideLogout = false,
  enableAutoSafariHandoff = true,
}: Props) {
  const pathname = usePathname() || "/";
  const searchParams = useSearchParams();
  const [copied, setCopied] = useState(false);

  const showSafariHandoff = supportKind === "ios_open_in_safari";
  const showIosInstall =
    supportKind === "ios_requires_pwa" || supportKind === "ios_open_in_safari";
  const showIosUnsupported = supportKind === "ios_unsupported";
  const showUnsupported = supportKind === "unsupported";
  const canActivate =
    supportKind === "supported" && !permissionDenied && !busy;

  const handoffPath = useMemo(() => {
    const search = searchParams?.toString()
      ? `?${searchParams.toString()}`
      : "";
    return resolveSafariHandoffPath(pathname, search, "");
  }, [pathname, searchParams]);

  const httpsUrl = useMemo(() => buildHttpsAppUrl(handoffPath), [handoffPath]);

  useEffect(() => {
    if (!enableAutoSafariHandoff || !showSafariHandoff) return;
    if (hasAttemptedSafariHandoff()) return;
    // One automatic best-effort attempt only; UI remains if scheme fails.
    openInSafariBestEffort(httpsUrl);
  }, [enableAutoSafariHandoff, showSafariHandoff, httpsUrl]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(httpsUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const title = showIosInstall
    ? "تثبيت المنصة على جهازك"
    : showIosUnsupported
      ? "الجهاز لا يدعم إشعارات الويب بعد"
      : "تفعيل الإشعارات";

  const description = showSafariHandoff
    ? "يُفضّل فتح المنصة في Safari ثم إضافتها إلى الشاشة الرئيسية لضمان وصول الإشعارات الجامعية."
    : showIosInstall
      ? "لضمان وصول الإشعارات والتوجيهات الجامعية على جهاز iPhone، يرجى إضافة المنصة إلى الشاشة الرئيسية."
      : showIosUnsupported
        ? "إشعارات الويب على أجهزة Apple تتطلب بيئة PWA مدعومة (عادةً iOS/iPadOS 16.4 أو أحدث)، وتوافر الإصدار وحده لا يضمن الدعم."
        : "حرصاً على تعزيز التواصل الأكاديمي وضمان وصول التوجيهات والمستجدات العلمية، يتطلب استخدام منصة واحة الباحث تفعيل الإشعارات على جهازك.";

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
              {title}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              {description}
            </p>
          </div>

          {!showIosInstall && !showIosUnsupported ? (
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
          ) : null}

          {showSafariHandoff ? (
            <div className="mt-5 space-y-2 rounded-xl border border-sky-200 bg-sky-50 px-3 py-3 text-sm leading-relaxed text-sky-950">
              <p className="font-semibold">افتح المنصة في Safari أولًا</p>
              <p className="text-xs sm:text-sm">
                إذا فتحت الرابط من واتساب أو تيليجرام أو تطبيق آخر، استخدم أحد
                الخيارين أدناه، أو من قائمة التطبيق اختر «Open in Browser /
                فتح في المتصفح».
              </p>
              <div className="flex flex-col gap-2 pt-1">
                <Button
                  type="button"
                  className="h-11 w-full rounded-2xl bg-[#0ea5e9] text-sm font-bold hover:bg-[#0284c7]"
                  disabled={busy}
                  onClick={() => openInSafariBestEffort(httpsUrl)}
                >
                  <Share className="h-4 w-4 ms-1" />
                  فتح المنصة في Safari
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 w-full rounded-2xl border-sky-300 bg-white text-sm"
                  disabled={busy}
                  onClick={() => void handleCopy()}
                >
                  <Copy className="h-4 w-4 ms-1" />
                  {copied ? "تم نسخ الرابط" : "نسخ رابط المنصة"}
                </Button>
              </div>
            </div>
          ) : null}

          {showIosInstall ? (
            <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-3 text-sm leading-relaxed text-amber-950">
              <p className="font-semibold">خطوات التثبيت على الشاشة الرئيسية</p>
              <ol className="mt-3 space-y-2.5">
                {INSTALL_STEPS.map((step, index) => {
                  const Icon = step.icon;
                  return (
                    <li key={step.text} className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-200/80 text-xs font-bold text-amber-950">
                        {index + 1}
                      </span>
                      <span className="flex-1 text-xs sm:text-sm">
                        <Icon className="ml-1 inline h-3.5 w-3.5 align-text-bottom" />
                        {step.text}
                      </span>
                    </li>
                  );
                })}
              </ol>
              <p className="mt-3 text-[11px] leading-relaxed text-amber-800/90">
                تنويه: تتطلب الخاصية عادةً iOS/iPadOS 16.4 أو أحدث، ولا يكفي توفر
                الإصدار وحده دون فتح المنصة من أيقونة الشاشة الرئيسية.
              </p>
            </div>
          ) : null}

          {showIosUnsupported ? (
            <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-3 py-3 text-sm leading-relaxed text-red-900">
              لم يتم اكتشاف واجهات الإشعارات المطلوبة في وضع التطبيق. حدّث النظام
              إن أمكن، أو افتح المنصة من أيقونة الشاشة الرئيسية على جهاز مدعوم، ثم
              اضغط إعادة التحقق.
            </div>
          ) : null}

          {showUnsupported ? (
            <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-3 py-3 text-sm leading-relaxed text-red-900">
              هذا المتصفح أو نظام التشغيل لا يدعم إشعارات الويب المطلوبة. استخدم
              Chrome أو Edge أو Firefox على الحاسوب/أندرويد، أو تطبيق الشاشة
              الرئيسية على آيفون المدعوم.
            </div>
          ) : null}

          {permissionDenied ? (
            <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-3 text-sm leading-relaxed text-amber-950">
              <p className="font-semibold">تم حظر الإشعارات على هذا الجهاز</p>
              <p className="mt-1 text-xs sm:text-sm">
                على أجهزة Apple: الإعدادات ← الإشعارات ← واحة الباحث ← السماح
                بالإشعارات، ثم ارجع للمنصة واضغط إعادة التحقق.
              </p>
            </div>
          ) : null}

          {error && !permissionDenied ? (
            <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-3 py-3 text-sm leading-relaxed text-red-900">
              {error}
            </div>
          ) : null}

          <div className="mt-6 space-y-2">
            {permissionDenied ||
            showIosInstall ||
            showIosUnsupported ||
            showUnsupported ? (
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
                إعادة التحقق من الجهاز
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

            {!hideLogout ? (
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
            ) : null}
          </div>

          <p className="mt-5 text-center text-[11px] leading-relaxed text-slate-500">
            {showIosInstall
              ? "بعد التثبيت من الشاشة الرئيسية يمكنك تفعيل الإشعارات والمتابعة."
              : "يتطلب الدخول إلى المنصة تفعيل الإشعارات بنجاح."}
          </p>
        </div>
      </div>
    </div>
  );
}
