"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { buildFacultyListUrl } from "@/lib/admin/facultyListUrl";
import type { EntityUnitOverview } from "@/lib/admin/facultyTypes";
import { cn, formatNumber } from "@/lib/utils";
import {
  Award,
  ExternalLink,
  Loader2,
  Network,
  Search,
  Trophy,
  Users,
} from "lucide-react";

export type EntityUnitTarget = {
  entity: string;
  unitName: string;
  unitKind: "department" | "branch";
};

type EntityUnitOverviewDialogProps = {
  target: EntityUnitTarget | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  portalBase?: "/admin" | "/dean";
};

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "—";
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`;
}

function MemberAvatar({
  name,
  src,
  size = "md",
}: {
  name: string;
  src?: string | null;
  size?: "sm" | "md" | "lg";
}) {
  const [failed, setFailed] = useState(false);
  const box =
    size === "lg" ? "h-16 w-16" : size === "sm" ? "h-10 w-10" : "h-12 w-12";
  const show = Boolean(src) && !failed;

  if (show && src) {
    return (
      <div className={cn("relative shrink-0 overflow-hidden rounded-full border border-slate-200 bg-slate-100", box)}>
        <Image
          src={src}
          alt={name}
          fill
          className="object-cover"
          sizes="64px"
          unoptimized={src.startsWith("/avatars/") || src.startsWith("/api/avatar/")}
          onError={() => setFailed(true)}
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-100 font-semibold text-slate-600",
        box,
        size === "lg" ? "text-base" : "text-xs"
      )}
    >
      {getInitials(name)}
    </div>
  );
}

export function EntityUnitOverviewDialog({
  target,
  open,
  onOpenChange,
  portalBase = "/admin",
}: EntityUnitOverviewDialogProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [overview, setOverview] = useState<EntityUnitOverview | null>(null);
  const [memberQuery, setMemberQuery] = useState("");

  useEffect(() => {
    if (!open || !target) return;

    let cancelled = false;
    setLoading(true);
    setError(null);
    setOverview(null);

    const params = new URLSearchParams({
      entity: target.entity,
      unit: target.unitName,
      kind: target.unitKind,
    });

    fetch(`/api/admin/entity-unit?${params.toString()}`, {
      credentials: "include",
      cache: "no-store",
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error("تعذر تحميل بيانات القسم");
        }
        return res.json() as Promise<{ overview?: EntityUnitOverview }>;
      })
      .then((data) => {
        if (cancelled) return;
        if (!data.overview) throw new Error("لا توجد بيانات");
        setOverview(data.overview);
      })
      .catch(() => {
        if (!cancelled) setError("تعذر تحميل بيانات القسم أو الفرع.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, target]);

  const kindLabel = target?.unitKind === "branch" ? "فرع" : "قسم";
  const facultyHref =
    target != null
      ? buildFacultyListUrl(
          {
            entity: target.entity,
            department: target.unitName,
            page: 1,
          },
          `${portalBase}/faculty`
        )
      : `${portalBase}/faculty`;

  const visibleResearchers = useMemo(() => {
    const rows = overview?.researchers ?? [];
    const query = memberQuery.trim();
    if (!query) return rows;
    return rows.filter((member) =>
      [
        member.academicTitle,
        member.displayName,
        member.generalSpecialization,
        member.specificSpecialization,
      ]
        .filter(Boolean)
        .join(" ")
        .includes(query)
    );
  }, [overview, memberQuery]);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setMemberQuery("");
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl lg:max-w-4xl max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-auto max-sm:left-0 max-sm:flex max-sm:h-[92dvh] max-sm:max-h-[92dvh] max-sm:w-full max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:flex-col max-sm:gap-3 max-sm:overflow-hidden max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:p-4">
        <DialogHeader className="space-y-1.5 text-right max-sm:shrink-0 max-sm:pe-8">
          <DialogTitle className="text-base md:text-lg font-semibold text-slate-900">
            {target?.unitName ?? "تفاصيل الوحدة"}
          </DialogTitle>
          <DialogDescription className="text-sm text-slate-500">
            {target ? (
              <>
                {kindLabel} ضمن{" "}
                <span className="font-medium text-slate-700">{target.entity}</span>
              </>
            ) : (
              "نظرة عامة على التدريسيين المسجّلين"
            )}
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex min-h-[16rem] items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            جاري تحميل البيانات...
          </div>
        ) : null}

        {error ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-6 text-center text-sm text-amber-900">
            {error}
          </div>
        ) : null}

        {!loading && !error && overview ? (
          <div className="space-y-5 max-sm:min-h-0 max-sm:flex-1 max-sm:space-y-4 max-sm:overflow-y-auto max-sm:pe-0.5">
            <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4 max-sm:gap-2">
              <div className="rounded-xl border border-blue-100 bg-blue-50/70 px-3 py-3 max-sm:px-2.5 max-sm:py-2.5">
                <p className="text-xs font-medium text-blue-700">الأساتذة المسجّلون</p>
                <p className="mt-1 flex items-center gap-1.5 text-xl font-bold tabular-nums text-blue-950 max-sm:text-lg">
                  <Users className="h-4 w-4 text-blue-600" aria-hidden />
                  {formatNumber(overview.professorsCount)}
                </p>
              </div>
              <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 px-3 py-3 max-sm:px-2.5 max-sm:py-2.5">
                <p className="text-xs font-medium text-indigo-700">الألقاب العلمية</p>
                <p className="mt-1 flex items-center gap-1.5 text-xl font-bold tabular-nums text-indigo-950 max-sm:text-lg">
                  <Award className="h-4 w-4 text-indigo-600" aria-hidden />
                  {formatNumber(overview.distinctTitlesCount)}
                </p>
              </div>
              <div className="rounded-xl border border-sky-100 bg-sky-50/70 px-3 py-3 col-span-2 md:col-span-1 max-sm:col-span-1 max-sm:px-2.5 max-sm:py-2.5">
                <p className="text-xs font-medium text-sky-700">متوسط اكتمال الملف</p>
                <p className="mt-1 text-xl font-bold tabular-nums text-sky-950 max-sm:text-lg">
                  {formatNumber(overview.averageCompletionPercent)}%
                </p>
                <Progress
                  value={overview.averageCompletionPercent}
                  className="mt-2 h-1.5"
                />
              </div>
              <div className="rounded-xl border border-amber-100 bg-amber-50/70 px-3 py-3 col-span-2 md:col-span-1 max-sm:col-span-1 max-sm:px-2.5 max-sm:py-2.5">
                <p className="text-xs font-medium text-amber-800">نوع الوحدة</p>
                <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-amber-950">
                  <Network className="h-4 w-4 text-amber-700" aria-hidden />
                  {kindLabel}
                </p>
              </div>
            </div>

            {overview.topResearcher ? (
              <section className="rounded-xl border border-amber-200 bg-gradient-to-l from-amber-50/80 to-white p-4 max-sm:p-3">
                <div className="flex items-center gap-2 mb-3 max-sm:mb-2">
                  <Trophy className="h-4 w-4 text-amber-600" aria-hidden />
                  <h3 className="text-[13px] font-semibold text-slate-900">
                    الأعلى في هذا {kindLabel}
                  </h3>
                </div>
                <div className="flex flex-wrap items-start gap-3 max-sm:flex-nowrap max-sm:gap-2.5">
                  <span className="sm:hidden">
                    <MemberAvatar
                      name={overview.topResearcher.displayName}
                      src={overview.topResearcher.avatarUrl}
                      size="md"
                    />
                  </span>
                  <span className="hidden sm:inline-flex">
                    <MemberAvatar
                      name={overview.topResearcher.displayName}
                      src={overview.topResearcher.avatarUrl}
                      size="lg"
                    />
                  </span>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <p className="text-[15px] font-semibold leading-snug text-slate-900 max-sm:text-sm">
                      {[
                        overview.topResearcher.academicTitle,
                        overview.topResearcher.displayName,
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    </p>
                    <p className="text-xs text-slate-500">
                      {[
                        overview.topResearcher.generalSpecialization,
                        overview.topResearcher.specificSpecialization,
                      ]
                        .filter(Boolean)
                        .join(" — ") || "التخصص غير مكتمل"}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <span className="rounded-md bg-white px-2 py-1 text-xs text-slate-600 ring-1 ring-slate-200">
                        اكتمال الملف:{" "}
                        <span className="font-semibold tabular-nums text-slate-900">
                          {formatNumber(overview.topResearcher.profileCompletePercent)}%
                        </span>
                      </span>
                      <span className="rounded-md bg-white px-2 py-1 text-xs text-slate-600 ring-1 ring-slate-200">
                        البحوث:{" "}
                        <span className="font-semibold tabular-nums text-slate-900">
                          {formatNumber(overview.topResearcher.researchCount)}
                        </span>
                      </span>
                    </div>
                  </div>
                </div>
              </section>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
                لا يوجد تدريسيون مسجّلون في هذا {kindLabel} حالياً.
              </div>
            )}

            {overview.titleStats.length > 0 ? (
              <section className="space-y-2.5">
                <h3 className="text-[13px] font-semibold text-slate-900">توزيع الألقاب العلمية</h3>
                <div className="flex flex-wrap gap-2">
                  {overview.titleStats.map((item) => (
                    <span
                      key={item.title}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-100 bg-indigo-50/80 px-2.5 py-1.5 text-xs text-indigo-900"
                    >
                      <span className="font-medium">{item.title}</span>
                      <span className="tabular-nums font-bold text-indigo-700">
                        {formatNumber(item.count)}
                      </span>
                    </span>
                  ))}
                </div>
              </section>
            ) : null}

            {overview.researchers.length > 0 ? (
              <section className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[13px] font-semibold text-slate-900">
                    باحثو {kindLabel}
                  </h3>
                  <span className="text-xs tabular-nums text-slate-500">
                    {formatNumber(visibleResearchers.length)}
                    {memberQuery.trim()
                      ? ` من ${formatNumber(overview.researchers.length)}`
                      : overview.professorsCount > overview.researchers.length
                        ? ` من ${formatNumber(overview.professorsCount)}`
                        : ""}
                  </span>
                </div>

                <label className="relative block sm:hidden">
                  <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={memberQuery}
                    onChange={(event) => setMemberQuery(event.target.value)}
                    placeholder="ابحث بالاسم أو اللقب أو التخصص"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white pr-9 pl-3 text-sm text-slate-800 outline-none placeholder:text-slate-400 focus:border-primary focus:ring-2 focus:ring-primary/15"
                  />
                </label>

                <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white sm:hidden">
                  {visibleResearchers.length === 0 ? (
                    <p className="px-3 py-6 text-center text-sm text-slate-500">
                      لا توجد أسماء مطابقة للبحث
                    </p>
                  ) : (
                    visibleResearchers.map((member) => (
                      <div key={member.id} className="flex items-start gap-2.5 px-3 py-2.5">
                        <MemberAvatar
                          name={member.displayName}
                          src={member.avatarUrl}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-semibold leading-snug text-slate-900">
                            {[member.academicTitle, member.displayName]
                              .filter(Boolean)
                              .join(" ")}
                          </p>
                          <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                            {[
                              member.generalSpecialization,
                              member.specificSpecialization,
                            ]
                              .filter(Boolean)
                              .join(" — ") || "التخصص غير مكتمل"}
                          </p>
                          <div className="mt-1.5 flex items-center gap-2">
                            <Progress
                              value={member.profileCompletePercent}
                              className="h-1 flex-1"
                            />
                            <span className="shrink-0 text-[11px] font-semibold tabular-nums text-slate-700">
                              {formatNumber(member.profileCompletePercent)}%
                            </span>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="hidden gap-2 sm:grid sm:grid-cols-2">
                  {overview.researchers.map((member) => (
                    <div
                      key={member.id}
                      className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5"
                    >
                      <MemberAvatar
                        name={member.displayName}
                        src={member.avatarUrl}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-[12px] font-semibold leading-snug text-slate-900 line-clamp-1">
                          {[member.academicTitle, member.displayName]
                            .filter(Boolean)
                            .join(" ")}
                        </p>
                        <p className="text-xs leading-snug text-slate-500 line-clamp-2">
                          {[
                            member.generalSpecialization,
                            member.specificSpecialization,
                          ]
                            .filter(Boolean)
                            .join(" — ") || "التخصص غير مكتمل"}
                        </p>
                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <span className="text-xs text-slate-500">اكتمال الملف</span>
                          <span className="text-xs font-semibold tabular-nums text-slate-800">
                            {formatNumber(member.profileCompletePercent)}%
                          </span>
                        </div>
                        <Progress
                          value={member.profileCompletePercent}
                          className="h-1"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            <div className="flex justify-end border-t border-slate-100 pt-3 max-sm:sticky max-sm:bottom-0 max-sm:bg-white max-sm:pb-1">
              <Button asChild variant="outline" size="sm" className="gap-1.5 max-sm:w-full">
                <Link href={facultyHref}>
                  عرض في سجل التدريسيين
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
