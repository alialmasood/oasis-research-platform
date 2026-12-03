"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { useInAppBack } from "@/lib/useInAppBack";

type Props = {
  fallbackHref?: string;
  labelAr?: string;
  labelEn?: string;
  locale?: "ar" | "en";
  className?: string;
};

export function InAppBackButton({
  fallbackHref = "/researchers",
  labelAr = "رجوع",
  labelEn = "Back",
  locale = "ar",
  className = "",
}: Props) {
  const goBack = useInAppBack(fallbackHref);
  const label = locale === "en" ? labelEn : labelAr;
  const Icon = locale === "en" ? ArrowLeft : ArrowRight;

  return (
    <button
      type="button"
      onClick={goBack}
      className={
        className ||
        "inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-white backdrop-blur hover:bg-white/20 sm:py-1.5"
      }
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
      {label}
    </button>
  );
}

/** يزرع حاجز زر الرجوع فقط دون زر ظاهر (لصفحات تحتاج الحماية صامتة) */
export function InAppBackGuard({ fallbackHref }: { fallbackHref: string }) {
  useInAppBack(fallbackHref);
  return null;
}
