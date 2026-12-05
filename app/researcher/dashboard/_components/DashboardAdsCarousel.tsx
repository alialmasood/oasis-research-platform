"use client";

import { useCallback, useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { useSilentRefresh } from "@/lib/useSilentRefresh";

export type DashboardAdSlide = {
  id: string;
  title: string;
  subtitle: string;
  linkUrl?: string | null;
  imageUrl?: string | null;
  tone?: string;
};

/** شرائح احتياطية عند عدم وجود إعلانات في قاعدة البيانات */
export const DASHBOARD_AD_FALLBACK: DashboardAdSlide[] = [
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
];

const INTERVAL_MS = 4500;

export function DashboardAdsCarousel({
  initialSlides,
  className,
}: {
  initialSlides?: DashboardAdSlide[];
  className?: string;
}) {
  const [slides, setSlides] = useState<DashboardAdSlide[]>(
    initialSlides?.length ? initialSlides : DASHBOARD_AD_FALLBACK
  );
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const total = slides.length;

  useEffect(() => {
    if (initialSlides?.length) setSlides(initialSlides);
  }, [initialSlides]);

  const loadAds = useCallback(async () => {
    const res = await fetch("/api/announcements/ads", {
      credentials: "include",
      cache: "no-store",
    });
    if (!res.ok) return;
    const json = (await res.json()) as {
      items?: Array<{
        id: string;
        title: string;
        summary: string;
        linkUrl?: string | null;
        imageUrl?: string;
      }>;
    };
    if (Array.isArray(json.items) && json.items.length > 0) {
      const next = json.items.map((i) => ({
        id: i.id,
        title: i.title,
        subtitle: i.summary,
        linkUrl: i.linkUrl,
        imageUrl: i.imageUrl,
      }));
      setSlides((prev) => {
        const same =
          prev.length === next.length &&
          prev.every((s, i) => s.id === next[i]?.id && s.title === next[i]?.title);
        if (same) return prev;
        setIndex(0);
        return next;
      });
    } else if (Array.isArray(json.items) && json.items.length === 0) {
      setSlides(DASHBOARD_AD_FALLBACK);
      setIndex(0);
    }
  }, []);

  useEffect(() => {
    void loadAds().catch(() => undefined);
  }, [loadAds]);

  useSilentRefresh(loadAds, { intervalMs: 30_000 });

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
          {slides.map((slide, i) => {
            const inner = (
              <article
                dir="rtl"
                className={cn(
                  "relative w-full shrink-0 min-h-[7.5rem] px-4 py-4 flex flex-col justify-center overflow-hidden",
                  "text-white",
                  !slide.imageUrl &&
                    `bg-gradient-to-l ${
                      slide.tone ??
                      "from-[#0b3a6e] via-[#1556a0] to-[#1d6fd1]"
                    }`
                )}
                aria-hidden={i !== index}
              >
                {slide.imageUrl ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={slide.imageUrl}
                      alt=""
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/45 to-black/20" />
                  </>
                ) : null}
                <div className="relative z-10">
                  <p className="text-[10px] font-medium tracking-wider text-white/70 mb-1">
                    إعلان
                  </p>
                  <h3 className="text-base font-bold leading-snug">
                    {slide.title}
                  </h3>
                  <p className="mt-1 text-xs text-white/85 leading-relaxed max-w-[34rem]">
                    {slide.subtitle}
                  </p>
                </div>
              </article>
            );

            return slide.linkUrl ? (
              <a
                key={slide.id}
                href={slide.linkUrl}
                target="_blank"
                rel="noreferrer"
                className="w-full shrink-0"
              >
                {inner}
              </a>
            ) : (
              <div key={slide.id} className="w-full shrink-0">
                {inner}
              </div>
            );
          })}
        </div>

        <div className="absolute bottom-2 inset-x-0 flex items-center justify-center gap-1.5 z-10">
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
