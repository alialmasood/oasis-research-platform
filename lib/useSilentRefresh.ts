"use client";

import { useEffect, useRef } from "react";

type SilentRefreshOptions = {
  /** فترة التحديث بالمللي ثانية — الافتراضي 45 ثانية */
  intervalMs?: number;
  /** تحديث عند عودة التبويب للواجهة */
  refreshOnVisible?: boolean;
  enabled?: boolean;
};

/**
 * يستدعي callback بشكل صامت دورياً (ومع visibility) دون مؤشرات تحميل.
 * يتخطى الاستدعاء إذا كان التبويب مخفياً أو كان استدعاء سابق لا يزال قيد التنفيذ.
 */
export function useSilentRefresh(
  refresh: () => void | Promise<void>,
  options: SilentRefreshOptions = {}
) {
  const {
    intervalMs = 45_000,
    refreshOnVisible = true,
    enabled = true,
  } = options;

  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  const inFlightRef = useRef(false);

  useEffect(() => {
    if (!enabled || intervalMs <= 0) return;

    const run = async () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      try {
        await refreshRef.current();
      } catch {
        // تحديث صامت — لا نعرض أخطاء للواجهة
      } finally {
        inFlightRef.current = false;
      }
    };

    const id = window.setInterval(() => {
      void run();
    }, intervalMs);

    const onVisible = () => {
      if (!refreshOnVisible) return;
      if (document.visibilityState === "visible") void run();
    };
    const onFocus = () => {
      if (!refreshOnVisible) return;
      void run();
    };
    if (refreshOnVisible) {
      document.addEventListener("visibilitychange", onVisible);
      window.addEventListener("focus", onFocus);
    }

    return () => {
      window.clearInterval(id);
      if (refreshOnVisible) {
        document.removeEventListener("visibilitychange", onVisible);
        window.removeEventListener("focus", onFocus);
      }
    };
  }, [enabled, intervalMs, refreshOnVisible]);
}
