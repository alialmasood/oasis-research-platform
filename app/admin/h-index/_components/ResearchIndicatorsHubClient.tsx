"use client";

import Link from "next/link";
import { ArrowLeft, Database, GraduationCap, Link2, Quote, Trophy, Users } from "lucide-react";
import { AdminPageHeader } from "../../_components/AdminPageHeader";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/utils";
import type { ResearchIndicatorsOverview } from "@/lib/admin/researchIndicatorsShared";
import type { ResearchLinksStats } from "@/lib/admin/researchLinksShared";

const SOURCE_ICON = {
  scopus: Database,
  orcid: GraduationCap,
  scholar: Quote,
} as const;

export function ResearchIndicatorsHubClient({
  data,
  links,
  portalBase = "/admin",
  scopeLabel = "الجامعة",
}: {
  data: ResearchIndicatorsOverview;
  links: ResearchLinksStats;
  portalBase?: "/admin" | "/dean";
  scopeLabel?: string;
}) {
  return (
    <div className="space-y-5 md:space-y-6">
      <AdminPageHeader
        title="المؤشرات البحثية"
        description={`مؤشرات سكوبس وأوركيد وسكولار لباحثي ${scopeLabel}، مع ترتيب تنازلي`}
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-blue-50 p-2 text-blue-700">
              <Users className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">إجمالي الباحثين</p>
              <p className="text-xl font-bold tabular-nums text-slate-900">{formatNumber(data.researchers)}</p>
            </div>
          </div>
        </div>
        <Link
          href={`${portalBase}/research-links`}
          className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm transition-colors hover:border-primary/40"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-emerald-50 p-2 text-emerald-700">
                <Link2 className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">الروابط البحثية المكتملة</p>
                <p className="text-xl font-bold tabular-nums text-slate-900">
                  {formatNumber(links.complete)}
                  <span className="mr-1 text-sm font-medium text-slate-500">
                    / {formatNumber(links.researchers)}
                  </span>
                </p>
              </div>
            </div>
            <ArrowLeft className="h-4 w-4 text-slate-400" />
          </div>
        </Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {data.sources.map((source) => {
          const Icon = SOURCE_ICON[source.source];
          return (
            <section
              key={source.source}
              className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
            >
              <div className="border-b border-slate-100 px-4 py-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-primary">{source.shortLabel}</p>
                    <h2 className="mt-1 text-base font-semibold text-slate-900">{source.label}</h2>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2 text-slate-700">
                    <Icon className="h-4 w-4" />
                  </div>
                </div>
              </div>

              <div className="space-y-3 px-4 py-4">
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-3">
                  <div className="flex items-center gap-2 text-amber-800">
                    <Trophy className="h-4 w-4" />
                    <p className="text-xs font-semibold">الأعلى في {scopeLabel}</p>
                  </div>
                  {source.top ? (
                    <div className="mt-2">
                      <Link
                        href={`${portalBase}/faculty/${source.top.id}`}
                        className="text-sm font-semibold text-slate-900 hover:text-primary"
                      >
                        {source.top.name}
                      </Link>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {source.top.academicTitle || "بدون لقب"} · {source.top.entity || "بدون تشكيل"}
                      </p>
                      <p className="mt-2 text-lg font-bold tabular-nums text-navy">
                        {source.primaryLabel}:{" "}
                        {source.top.hIndex == null ? "—" : formatNumber(source.top.hIndex)}
                      </p>
                      <p className="text-xs text-slate-600">
                        {source.citationsLabel}:{" "}
                        {source.top.citations == null ? "—" : formatNumber(source.top.citations)}
                        {" · "}
                        {source.publicationsLabel}:{" "}
                        {source.top.publications == null ? "—" : formatNumber(source.top.publications)}
                      </p>
                    </div>
                  ) : (
                    <p className="mt-2 text-sm text-slate-600">لا توجد مؤشرات جاهزة بعد لهذا المصدر.</p>
                  )}
                </div>

                <dl className="grid grid-cols-2 gap-2 text-sm">
                  <div className="rounded-lg bg-slate-50 px-3 py-2">
                    <dt className="text-xs text-slate-500">مؤشرات جاهزة</dt>
                    <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">
                      {formatNumber(source.stats.withMetrics)}
                    </dd>
                  </div>
                  <div className="rounded-lg bg-slate-50 px-3 py-2">
                    <dt className="text-xs text-slate-500">مرتبطون بالمصدر</dt>
                    <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">
                      {formatNumber(source.stats.linked)}
                    </dd>
                  </div>
                  <div className="rounded-lg bg-slate-50 px-3 py-2">
                    <dt className="text-xs text-slate-500">بلا رابط</dt>
                    <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">
                      {formatNumber(source.stats.missingLink)}
                    </dd>
                  </div>
                  <div className="rounded-lg bg-slate-50 px-3 py-2">
                    <dt className="text-xs text-slate-500">تعذر الجلب</dt>
                    <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">
                      {formatNumber(source.stats.errors)}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="mt-auto border-t border-slate-100 px-4 py-3">
                <Button asChild className="h-9 w-full rounded-lg">
                  <Link href={source.href.replace(/^\/admin/, portalBase)}>
                    فتح صفحة {source.shortLabel}
                    <ArrowLeft className="h-4 w-4" />
                  </Link>
                </Button>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
