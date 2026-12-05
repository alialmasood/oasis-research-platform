"use client";

import { useEffect, useRef } from "react";

/**
 * يبقي الجلسة حيّة عند الاستخدام الفعلي (فتح/عودة للواجهة).
 * لا يسجّل خروجاً عند فشل الشبكة أو أخطاء مؤقتة — إغلاق المنصة ≠ تسجيل خروج.
 */
export function SessionKeepAlive() {
  const lastPing = useRef(0);

  useEffect(() => {
    const ping = () => {
      const now = Date.now();
      // لا تكرر الطلب أكثر من مرة كل 60 ثانية
      if (now - lastPing.current < 60_000) return;
      lastPing.current = now;
      void fetch("/api/auth/me", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      })
        // أخطاء الشبكة/5xx تُتجاهل؛ لا حذف للكوكي من العميل
        .catch(() => undefined);
    };

    ping();

    const onVisible = () => {
      if (document.visibilityState === "visible") ping();
    };
    const onFocus = () => ping();

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    window.addEventListener("pageshow", onFocus);

    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pageshow", onFocus);
    };
  }, []);

  return null;
}
