"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Filter, Search, Trophy, X } from "lucide-react";
import { AdminPageHeader } from "../../_components/AdminPageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn, formatDate, formatNumber } from "@/lib/utils";
import { buildResearchIndicatorUrl } from "@/lib/admin/researchIndicatorsUrl";
import type {
  ResearchIndicatorRow,
  ResearchIndicatorSourcePageData,
} from "@/lib/admin/researchIndicatorsShared";
import { ResearchIndicatorExportButton } from "./ResearchIndicatorExportButton";

const ALL = "__all__";

function MetricValue({ value }: { value: number | null }) {
  if (value == null) return <span className="text-slate-400">—</span>;
  return <span className="tabular-nums font-semibold text-slate-900">{formatNumber(value)}</span>;
}

function StatusBadge({ row }: { row: ResearchIndicatorRow }) {
  const tone =
    row.status === "ready"
      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
      : row.status === "missing_link"
        ? "border-slate-200 bg-slate-50 text-slate-600"
        : row.status === "error"
          ? "border-red-200 bg-red-50 text-red-700"
          : "border-amber-200 bg-amber-50 text-amber-800";
  return (
    <span className={cn("inline-flex rounded-md border px-2 py-0.5 text-xs font-medium", tone)}>
      {row.statusLabel}
    </span>
  );
}

export function ResearchIndicatorSourceClient({
  data,
  portalBase = "/admin",
  lockEntity = false,
}: {
  data: ResearchIndicatorSourcePageData;
  portalBase?: "/admin" | "/dean";
  lockEntity?: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [draft, setDraft] = useState({ value: data.filters.search, base: data.filters.search });
  const searchInput = draft.base === data.filters.search ? draft.value : data.filters.search;
  const { meta, filters, stats, top, rows, pagination } = data;

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === data.filters.search.trim()) return;
    const timer = setTimeout(() => {
      startTransition(() => {
        router.push(buildResearchIndicatorUrl(meta.source, { ...data.filters, search: trimmed, page: 1 }, portalBase));
      });
    }, 400);
    return () => clearTimeout(timer);
  }, [searchInput, data.filters, meta.source, router, portalBase]);

  const navigate = (patch: Partial<typeof filters> & { page?: number }) => {
    startTransition(() => {
      router.push(buildResearchIndicatorUrl(meta.source, { ...filters, ...patch }, portalBase));
    });
  };

  const hasActiveFilters =
    filters.search.trim() !== "" || (!lockEntity && !!filters.entity) || !!filters.department || filters.coverage !== "all";

  const scopeLabel = filters.department
    ? `${filters.entity} · ${filters.department}`
    : filters.entity || "الجامعة";

  return (
    <div className={`space-y-5 md:space-y-6 ${isPending ? "pointer-events-none opacity-70" : ""}`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <AdminPageHeader
          title={meta.label}
          description={
            meta.source === "orcid"
              ? "أوركيد لا ينشر h-index بنفسه، لذلك يُحسب من أعمال الباحث المرتبطة بأوركيد ثم تُرتَّب تنازلياً"
              : meta.rankingHint
          }
        />
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" className="h-9 rounded-lg">
            <Link href={`${portalBase}/h-index`}>نظرة عامة</Link>
          </Button>
          <ResearchIndicatorExportButton meta={meta} rows={data.exportRows} />
        </div>
      </div>

      <section className="overflow-hidden rounded-xl border border-amber-200 bg-white shadow-sm">
        <div className="border-b border-amber-100 bg-amber-50/80 px-4 py-3">
          <div className="flex items-center gap-2 text-amber-900">
            <Trophy className="h-4 w-4" />
            <h2 className="text-sm font-semibold">الأعلى في {scopeLabel}</h2>
          </div>
        </div>
        {top ? (
          <div className="grid gap-3 px-4 py-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <Link href={`${portalBase}/faculty/${top.id}`} className="text-base font-semibold text-slate-900 hover:text-primary">
                {top.name}
              </Link>
              <p className="mt-1 text-sm text-slate-600">
                {top.academicTitle || "بدون لقب"} · {top.entity || "بدون تشكيل"}
                {top.department ? ` · ${top.department}` : ""}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">{meta.primaryLabel}</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-navy">
                {top.hIndex == null ? "—" : formatNumber(top.hIndex)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">{meta.citationsLabel}</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-navy">
                {top.citations == null ? "—" : formatNumber(top.citations)}
              </p>
            </div>
          </div>
        ) : (
          <p className="px-4 py-6 text-sm text-slate-500">لا يوجد باحث بمؤشرات جاهزة ضمن هذا النطاق.</p>
        )}
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "الباحثون", value: stats.researchers },
          { label: "مؤشرات جاهزة", value: stats.withMetrics },
          { label: "مرتبطون بالمصدر", value: stats.linked },
          { label: "بلا رابط", value: stats.missingLink },
        ].map((card) => (
          <div key={card.label} className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
            <p className="text-xs text-slate-500">{card.label}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{formatNumber(card.value)}</p>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <div className="hidden items-center gap-1.5 text-slate-700 sm:flex">
            <Filter className="h-4 w-4 text-primary" />
            <span className="text-sm font-medium">التصفية</span>
          </div>
          <div className="relative col-span-2 min-w-0 sm:min-w-[180px] sm:max-w-[280px] sm:flex-[2]">
            <Search className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <Input
              value={searchInput}
              onChange={(event) =>
                setDraft({ value: event.target.value, base: data.filters.search })
              }
              placeholder="ابحث بالاسم أو التشكيل أو القسم..."
              className="h-9 pr-9 text-sm"
            />
          </div>
          {!lockEntity ? (
          <Select
            value={filters.entity || ALL}
            onValueChange={(value) =>
              navigate({ entity: value === ALL ? "" : value, department: "", page: 1 })
            }
          >
            <SelectTrigger className="h-9 w-full sm:w-[200px]">
              <SelectValue placeholder="التشكيل" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>كل التشكيلات</SelectItem>
              {data.entities.map((entity) => (
                <SelectItem key={entity} value={entity}>
                  {entity}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          ) : null}
          <Select
            value={filters.department || ALL}
            onValueChange={(value) => navigate({ department: value === ALL ? "" : value, page: 1 })}
          >
            <SelectTrigger className="h-9 w-full sm:w-[180px]">
              <SelectValue placeholder="القسم أو الفرع" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>كل الأقسام والفروع</SelectItem>
              {data.departments.map((department) => (
                <SelectItem key={department} value={department}>
                  {department}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={filters.coverage}
            onValueChange={(value) =>
              navigate({
                coverage: value as typeof filters.coverage,
                page: 1,
              })
            }
          >
            <SelectTrigger className="h-9 w-full sm:w-[170px]">
              <SelectValue placeholder="التغطية" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الحالات</SelectItem>
              <SelectItem value="with_metrics">مؤشرات جاهزة</SelectItem>
              <SelectItem value="no_metrics">بلا مؤشرات</SelectItem>
              <SelectItem value="missing_link">بلا رابط</SelectItem>
            </SelectContent>
          </Select>
          {hasActiveFilters ? (
            <Button
              type="button"
              variant="ghost"
              className="h-9 px-2 text-slate-500"
              onClick={() => {
                setDraft({ value: "", base: "" });
                navigate({ search: "", entity: lockEntity ? filters.entity : "", department: "", coverage: "all", page: 1 });
              }}
            >
              <X className="h-4 w-4" />
              مسح
            </Button>
          ) : null}
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center text-sm text-slate-500">
          لا يوجد باحثون مطابقون لمعايير التصفية.
        </div>
      ) : (
        <>
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white sm:hidden">
            {rows.map((row) => (
              <li key={row.id} className="space-y-2 px-3 py-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs tabular-nums text-slate-500">
                      {row.rank == null ? "—" : formatNumber(row.rank)}
                    </p>
                    <Link href={`${portalBase}/faculty/${row.id}`} className="text-sm font-semibold text-slate-900">
                      {row.name}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {row.entity || "بدون تشكيل"}
                      {row.department ? ` · ${row.department}` : ""}
                    </p>
                  </div>
                  <StatusBadge row={row} />
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <p>
                    {meta.primaryLabel}: <MetricValue value={row.hIndex} />
                  </p>
                  <p>
                    {meta.citationsLabel}: <MetricValue value={row.citations} />
                  </p>
                  <p>
                    {meta.publicationsLabel}: <MetricValue value={row.publications} />
                  </p>
                  <p>
                    {meta.extraLabel}: <MetricValue value={row.extraValue} />
                  </p>
                </div>
              </li>
            ))}
          </ul>

          <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm sm:block">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-navy hover:bg-navy">
                    <TableHead className="w-16 text-center text-white">الترتيب</TableHead>
                    <TableHead className="text-right text-white">الباحث</TableHead>
                    <TableHead className="text-right text-white">التشكيل</TableHead>
                    <TableHead className="text-right text-white">القسم / الفرع</TableHead>
                    <TableHead className="text-center text-white">{meta.primaryLabel}</TableHead>
                    <TableHead className="text-center text-white">{meta.citationsLabel}</TableHead>
                    <TableHead className="text-center text-white">{meta.publicationsLabel}</TableHead>
                    <TableHead className="text-center text-white">{meta.extraLabel}</TableHead>
                    <TableHead className="text-center text-white">الحالة</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row, index) => (
                    <TableRow key={row.id} className={index % 2 === 0 ? "bg-white" : "bg-slate-50/60"}>
                      <TableCell className="text-center tabular-nums text-slate-600">
                        {row.rank == null ? "—" : formatNumber(row.rank)}
                      </TableCell>
                      <TableCell>
                        <Link href={`${portalBase}/faculty/${row.id}`} className="font-medium text-slate-900 hover:text-primary">
                          {row.name}
                        </Link>
                        <p className="text-xs text-slate-500">{row.academicTitle || "بدون لقب"}</p>
                      </TableCell>
                      <TableCell className="text-slate-700">{row.entity || "—"}</TableCell>
                      <TableCell className="text-slate-700">{row.department || "—"}</TableCell>
                      <TableCell className="text-center">
                        <MetricValue value={row.hIndex} />
                      </TableCell>
                      <TableCell className="text-center">
                        <MetricValue value={row.citations} />
                      </TableCell>
                      <TableCell className="text-center">
                        <MetricValue value={row.publications} />
                      </TableCell>
                      <TableCell className="text-center">
                        <MetricValue value={row.extraValue} />
                      </TableCell>
                      <TableCell className="text-center">
                        <StatusBadge row={row} />
                        {row.fetchedAt ? (
                          <p className="mt-1 text-[11px] text-slate-400">
                            {formatDate(row.fetchedAt, { year: "numeric", month: "short", day: "numeric" })}
                          </p>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        </>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <p>
          عرض {formatNumber(pagination.totalCount === 0 ? 0 : pagination.rowOffset + 1)}–
          {formatNumber(Math.min(pagination.rowOffset + pagination.pageSize, pagination.totalCount))} من{" "}
          {formatNumber(pagination.totalCount)}
        </p>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-8"
            disabled={pagination.page <= 1}
            onClick={() => navigate({ page: pagination.page - 1 })}
          >
            السابق
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-8"
            disabled={pagination.page >= pagination.totalPages}
            onClick={() => navigate({ page: pagination.page + 1 })}
          >
            التالي
          </Button>
        </div>
      </div>
    </div>
  );
}
