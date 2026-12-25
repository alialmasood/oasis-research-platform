"use client";

import { useEffect } from "react";

/** يضبط لغة واتجاه الصفحة كلها، فالجذر ثابت على العربية. */
export function HtmlLocale({ locale }: { locale: "ar" | "en" }) {
  useEffect(() => {
    const el = document.documentElement;
    el.lang = locale;
    el.dir = locale === "en" ? "ltr" : "rtl";
    return () => {
      el.lang = "ar";
      el.dir = "rtl";
    };
  }, [locale]);
  return null;
}
