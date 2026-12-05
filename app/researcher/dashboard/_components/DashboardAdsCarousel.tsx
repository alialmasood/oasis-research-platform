"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

/** شرائح تجريبية — منطق الإدارة/الإضافة يُربط لاحقاً */
export const DASHBOARD_AD_SLIDES = [
  {
    id: "ad-1",
    title: "واحة الباحث",
    subtitle: "منصتك الأكاديمية الموحّدة في جامعة البصرة",
    tone: "from-[#0b3a6e] via-[#1556a0] to-[#1d6fd1]",
  },
  {
    id: "ad-2",
    title: "حدّث روابطك البحثية",
    subtitle: "اربط ORCID وScopus وGoogle Scholar لعرض أدق",
    tone: "from-[#0f766e] via-[#0d9488] to-[#14b8a6]",
  },
  {
    id: "ad-3",
    title: "تابع نشاطك الأكاديمي",
    subtitle: "سجّل المؤتمرات والدورات والنقاط في مكان واحد",
    tone: "from-[#9a3412] via-[#c2410c] to-[#ea580c]",
  },
] as const;

const INTERVAL_MS = 4500;

export function DashboardAdsCarousel({
  slides = DASHBOARD_AD_SLIDES,
  className,
}: {
  slides?: readonly (typeof DASHBOARD_AD_SLIDES)[number][];
  className?: string;
}) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const total = slides.length;

  useEffect(() => {
    if (total <= 1 || paused) return;
    const id = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % total);
    }, INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [total, paused]);

  if (total === 0) return null;

  return (
    <section
      className={cn("md:hidden w-full", className)}
      aria-roledescription="carousel"
      aria-label="إعلانات المنصة"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
      onTouchEnd={() => setPaused(false)}
    >
      <div className="relative w-full overflow-hidden border-y border-slate-200/80 bg-slate-900">
        <div
          dir="ltr"
          className="flex transition-transform duration-500 ease-out"
          style={{ transform: `translateX(-${index * 100}%)` }}
        >
          {slides.map((slide, i) => (
            <article
              key={slide.id}
              dir="rtl"
              className={cn(
                "w-full shrink-0 min-h-[7.5rem] px-4 py-4 flex flex-col justify-center",
                "bg-gradient-to-l text-white",
                slide.tone
              )}
              aria-hidden={i !== index}
            >
              <p className="text-[10px] font-medium tracking-wider text-white/70 mb-1">
                إعلان
              </p>
              <h3 className="text-base font-bold leading-snug">{slide.title}</h3>
              <p className="mt-1 text-xs text-white/85 leading-relaxed max-w-[34rem]">
                {slide.subtitle}
              </p>
            </article>
          ))}
        </div>

        <div className="absolute bottom-2 inset-x-0 flex items-center justify-center gap-1.5">
          {slides.map((slide, i) => (
            <button
              key={slide.id}
              type="button"
              aria-label={`الشريحة ${i + 1}`}
              aria-current={i === index}
              onClick={() => setIndex(i)}
              className={cn(
                "h-1.5 rounded-full transition-all",
                i === index
                  ? "w-4 bg-white"
                  : "w-1.5 bg-white/45 hover:bg-white/70"
              )}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
