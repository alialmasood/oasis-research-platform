"use client";

import { useCallback, useEffect, useState } from "react";
import { Megaphone } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSilentRefresh } from "@/lib/useSilentRefresh";

export type NewsTickerItemView = {
  id?: string;
  title: string;
  linkUrl?: string | null;
};

/** احتياطي عند فراغ قاعدة البيانات */
export const DASHBOARD_NEWS_FALLBACK: NewsTickerItemView[] = [
  { title: "إطلاق منصة واحة الباحث في جامعة البصرة" },
];

type NewsTickerProps = {
  initialItems?: NewsTickerItemView[];
  className?: string;
};

export function NewsTicker({
  initialItems = DASHBOARD_NEWS_FALLBACK,
  className,
}: NewsTickerProps) {
  const [items, setItems] = useState<NewsTickerItemView[]>(initialItems);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    setItems(initialItems);
  }, [initialItems]);

  const loadNews = useCallback(async () => {
    const res = await fetch("/api/announcements/news", {
      credentials: "include",
      cache: "no-store",
    });
    if (!res.ok) return;
    const json = (await res.json()) as {
      items?: Array<{ title: string; linkUrl?: string | null; id?: string }>;
    };
    if (Array.isArray(json.items) && json.items.length > 0) {
      setItems(
        json.items.map((i) => ({
          id: i.id,
          title: i.title,
          linkUrl: i.linkUrl ?? null,
        }))
      );
    } else if (Array.isArray(json.items) && json.items.length === 0) {
      setItems(DASHBOARD_NEWS_FALLBACK);
    }
  }, []);

  useEffect(() => {
    void loadNews().catch(() => undefined);
  }, [loadNews]);

  useSilentRefresh(loadNews, { intervalMs: 30_000 });

  const titles = items.map((i) => i.title.trim()).filter(Boolean);
  const news = titles.length ? titles : DASHBOARD_NEWS_FALLBACK.map((i) => i.title);
  const track = news.join("   ❖   ");
  const durationSec = Math.max(22, Math.min(48, track.length * 0.55));

  const pause = useCallback(() => setPaused(true), []);
  const resume = useCallback(() => setPaused(false), []);

  const primaryLink = items.find((i) => i.linkUrl?.trim())?.linkUrl ?? null;

  const content = (
    <>
      <div className="pointer-events-none absolute inset-y-0 start-0 z-10 flex items-center gap-1.5 bg-gradient-to-l from-transparent to-[#0b3a6e] pe-8 ps-3">
        <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-white/15 text-white">
          <Megaphone className="h-3.5 w-3.5" />
        </span>
        <span className="hidden sm:inline text-[11px] font-semibold text-white/90 whitespace-nowrap">
          أخبار
        </span>
      </div>

      <div className="h-9 flex items-center overflow-hidden ps-12 sm:ps-20 pe-3">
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
    </>
  );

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
      {primaryLink ? (
        <a
          href={primaryLink}
          target="_blank"
          rel="noreferrer"
          className="block relative"
        >
          {content}
        </a>
      ) : (
        content
      )}
    </div>
  );
}
