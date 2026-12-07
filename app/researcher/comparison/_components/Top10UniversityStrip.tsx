"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ComparisonFaculty } from "@/lib/comparisonRepo";
import { cn } from "@/lib/utils";

type Top10UniversityStripProps = {
  entries: ComparisonFaculty[];
  currentUserId: string;
  viewAllHref: { pathname: string; query?: Record<string, string> };
};

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "—";
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`;
}

function FacultyAvatar({
  name,
  src,
  active,
}: {
  name: string;
  src?: string | null;
  active?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(src) && !failed;

  if (showImage && src) {
    return (
      <div
        className={cn(
          "relative z-10 rounded-full overflow-hidden border bg-slate-100 shrink-0 mx-auto transition-all duration-500 ease-out",
          active
            ? "h-24 w-24 border-[#1e3a5f]/30 shadow-md ring-2 ring-[#1e3a5f]/20"
            : "h-20 w-20 border-slate-200"
        )}
      >
        <Image
          src={src}
          alt={name}
          fill
          className="object-cover"
          sizes="96px"
          unoptimized={src.startsWith("/avatars/") || src.startsWith("/api/avatar/")}
          onError={() => setFailed(true)}
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "relative z-10 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center font-semibold border shrink-0 mx-auto transition-all duration-500 ease-out",
        active
          ? "h-24 w-24 text-lg border-[#1e3a5f]/30 shadow-md ring-2 ring-[#1e3a5f]/20"
          : "h-20 w-20 text-base border-slate-200"
      )}
    >
      {getInitials(name)}
    </div>
  );
}

function RankBadge({ rank, active }: { rank: number; active: boolean }) {
  const isPodium = rank <= 3;

  return (
    <div
      className={cn(
        "absolute top-3 end-3 z-20 flex flex-col items-end gap-0.5 transition-all duration-500 ease-out",
        active ? "scale-110" : "scale-100"
      )}
    >
      <span
        className={cn(
          "inline-flex h-9 min-w-9 items-center justify-center rounded-lg px-2 text-sm font-bold tabular-nums shadow-sm transition-colors duration-500",
          isPodium
            ? active
              ? "bg-gradient-to-b from-amber-300 to-amber-500 text-amber-950"
              : "bg-amber-100 text-amber-800"
            : active
              ? "bg-[#1e3a5f] text-white"
              : "bg-slate-100 text-slate-600 ring-1 ring-slate-200"
        )}
      >
        {rank}
      </span>
      <span
        className={cn(
          "text-[9px] font-semibold tracking-[0.08em] text-slate-400 transition-opacity duration-500",
          active ? "opacity-100" : "opacity-70"
        )}
      >
        المستوى
      </span>
    </div>
  );
}

export function Top10UniversityStrip({
  entries,
  currentUserId,
  viewAllHref,
}: Top10UniversityStripProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [selectedId, setSelectedId] = useState<string | null>(
    entries[0]?.id ?? null
  );
  const [paused, setPaused] = useState(false);

  const selected =
    entries.find((e) => e.id === selectedId) ?? entries[0] ?? null;

  useEffect(() => {
    if (entries.length === 0) return;
    if (!entries.some((e) => e.id === selectedId)) {
      setSelectedId(entries[0]?.id ?? null);
    }
  }, [entries, selectedId]);

  useEffect(() => {
    if (!selectedId) return;
    const track = trackRef.current;
    const card = track?.querySelector<HTMLElement>(
      `[data-top10-card][data-id="${selectedId}"]`
    );
    if (!track || !card) return;

    // تمرير أفقي داخل الشريط فقط — بدون تحريك صفحة الصفحة عمودياً
    const trackRect = track.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    const delta =
      cardRect.left +
      cardRect.width / 2 -
      (trackRect.left + trackRect.width / 2);
    if (Math.abs(delta) < 2) return;
    track.scrollBy({ left: delta, behavior: "smooth" });
  }, [selectedId]);

  useEffect(() => {
    if (paused || entries.length <= 1) return;
    const id = window.setInterval(() => {
      setSelectedId((prev) => {
        const idx = entries.findIndex((e) => e.id === prev);
        const next = idx < 0 ? 0 : (idx + 1) % entries.length;
        return entries[next]?.id ?? prev;
      });
    }, 2800);
    return () => window.clearInterval(id);
  }, [paused, entries]);

  const scrollByCards = (dir: 1 | -1) => {
    setSelectedId((prev) => {
      const idx = entries.findIndex((e) => e.id === prev);
      if (idx < 0) return entries[0]?.id ?? null;
      const next = (idx + dir + entries.length) % entries.length;
      return entries[next]?.id ?? prev;
    });
  };

  if (entries.length === 0) {
    return (
      <div className="hidden md:block rounded-xl border border-slate-200 bg-white px-4 py-6 text-sm text-slate-500">
        لا توجد بيانات كافية لبناء الترتيب.
      </div>
    );
  }

  return (
    <section className="hidden md:block space-y-3">
      <div className="flex items-end justify-between gap-3 px-0.5">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400">
            University Top 10
          </p>
          <h2 className="mt-0.5 text-[15px] font-semibold text-slate-900">
            أفضل 10 تدريسيين في الجامعة
          </h2>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-8 w-8 border-slate-200"
            onClick={() => scrollByCards(-1)}
            aria-label="السابق"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-8 w-8 border-slate-200"
            onClick={() => scrollByCards(1)}
            aria-label="التالي"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            asChild
            variant="outline"
            size="sm"
            className="h-8 rounded-lg text-xs px-3 border-slate-200"
          >
            <Link href={viewAllHref}>عرض الكل</Link>
          </Button>
        </div>
      </div>

      <div
        className="overflow-hidden rounded-xl border border-slate-200 bg-gradient-to-b from-slate-50/80 to-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
      >
        <div
          ref={trackRef}
          className="flex items-stretch gap-0 overflow-x-auto scroll-smooth snap-x snap-mandatory px-4 py-7 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          dir="rtl"
        >
          {entries.map((entry, index) => {
            const rank = index + 1;
            const isSelected = entry.id === selected?.id;
            const isCurrent = entry.id === currentUserId;
            const meta = [
              entry.collegeName,
              entry.departmentName,
              entry.specificSpecialization || null,
            ]
              .filter(Boolean)
              .join(" — ");

            return (
              <button
                key={entry.id}
                type="button"
                data-top10-card
                data-id={entry.id}
                onClick={() => {
                  setPaused(true);
                  setSelectedId(entry.id);
                }}
                className={cn(
                  "group relative flex w-[17.5rem] shrink-0 snap-center flex-col items-center gap-3.5 border border-slate-200 bg-white px-5 pb-5 pt-5 text-center",
                  "origin-center transition-all duration-500 ease-out",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1e3a5f]/30",
                  index === 0 ? "rounded-s-xl" : "",
                  index === entries.length - 1 ? "rounded-e-xl" : "",
                  isSelected
                    ? "z-10 -mx-1.5 scale-[1.07] border-[#1e3a5f]/25 bg-white shadow-[0_14px_32px_-10px_rgba(15,23,42,0.24)]"
                    : "z-0 scale-100 opacity-80 hover:opacity-100 hover:bg-slate-50/90",
                  isCurrent && !isSelected && "bg-blue-50/50 opacity-95"
                )}
              >
                <RankBadge rank={rank} active={isSelected} />

                <FacultyAvatar
                  name={entry.fullName}
                  src={entry.avatarUrl}
                  active={isSelected}
                />

                <div className="relative min-w-0 w-full space-y-2">
                  {isCurrent ? (
                    <span className="inline-flex rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700 ring-1 ring-blue-100">
                      أنت
                    </span>
                  ) : null}
                  <p
                    className={cn(
                      "font-semibold leading-snug text-slate-900 line-clamp-2 transition-all duration-500",
                      isSelected ? "text-[15px]" : "text-[14px]"
                    )}
                  >
                    {[entry.academicTitle, entry.fullName]
                      .filter(Boolean)
                      .join(" ")}
                  </p>
                  <p className="text-[12px] leading-relaxed text-slate-500 line-clamp-3 min-h-[3.6em]">
                    {meta || "—"}
                  </p>
                </div>

                <div
                  className={cn(
                    "relative mt-auto w-full rounded-lg px-3 py-2.5 flex items-center justify-between gap-2 transition-colors duration-500",
                    isSelected ? "bg-[#1e3a5f]/5" : "bg-slate-50"
                  )}
                >
                  <div className="text-start">
                    <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-slate-400">
                      المستوى
                    </p>
                    <p
                      className={cn(
                        "mt-0.5 font-bold tabular-nums leading-none transition-colors duration-500",
                        isSelected ? "text-[#1e3a5f]" : "text-slate-700"
                      )}
                    >
                      #{rank}
                    </p>
                  </div>
                  <div className="text-end">
                    <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-slate-400">
                      النقاط
                    </p>
                    <p
                      className={cn(
                        "mt-0.5 font-semibold tabular-nums leading-none transition-all duration-500",
                        isSelected
                          ? "text-lg text-[#1e3a5f]"
                          : "text-base text-slate-900"
                      )}
                    >
                      {entry.totalPoints}
                    </p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
