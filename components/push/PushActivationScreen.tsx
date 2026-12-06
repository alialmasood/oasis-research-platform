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
  hideLogout?: boolean;
  enableAutoSafariHandoff?: boolean;
};

const BENEFITS = [
  "استلام التوجيهات والإشعارات الرسمية.",
  "متابعة الرسائل والتواصل الأكاديمي.",
  "متابعة فرص التعاون العلمي.",
  "استلام الإشعارات حتى عند إغلاق المنصة.",
];

/** Three install steps — only shown when already inside Safari. */
const SAFARI_INSTALL_STEPS = [
  {
    icon: Share,
    title: "اضغط المشاركة",
    text: "من شريط Safari اضغط زر المشاركة (المربع والسهم للأعلى).",
  },
  {
    icon: Home,
    title: "أضف إلى الشاشة الرئيسية",
    text: "اختر «إضافة إلى الشاشة الرئيسية»، ثم «إضافة»، وفعّل Open as Web App إذا ظهر.",
  },
  {
    icon: BellRing,
    title: "افتح الأيقونة وفعّل الإشعارات",
    text: "افتح «واحة الباحث» من الأيقونة الجديدة، ثم فعّل الإشعارات للمتابعة.",
  },
];

function IosShareGlyph({ className }: { className?: string }) {
  return (
    <span
      className={
        className ??
        "inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-[#2563EB]/10 text-[#2563EB] ring-1 ring-[#2563EB]/20"
      }
      aria-hidden
    >
      <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M12 16V4" strokeLinecap="round" />
        <path d="M8 7.5 12 3.5 16 7.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M5 14v4.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V14" strokeLinecap="round" />
      </svg>
    </span>
  );
}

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
  /** Install guide only inside Safari — never inside external/in-app browsers. */
  const showIosInstall = supportKind === "ios_requires_pwa";
  const showIosUnsupported = supportKind === "ios_unsupported";
  const showUnsupported = supportKind === "unsupported";
  const canActivate =
    supportKind === "supported" && !permissionDenied && !busy;

  const handoffPath = useMemo(() => {
    const search = searchParams?.toString()
      ? `?${searchParams.toString()}`
      : "";
    // Prefer landing on install-friendly entry after Safari opens.
    const path =
      pathname === "/login" || pathname === "/register" ? "/" : pathname;
    return resolveSafariHandoffPath(path, path === "/" ? "" : search, "");
  }, [pathname, searchParams]);

  const httpsUrl = useMemo(() => buildHttpsAppUrl(handoffPath), [handoffPath]);

  useEffect(() => {
    if (!enableAutoSafariHandoff || !showSafariHandoff) return;
    if (hasAttemptedSafariHandoff()) return;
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

  const title = showSafariHandoff
    ? "افتح المنصة في Safari"
    : showIosInstall
      ? "أضف واحة الباحث إلى هاتفك"
      : showIosUnsupported
        ? "الجهاز لا يدعم إشعارات الويب بعد"
        : "تفعيل الإشعارات";

  const description = showSafariHandoff
    ? "تم فتح الرابط من تطبيق آخر. اضغط الزر أدناه لفتح المنصة في Safari بأقل خطوات ممكنة."
    : showIosInstall
      ? "ثبّت المنصة بخطوات بسيطة ولمرة واحدة فقط."
      : showIosUnsupported
        ? "إشعارات الويب على أجهزة Apple تتطلب بيئة مدعومة (عادةً iOS/iPadOS 16.4 أو أحدث)."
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

            {showIosInstall ? (
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5" />
                أنت الآن في المتصفح المناسب
              </p>
            ) : null}

            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              {description}
            </p>
          </div>

          {!showIosInstall && !showIosUnsupported && !showSafariHandoff ? (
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
            <div className="mt-5 space-y-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4">
              <p className="text-center text-sm leading-relaxed text-slate-700">
                لا تُعرض تعليمات التثبيت هنا. أولًا افتح المنصة في Safari، ثم
                ستظهر خطوات الإضافة إلى الشاشة الرئيسية تلقائيًا.
              </p>
              <Button
                type="button"
                className="h-14 w-full rounded-2xl bg-[#2563EB] text-base font-bold hover:bg-[#1d4ed8]"
                disabled={busy}
                onClick={() => openInSafariBestEffort(httpsUrl)}
              >
                <Share className="h-5 w-5 ms-1" />
                فتح المنصة في Safari
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-11 w-full rounded-2xl bg-white text-sm"
                disabled={busy}
                onClick={() => void handleCopy()}
              >
                <Copy className="h-4 w-4 ms-1" />
                {copied ? "تم نسخ الرابط" : "نسخ رابط المنصة"}
              </Button>
              <p className="text-center text-[11px] leading-relaxed text-slate-500">
                إن لم يفتح Safari تلقائيًا، استخدم الزر أعلاه أو اختر «Open in
                Browser» من قائمة التطبيق.
              </p>
            </div>
          ) : null}

          {showIosInstall ? (
            <div className="mt-5 space-y-4">
              <div className="flex justify-center">
                <IosShareGlyph />
              </div>
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/80 px-3 py-3 sm:px-4">
                {SAFARI_INSTALL_STEPS.map((step, index) => {
                  const Icon = step.icon;
                  return (
                    <div
                      key={step.title}
                      className="flex items-start gap-3 rounded-xl bg-white px-3 py-3 shadow-sm ring-1 ring-slate-100"
                    >
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#2563EB] text-sm font-bold text-white">
                        {index + 1}
                      </span>
                      <div className="min-w-0 flex-1 text-right">
                        <p className="flex items-center justify-start gap-1.5 text-sm font-bold text-slate-900">
                          <Icon className="h-4 w-4 text-[#2563EB]" />
                          {step.title}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm">
                          {step.text}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="text-center text-[11px] leading-relaxed text-slate-500">
                يتطلب iOS/iPadOS 16.4 أو أحدث في العادة، وفتح المنصة من أيقونة
                الشاشة الرئيسية.
              </p>
            </div>
          ) : null}

          {showIosUnsupported ? (
            <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-3 py-3 text-sm leading-relaxed text-red-900">
              لم يتم اكتشاف واجهات الإشعارات المطلوبة في وضع التطبيق. حدّث النظام
              إن أمكن، ثم افتح المنصة من أيقونة الشاشة الرئيسية واضغط إعادة
              التحقق.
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
            <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm leading-relaxed text-slate-800">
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
            {showSafariHandoff ? null : permissionDenied ||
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

            {!hideLogout && !showSafariHandoff ? (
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
            {showSafariHandoff
              ? "بعد الفتح في Safari ستظهر خطوات التثبيت مباشرة."
              : showIosInstall
                ? "بعد فتح الأيقونة من الشاشة الرئيسية سجّل الدخول إن طُلب منك، ثم فعّل الإشعارات."
                : "يتطلب الدخول إلى المنصة تفعيل الإشعارات بنجاح."}
          </p>
        </div>
      </div>
    </div>
  );
}
