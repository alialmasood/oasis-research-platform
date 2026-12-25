"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export type ProfileNavItem = { id: string; label: string; color: string };

/** شريط أقسام ثابت: ينتقل داخل الصفحة ويُبرز القسم الظاهر. */
export function ProfileSectionNav({
  items,
  label,
  isRtl,
}: {
  items: ProfileNavItem[];
  label: string;
  isRtl: boolean;
}) {
  const [active, setActive] = useState(items[0]?.id ?? "");
  const [overflow, setOverflow] = useState({ left: false, right: false });
  const listRef = useRef<HTMLUListElement>(null);
  const lockTimer = useRef<number | null>(null);

  useEffect(() => {
    const update = () => {
      if (lockTimer.current !== null) return;
      let current = items[0]?.id ?? "";
      for (const item of items) {
        const el = document.getElementById(item.id);
        if (el && el.getBoundingClientRect().top <= 140) current = item.id;
      }
      setActive(current);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, [items]);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const measure = () => {
      const box = list.getBoundingClientRect();
      const first = list.firstElementChild?.getBoundingClientRect();
      const last = list.lastElementChild?.getBoundingClientRect();
      if (!first || !last) return;
      setOverflow({
        left: Math.min(first.left, last.left) < box.left - 2,
        right: Math.max(first.right, last.right) > box.right + 2,
      });
    };
    measure();
    list.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      list.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [items]);

  // إبقاء الزر النشط ظاهراً داخل الشريط دون تحريك الصفحة نفسها.
  useEffect(() => {
    const list = listRef.current;
    const chip = list?.querySelector<HTMLElement>(`[data-nav="${active}"]`);
    if (!list || !chip) return;
    const box = list.getBoundingClientRect();
    const r = chip.getBoundingClientRect();
    list.scrollBy({
      left: r.left + r.width / 2 - (box.left + box.width / 2),
      behavior: "smooth",
    });
  }, [active]);

  const go = (event: MouseEvent, id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    event.preventDefault();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (lockTimer.current !== null) window.clearTimeout(lockTimer.current);
    lockTimer.current = window.setTimeout(() => {
      lockTimer.current = null;
    }, 700);
    setActive(id);
    el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    window.history.replaceState(window.history.state, "", `#${id}`);
  };

  const nudge = (direction: -1 | 1) =>
    listRef.current?.scrollBy({ left: direction * 260, behavior: "smooth" });

  const arrow =
    "absolute inset-y-0 z-10 hidden w-10 items-center justify-center text-[#1e3a5f] sm:flex";

  return (
    <nav
      aria-label={label}
      className="sticky top-0 z-20 overflow-hidden rounded-xl border border-slate-200 bg-white/95 shadow-sm backdrop-blur print:hidden"
    >
      {overflow.left ? (
        <button
          type="button"
          onClick={() => nudge(-1)}
          aria-label={isRtl ? "المزيد من الأقسام" : "Previous sections"}
          className={`${arrow} left-0 bg-gradient-to-r from-white via-white to-transparent`}
        >
          <ChevronLeft className="h-4 w-4" aria-hidden />
        </button>
      ) : null}
      {overflow.right ? (
        <button
          type="button"
          onClick={() => nudge(1)}
          aria-label={isRtl ? "الأقسام السابقة" : "More sections"}
          className={`${arrow} right-0 bg-gradient-to-l from-white via-white to-transparent`}
        >
          <ChevronRight className="h-4 w-4" aria-hidden />
        </button>
      ) : null}
      <ul
        ref={listRef}
        className="flex gap-1 overflow-x-auto p-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {items.map((item) => {
          const isActive = item.id === active;
          return (
            <li key={item.id} data-nav={item.id} className="shrink-0">
              <a
                href={`#${item.id}`}
                onClick={(e) => go(e, item.id)}
                aria-current={isActive ? "location" : undefined}
                className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-[13px] font-semibold transition ${
                  isActive
                    ? "bg-[#1e3a5f] text-white"
                    : "text-slate-600 hover:bg-slate-100 hover:text-[#1e3a5f]"
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: isActive ? "#ffffff" : item.color }}
                  aria-hidden
                />
                {item.label}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
