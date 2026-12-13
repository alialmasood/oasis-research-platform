"use client";

import { useState } from "react";
import type { FacultyShowcaseItem } from "@/lib/admin/facultyTypes";
import { cn, formatNumber } from "@/lib/utils";

type FacultyShowcaseStripProps = {
  items: FacultyShowcaseItem[];
  entity?: string;
  department?: string;
};

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "—";
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`;
}

function ShowcaseAvatar({
  name,
  src,
}: {
  name: string;
  src?: string | null;
}) {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(src) && !failed;

  if (showImage && src) {
    return (
      <div className="relative aspect-square w-full overflow-hidden bg-slate-100">
        <img
          src={src}
          alt={name}
          loading="lazy"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover"
          onError={() => setFailed(true)}
        />
      </div>
    );
  }

  return (
    <div className="aspect-square w-full bg-gradient-to-br from-slate-50 to-slate-100 flex items-center justify-center">
      <span className="text-lg font-semibold text-slate-500">{getInitials(name)}</span>
    </div>
  );
}

function ShowcaseCell({ item }: { item: FacultyShowcaseItem }) {
  return (
    <div className="group relative w-[7.5rem] shrink-0 flex flex-col border-l border-slate-200 bg-white">
      <ShowcaseAvatar name={item.displayName} src={item.avatarUrl} />
      <div className="px-2 py-2 text-center min-h-[3.6rem] flex flex-col justify-center gap-0.5 bg-slate-50/90">
        <p className="text-[11px] font-semibold leading-snug text-slate-900 line-clamp-2">
          {item.displayName}
        </p>
        <p className="text-[10px] leading-snug text-slate-500 line-clamp-1">
          {item.entity?.trim() || "جامعة البصرة"}
        </p>
      </div>
    </div>
  );
}

export function FacultyShowcaseStrip({ items, entity = "", department = "" }: FacultyShowcaseStripProps) {
  const scopeLabel = [entity.trim(), department.trim()].filter(Boolean).join(" — ");

  if (items.length === 0) {
    if (!scopeLabel) return null;
    return (
      <section className="hidden md:block -mx-1">
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-500 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          لا توجد صور شخصية ضمن {scopeLabel}
        </div>
      </section>
    );
  }

  // قاعدة كافية العرض ثم نسختان متطابقتان لحركة مستمرة بلا قفزة (-50%)
  let base = items;
  while (base.length > 0 && base.length < 14) {
    base = [...base, ...items];
  }
  const loop = [...base, ...base];
  const durationSec = Math.max(28, Math.round(base.length * 2.2));

  return (
    <section className="hidden md:block -mx-1">
      <div
        className={cn(
          "overflow-hidden rounded-xl border border-slate-200 bg-white",
          "shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
        )}
        onMouseEnter={(e) => {
          const el = e.currentTarget.querySelector<HTMLElement>("[data-faculty-marquee]");
          if (el) el.style.animationPlayState = "paused";
        }}
        onMouseLeave={(e) => {
          const el = e.currentTarget.querySelector<HTMLElement>("[data-faculty-marquee]");
          if (el) el.style.animationPlayState = "running";
        }}
      >
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-slate-100">
          <p className="text-[13px] font-semibold text-slate-900">
            {scopeLabel || "تدريسيو الجامعة"}
          </p>
          <p className="text-[11px] text-slate-400 tabular-nums">
            {formatNumber(items.length)} بصورة شخصية
          </p>
        </div>

        <div className="relative overflow-hidden" dir="ltr">
          <div
            data-faculty-marquee
            className="flex w-max animate-faculty-showcase-rtl will-change-transform"
            style={{ animationDuration: `${durationSec}s` }}
          >
            {loop.map((item, index) => (
              <ShowcaseCell key={`${item.id}-${index}`} item={item} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
