"use client";

import { useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";

function sameOriginReferrer(): boolean {
  if (typeof document === "undefined" || !document.referrer) return false;
  try {
    return new URL(document.referrer).origin === window.location.origin;
  } catch {
    return false;
  }
}

function isStandaloneApp(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.(
      "(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)"
    ).matches === true || document.referrer.startsWith("android-app://")
  );
}

/**
 * رجوع داخل المنصة:
 * - إن وُجد تاريخ داخلي: history.back()
 * - وإلا: الانتقال إلى fallback (بدل إغلاق تطبيق PWA)
 * وفي التطبيق المثبّت يُزرع حاجز popstate لمنع الخروج بزر الرجوع في أندرويد.
 */
export function useInAppBack(fallbackHref: string) {
  const router = useRouter();

  const goBack = useCallback(() => {
    if (typeof window === "undefined") {
      router.push(fallbackHref);
      return;
    }
    if (window.history.length > 1 && sameOriginReferrer()) {
      router.back();
      return;
    }
    router.push(fallbackHref);
  }, [fallbackHref, router]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // في المتصفح العادي يبقى زر الرجوع على سلوكه (مثل العودة إلى Google).
    // الحاجز للتطبيق المثبّت فقط، حيث يغلق الرجوعُ التطبيقَ.
    if (!isStandaloneApp()) return;

    window.history.replaceState(
      { ...window.history.state, oasisBackBase: true },
      "",
      window.location.href
    );
    window.history.pushState(
      { oasisInAppBack: true as const },
      "",
      window.location.href
    );

    // popstate يُطلق أيضاً عند الضغط على رابط #قسم داخل الصفحة،
    // لذلك لا نغادر إلا عند الرجوع فعلاً إلى ما قبل الحاجز.
    const onPopState = (event: PopStateEvent) => {
      const state = event.state as { oasisBackBase?: boolean } | null;
      if (state?.oasisBackBase) router.replace(fallbackHref);
    };

    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
    };
  }, [fallbackHref, router]);

  return goBack;
}
