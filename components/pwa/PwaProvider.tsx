"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { Download, Loader2, Smartphone, ShieldCheck } from "lucide-react";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

function isAndroidDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  return /Android/i.test(ua) && !/Windows Phone/i.test(ua);
}

function isIosDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iPhone|iPad|iPod/i.test(navigator.userAgent || "");
}

function isStandaloneDisplay(): boolean {
  if (typeof window === "undefined") return false;
  const mq = window.matchMedia?.(
    "(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)"
  );
  if (mq?.matches) return true;
  // Android TWA / بعض الحالات
  if (document.referrer.startsWith("android-app://")) return true;
  return false;
}

function isProductionHost(): boolean {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname;
  if (!host) return false;
  if (host === "localhost" || host === "127.0.0.1" || host.endsWith(".local")) {
    return false;
  }
  return true;
}

/**
 * تسجيل Service Worker + بوابة تثبيت إجبارية لأندرويد فقط (الإنتاج).
 * الآيفون مؤجّل حسب طلب المنتج.
 */
export function PwaProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installing, setInstalling] = useState(false);
  const [promptError, setPromptError] = useState<string | null>(null);

  const android = useMemo(() => (ready ? isAndroidDevice() : false), [ready]);
  const forceGate =
    ready &&
    android &&
    !isIosDevice() &&
    isProductionHost() &&
    !installed;

  useEffect(() => {
    setReady(true);
    setInstalled(isStandaloneDisplay());

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
        /* تجاهل فشل التسجيل في التطوير / HTTP */
      });
    }

    const onChange = () => setInstalled(isStandaloneDisplay());
    const mq = window.matchMedia?.(
      "(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)"
    );
    mq?.addEventListener?.("change", onChange);

    const onBip = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
      setInstalling(false);
    };

    window.addEventListener("beforeinstallprompt", onBip);
    window.addEventListener("appinstalled", onInstalled);

    return () => {
      mq?.removeEventListener?.("change", onChange);
      window.removeEventListener("beforeinstallprompt", onBip);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const handleInstall = useCallback(async () => {
    setPromptError(null);
    if (!deferredPrompt) {
      setPromptError(
        "افتح القائمة ⋮ في Chrome ثم اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»."
      );
      return;
    }
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setInstalled(true);
        setDeferredPrompt(null);
      } else {
        setPromptError("يجب تثبيت التطبيق للمتابعة على أندرويد.");
      }
    } catch {
      setPromptError("تعذّر فتح نافذة التثبيت. حاول من قائمة Chrome ⋮.");
    } finally {
      setInstalling(false);
    }
  }, [deferredPrompt]);

  return (
    <>
      {children}
      {forceGate ? (
        <div
          className="fixed inset-0 z-[99999] flex items-stretch justify-center overflow-y-auto bg-[#0a1c30]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="android-pwa-title"
        >
          <div
            className="pointer-events-none absolute inset-0 opacity-40"
            style={{
              background:
                "radial-gradient(ellipse at top, rgba(13,148,136,0.35), transparent 55%), radial-gradient(ellipse at bottom, rgba(37,99,235,0.2), transparent 50%)",
            }}
          />
          <div className="relative z-10 flex w-full max-w-md flex-col justify-center px-5 py-10">
            <div className="rounded-3xl border border-white/10 bg-white/95 p-6 shadow-2xl backdrop-blur-sm">
              <div className="flex flex-col items-center text-center">
                <div className="relative mb-4 h-20 w-20 overflow-hidden rounded-2xl bg-[#0f2744] shadow-lg ring-2 ring-teal-500/40">
                  <Image
                    src="/icons/icon-192.png"
                    alt="واحة الباحث"
                    fill
                    sizes="80px"
                    className="object-cover"
                    priority
                  />
                </div>
                <p className="text-xs font-semibold tracking-wide text-teal-700">
                  جامعة البصرة
                </p>
                <h1
                  id="android-pwa-title"
                  className="mt-1 text-2xl font-black text-[#0f2744]"
                >
                  واحة الباحث
                </h1>
                <p className="mt-3 text-sm leading-relaxed text-slate-600">
                  لاستخدام المنصة على أندرويد يجب تثبيتها كتطبيق على جهازك.
                  بعد التثبيت تُفتح بشاشة كاملة دون شريط عنوان المتصفح.
                </p>
              </div>

              <ul className="mt-5 space-y-2.5 text-sm text-slate-700">
                <li className="flex items-start gap-2.5 rounded-xl bg-slate-50 px-3 py-2.5">
                  <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
                  <span>أيقونة على الشاشة الرئيسية كأي تطبيق أصلي</span>
                </li>
                <li className="flex items-start gap-2.5 rounded-xl bg-slate-50 px-3 py-2.5">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
                  <span>تجربة آمنة وسريعة عبر اتصال الجامعة</span>
                </li>
              </ul>

              <button
                type="button"
                onClick={handleInstall}
                disabled={installing}
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0f2744] px-4 py-3.5 text-base font-bold text-white shadow-lg transition active:scale-[0.98] disabled:opacity-70"
              >
                {installing ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <Download className="h-5 w-5" />
                )}
                {installing ? "جاري التثبيت..." : "تثبيت التطبيق الآن"}
              </button>

              {promptError ? (
                <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900">
                  {promptError}
                </p>
              ) : !deferredPrompt ? (
                <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
                  إن لم تظهر نافذة التثبيت تلقائياً: من Chrome اضغط ⋮ ثم
                  «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»، ثم افتح
                  التطبيق من الأيقونة.
                </p>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
