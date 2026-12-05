"use client";

import { useCallback, useState } from "react";
import { Megaphone } from "lucide-react";
import { cn } from "@/lib/utils";

/** بيانات تجريبية — منطق الإضافة/الإدارة يُربط لاحقاً */
export const DASHBOARD_NEWS_ITEMS = [
  "إطلاق منصة واحة الباحث في جامعة البصرة",
] as const;

type NewsTickerProps = {
  items?: readonly string[];
  className?: string;
};

export function NewsTicker({
  items = DASHBOARD_NEWS_ITEMS,
  className,
}: NewsTickerProps) {
  const [paused, setPaused] = useState(false);
  const news = items.filter((t) => t.trim().length > 0);
  if (news.length === 0) return null;

  const track = news.join("   ❖   ");
  // نسختان لحلقات سلسة؛ السرعة متناسبة مع طول النص للقراءة المريحة
  const durationSec = Math.max(22, Math.min(48, track.length * 0.55));

  const pause = useCallback(() => setPaused(true), []);
  const resume = useCallback(() => setPaused(false), []);

  return (
    <div
      dir="rtl"
      role="region"
      aria-label="الشريط الإخباري"
      aria-live="off"
      onMouseEnter={pause}
      onMouseLeave={resume}
      onTouchStart={pause}
      onTouchEnd={resume}
      onTouchCancel={resume}
      className={cn(
        "relative w-full overflow-hidden border-b border-white/15",
        "bg-gradient-to-l from-[#0b3a6e] via-[#1556a0] to-[#1d6fd1]",
        "select-none touch-manipulation",
        className
      )}
    >
      <div className="pointer-events-none absolute inset-y-0 start-0 z-10 flex items-center gap-1.5 bg-gradient-to-l from-transparent to-[#0b3a6e] pe-8 ps-3">
        <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-white/15 text-white">
          <Megaphone className="h-3.5 w-3.5" />
        </span>
        <span className="hidden sm:inline text-[11px] font-semibold text-white/90 whitespace-nowrap">
          أخبار
        </span>
      </div>

      <div className="h-9 flex items-center overflow-hidden ps-12 sm:ps-20 pe-3">
        {/* المسار LTR لضمان حلقة -50%/+50% دقيقة؛ محتوى كل مقطع RTL */}
        <div
          dir="ltr"
          className={cn(
            "flex w-max flex-row whitespace-nowrap will-change-transform",
            "animate-news-ticker-rtl",
            paused && "[animation-play-state:paused]"
          )}
          style={{ animationDuration: `${durationSec}s` }}
        >
          <span
            dir="rtl"
            className="px-8 text-[13px] font-medium tracking-wide text-white/95"
          >
            {track}
          </span>
          <span
            dir="rtl"
            className="px-8 text-[13px] font-medium tracking-wide text-white/95"
            aria-hidden
          >
            {track}
          </span>
        </div>
      </div>

      <div
        className="pointer-events-none absolute inset-y-0 end-0 z-10 w-10 bg-gradient-to-r from-transparent to-[#1d6fd1]"
        aria-hidden
      />
    </div>
  );
}
