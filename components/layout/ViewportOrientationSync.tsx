"use client";

import { useEffect } from "react";

function readViewportSize() {
  const visual = window.visualViewport;
  return {
    width: Math.round(visual?.width ?? window.innerWidth),
    height: Math.round(visual?.height ?? window.innerHeight),
  };
}

function applyViewportMetrics() {
  const { width, height } = readViewportSize();
  const root = document.documentElement;
  root.style.setProperty("--app-vw", `${width}px`);
  root.style.setProperty("--app-vh", `${height}px`);
  root.dataset.orientation = width >= height ? "landscape" : "portrait";
}

/** يعيد قياس العرض والارتفاع بعد تدوير الآيباد حتى تستجيب التخطيطات للوضع الأفقي. */
export function ViewportOrientationSync() {
  useEffect(() => {
    const sync = () => {
      applyViewportMetrics();
      window.dispatchEvent(new Event("resize"));
    };

    const syncAfterRotation = () => {
      applyViewportMetrics();
      window.setTimeout(sync, 50);
      window.setTimeout(sync, 250);
      window.setTimeout(sync, 500);
    };

    applyViewportMetrics();

    try {
      void Promise.resolve(window.screen.orientation?.unlock?.()).catch(() => undefined);
    } catch {
      /* بعض المتصفحات تمنع فك قفل الاتجاه */
    }

    window.addEventListener("resize", applyViewportMetrics);
    window.addEventListener("orientationchange", syncAfterRotation);
    window.visualViewport?.addEventListener("resize", applyViewportMetrics);
    window.screen.orientation?.addEventListener?.("change", syncAfterRotation);

    return () => {
      window.removeEventListener("resize", applyViewportMetrics);
      window.removeEventListener("orientationchange", syncAfterRotation);
      window.visualViewport?.removeEventListener("resize", applyViewportMetrics);
      window.screen.orientation?.removeEventListener?.("change", syncAfterRotation);
    };
  }, []);

  return null;
}
