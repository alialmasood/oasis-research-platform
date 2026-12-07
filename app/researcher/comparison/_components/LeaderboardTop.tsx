"use client";

import Image from "next/image";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ComparisonFaculty } from "@/lib/comparisonRepo";
import { cn } from "@/lib/utils";

type LeaderboardTopProps = {
  entries: ComparisonFaculty[];
};

const medals = ["🥇", "🥈", "🥉"];

const podiumStyles = [
  {
    // الأول
    card: "bg-gradient-to-b from-amber-50 to-amber-100/80 border-amber-200/80",
    rank: "bg-gradient-to-b from-amber-300 to-amber-500 text-amber-950",
    pointsWrap: "bg-amber-200/40 border-amber-200/70",
    points: "text-amber-950",
    muted: "text-amber-900/60",
    name: "text-amber-950",
  },
  {
    // الثاني
    card: "bg-gradient-to-b from-slate-50 to-slate-100/90 border-slate-200",
    rank: "bg-gradient-to-b from-slate-300 to-slate-500 text-white",
    pointsWrap: "bg-slate-200/50 border-slate-200",
    points: "text-slate-900",
    muted: "text-slate-500",
    name: "text-slate-900",
  },
  {
    // الثالث
    card: "bg-gradient-to-b from-orange-50 to-orange-100/70 border-orange-200/80",
    rank: "bg-gradient-to-b from-orange-300 to-orange-600 text-orange-950",
    pointsWrap: "bg-orange-200/35 border-orange-200/70",
    points: "text-orange-950",
    muted: "text-orange-900/55",
    name: "text-orange-950",
  },
] as const;

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "—";
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`;
}

function FacultyAvatar({
  name,
  src,
  size,
}: {
  name: string;
  src?: string | null;
  size: "sm" | "lg";
}) {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(src) && !failed;
  const box = size === "lg" ? "h-20 w-20" : "h-9 w-9";

  if (showImage && src) {
    return (
      <div
        className={cn(
          "relative rounded-full overflow-hidden border border-white/80 bg-white/70 shadow-sm shrink-0",
          box
        )}
      >
        <Image
          src={src}
          alt={name}
          fill
          className="object-cover"
          sizes={size === "lg" ? "80px" : "36px"}
          unoptimized={src.startsWith("/avatars/") || src.startsWith("/api/avatar/")}
          onError={() => setFailed(true)}
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "rounded-full bg-white/80 text-slate-700 flex items-center justify-center font-semibold border border-white/80 shadow-sm shrink-0",
        box,
        size === "lg" ? "text-base" : "text-[10px]"
      )}
    >
      {getInitials(name)}
    </div>
  );
}

export function LeaderboardTop({ entries }: LeaderboardTopProps) {
  const visible = entries.filter((entry) => entry.totalPoints > 0).slice(0, 3);
  // موبايل: الثاني، الأول، الثالث (الأول في المنتصف)
  const mobileOrdered =
    visible.length === 3 ? [visible[1], visible[0], visible[2]] : visible;

  return (
    <>
      {/* موبايل — كما هو */}
      <Card className="md:hidden border-slate-100 bg-white shadow-sm gap-0 overflow-hidden rounded-xl">
        <CardHeader className="pb-2 px-3 pt-3">
          <CardTitle className="text-sm font-semibold text-slate-900">
            أعلى 3 تدريسيين في الجامعة
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-3 gap-1.5 px-3 pb-3">
          {visible.length === 0 ? (
            <div className="col-span-3 text-[10px] text-slate-500">
              لا توجد بيانات كافية للترتيب حالياً.
            </div>
          ) : (
            mobileOrdered.map((entry, index) => {
              const medalIndex = index === 1 ? 0 : index === 0 ? 1 : 2;
              return (
                <div
                  key={entry.id}
                  className={`rounded-xl border px-2 py-2 flex flex-col gap-1.5 min-h-[96px] h-full ${
                    index === 1
                      ? "border-amber-200 bg-amber-50"
                      : "border-slate-100 bg-white"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <FacultyAvatar name={entry.fullName} src={entry.avatarUrl} size="sm" />
                    <div className="text-sm" aria-hidden>
                      {medals[medalIndex] ?? "⭐"}
                    </div>
                  </div>
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <p className="text-[10px] font-semibold text-slate-900 leading-snug line-clamp-2">
                      {[entry.academicTitle, entry.fullName]
                        .filter(Boolean)
                        .join(" ")}
                    </p>
                  </div>
                  <div className="mt-auto pt-1 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-[9px] text-slate-500">النقاط</span>
                    <span className="text-xs font-bold tabular-nums text-slate-900">
                      {entry.totalPoints}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* حاسوب — 3 بطاقات عمودية متلاصقة بعرض كامل */}
      <section className="hidden md:block space-y-3">
        <div className="px-0.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400">
            University Podium
          </p>
          <h2 className="mt-0.5 text-[15px] font-semibold text-slate-900">
            أعلى 3 تدريسيين في الجامعة
          </h2>
        </div>

        {visible.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-6 text-sm text-slate-500">
            لا توجد بيانات كافية للترتيب حالياً.
          </div>
        ) : (
          <div className="flex w-full overflow-hidden rounded-xl border border-slate-200 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            {visible.map((entry, index) => {
              const style = podiumStyles[index] ?? podiumStyles[2];
              const rank = index + 1;
              const isLast = index === visible.length - 1;
              const meta = [
                entry.collegeName,
                entry.departmentName,
                entry.specificSpecialization || null,
              ]
                .filter(Boolean)
                .join(" — ");

              return (
                <div
                  key={entry.id}
                  className={cn(
                    "relative flex min-h-[17rem] flex-1 flex-col items-center gap-3.5 px-5 py-5 text-center border-slate-200/80",
                    !isLast && "border-l",
                    style.card
                  )}
                >
                  <span
                    className={cn(
                      "inline-flex h-9 min-w-9 items-center justify-center rounded-lg px-2.5 text-sm font-bold tabular-nums shadow-sm",
                      style.rank
                    )}
                  >
                    {rank}
                  </span>

                  <FacultyAvatar
                    name={entry.fullName}
                    src={entry.avatarUrl}
                    size="lg"
                  />

                  <div className="min-w-0 w-full space-y-1.5 flex-1">
                    <p
                      className={cn(
                        "text-[15px] font-semibold leading-snug line-clamp-2",
                        style.name
                      )}
                    >
                      {[entry.academicTitle, entry.fullName]
                        .filter(Boolean)
                        .join(" ")}
                    </p>
                    <p className={cn("text-[12px] leading-relaxed line-clamp-3", style.muted)}>
                      {meta || "—"}
                    </p>
                  </div>

                  <div
                    className={cn(
                      "mt-auto w-full rounded-lg border px-3 py-2.5 flex items-center justify-between gap-2",
                      style.pointsWrap
                    )}
                  >
                    <span className={cn("text-[10px] font-medium uppercase tracking-[0.06em]", style.muted)}>
                      النقاط
                    </span>
                    <span
                      className={cn(
                        "text-lg font-semibold tabular-nums leading-none",
                        style.points
                      )}
                    >
                      {entry.totalPoints}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
