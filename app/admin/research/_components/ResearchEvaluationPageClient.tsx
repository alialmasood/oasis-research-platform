"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Award, Search, TrendingUp, Users, AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";
import { AdminPageHeader } from "../../_components/AdminPageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { cn, formatNumber } from "@/lib/utils";
import type { AdminResearchEvaluationPageData } from "@/lib/admin/researchTypes";

const PAGE_SIZE = 20;
const ALL = "__all__";

function getPerformanceLevel(score: number): { label: string; className: string } {
  if (score >= 90) return { label: "امتياز", className: "bg-green-100 text-green-800 border-green-200" };
  if (score >= 80) return { label: "جيد جداً", className: "bg-blue-100 text-blue-800 border-blue-200" };
  if (score >= 70) return { label: "جيد", className: "bg-slate-100 text-slate-800 border-slate-200" };
  return { label: "يحتاج تحسين", className: "bg-amber-100 text-amber-800 border-amber-200" };
}

function getPageNumbers(current: number, total: number): (number | "ellipsis")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);

  const pages: (number | "ellipsis")[] = [1];
  if (current > 3) pages.push("ellipsis");

  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  for (let i = start; i <= end; i++) pages.push(i);

  if (current < total - 2) pages.push("ellipsis");
  if (total > 1) pages.push(total);

  return pages;
}

interface ResearchEvaluationPageClientProps {
  data: AdminResearchEvaluationPageData;
}

export function ResearchEvaluationPageClient({ data }: ResearchEvaluationPageClientProps) {
  const [search, setSearch] = useState("");
  const [entity, setEntity] = useState(ALL);
  const [page, setPage] = useState(1);

  const filteredEntries = useMemo(() => {
    const query = search.trim().toLowerCase();
    return data.entries.filter((entry) => {
      if (entity !== ALL && entry.entity !== entity) return false;
      if (!query) return true;
      return (
        entry.displayName.toLowerCase().includes(query) ||
        (entry.entity?.toLowerCase().includes(query) ?? false) ||
        (entry.department?.toLowerCase().includes(query) ?? false)
      );
    });
  }, [data.entries, entity, search]);

  const totalPages = Math.max(1, Math.ceil(filteredEntries.length / PAGE_SIZE));

  useEffect(() => {
    setPage(1);
  }, [search, entity]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const rowOffset = (page - 1) * PAGE_SIZE;
  const visibleEntries = filteredEntries.slice(rowOffset, rowOffset + PAGE_SIZE);

  return (
    <div className="space-y-4 sm:space-y-6">
      <AdminPageHeader
        title="تقييم وانجازات"
        description="ترتيب التدريسيين حسب نقاط التقييم الأكاديمي — على مستوى الجامعة"
      />

      <Card className="gap-0 border-r-4 border-r-[#2563EB] border-slate-100 bg-white py-0 shadow-sm sm:gap-6 sm:py-6 sm:shadow-lg">
        <CardContent className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:p-4">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="rounded-lg bg-[#2563EB]/10 p-2 sm:p-2.5">
              <Award className="h-4 w-4 text-[#2563EB] sm:h-5 sm:w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-800 sm:text-sm">فترة التقييم</p>
              <p className="text-xs text-slate-500">
                العام الدراسي{" "}
                <span className="font-medium tabular-nums" dir="ltr">
                  {data.academicYearLabel}
                </span>{" "}
                · سنة الاحتساب{" "}
                <span className="font-medium tabular-nums" dir="ltr">
                  {data.evaluationYear}
                </span>
              </p>
            </div>
          </div>
          <p className="text-xs text-slate-500">
            إجمالي التدريسيين:{" "}
            <span className="font-semibold tabular-nums text-slate-800" dir="ltr">
              {formatNumber(data.totalResearchers)}
            </span>
          </p>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-1 sm:gap-4 md:grid-cols-4">
        <Card className="gap-0 border border-r-4 border-r-indigo-500 border-slate-100 bg-white py-0 shadow-sm sm:gap-6 sm:py-6 sm:shadow-lg">
          <CardContent className="p-2.5 sm:p-4">
            <div className="mb-1 flex items-start justify-between gap-2 sm:mb-2">
              <div className="rounded-lg bg-indigo-100 p-1.5 sm:p-2">
                <TrendingUp className="h-3.5 w-3.5 text-indigo-600 sm:h-4 sm:w-4" />
              </div>
            </div>
            <h3 className="text-xs font-semibold text-slate-900 sm:text-sm">متوسط التقييم</h3>
            <p className="mt-1 text-lg font-bold tabular-nums text-slate-900 sm:mt-2 sm:text-2xl" dir="ltr">
              {formatNumber(data.averageScore)}
              <span className="mr-1 text-xs font-normal text-slate-400 sm:text-sm">/ 100</span>
            </p>
          </CardContent>
        </Card>

        <Card className="gap-0 border border-r-4 border-r-emerald-500 border-slate-100 bg-white py-0 shadow-sm sm:gap-6 sm:py-6 sm:shadow-lg">
          <CardContent className="p-2.5 sm:p-4">
            <div className="mb-1 flex items-start justify-between gap-2 sm:mb-2">
              <div className="rounded-lg bg-emerald-100 p-1.5 sm:p-2">
                <Award className="h-3.5 w-3.5 text-emerald-600 sm:h-4 sm:w-4" />
              </div>
            </div>
            <h3 className="text-xs font-semibold text-slate-900 sm:text-sm">امتياز (90+)</h3>
            <p className="mt-1 text-lg font-bold tabular-nums text-slate-900 sm:mt-2 sm:text-2xl" dir="ltr">
              {formatNumber(data.excellentCount)}
            </p>
          </CardContent>
        </Card>

        <Card className="gap-0 border border-r-4 border-r-blue-500 border-slate-100 bg-white py-0 shadow-sm sm:gap-6 sm:py-6 sm:shadow-lg">
          <CardContent className="p-2.5 sm:p-4">
            <div className="mb-1 flex items-start justify-between gap-2 sm:mb-2">
              <div className="rounded-lg bg-blue-100 p-1.5 sm:p-2">
                <Users className="h-3.5 w-3.5 text-blue-600 sm:h-4 sm:w-4" />
              </div>
            </div>
            <h3 className="text-xs font-semibold text-slate-900 sm:text-sm">جيد فأعلى (70+)</h3>
            <p className="mt-1 text-lg font-bold tabular-nums text-slate-900 sm:mt-2 sm:text-2xl" dir="ltr">
              {formatNumber(data.goodCount + data.excellentCount)}
            </p>
          </CardContent>
        </Card>

        <Card className="col-span-2 gap-0 border border-r-4 border-r-amber-500 border-slate-100 bg-white py-0 shadow-sm sm:col-span-1 sm:gap-6 sm:py-6 sm:shadow-lg">
          <CardContent className="p-2.5 sm:p-4">
            <div className="mb-1 flex items-start justify-between gap-2 sm:mb-2">
              <div className="rounded-lg bg-amber-100 p-1.5 sm:p-2">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-600 sm:h-4 sm:w-4" />
              </div>
            </div>
            <h3 className="text-xs font-semibold text-slate-900 sm:text-sm">يحتاج تحسين (&lt;70)</h3>
            <p className="mt-1 text-lg font-bold tabular-nums text-slate-900 sm:mt-2 sm:text-2xl" dir="ltr">
              {formatNumber(data.needsImprovementCount)}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="gap-0 border-slate-100 bg-white py-0 shadow-sm sm:gap-6 sm:py-6 sm:shadow-lg">
        <CardContent className="space-y-2 px-3 py-2.5 sm:space-y-3 sm:px-4 sm:py-3">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <div className="relative min-w-0 flex-[2]">
              <Search className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="بحث بالاسم، التشكيل، القسم..."
                className="h-9 border-slate-200 pr-9 text-sm"
              />
            </div>
            <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:contents">
              <div className="min-w-0 flex-1">
              <Select value={entity} onValueChange={setEntity}>
                <SelectTrigger className="h-9 w-full border-slate-200 text-sm max-sm:max-w-full max-sm:min-w-0 max-sm:overflow-hidden max-sm:px-2">
                  <SelectValue placeholder="التشكيل" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>كل التشكيلات</SelectItem>
                  {data.entities.map((item) => (
                    <SelectItem key={item} value={item}>
                      {item}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              </div>
              <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-slate-400" dir="ltr">
                {formatNumber(filteredEntries.length)} تدريسي
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm sm:shadow-lg">
        {visibleEntries.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-slate-500 sm:hidden">لا توجد نتائج مطابقة</p>
        ) : (
          <ul className="divide-y divide-slate-100 sm:hidden">
            {visibleEntries.map((entry, index) => {
              const level = getPerformanceLevel(entry.score);
              return (
                <li key={entry.id} className="px-3 py-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/admin/faculty/${entry.id}`}
                      className="min-w-0 text-sm font-medium text-[#2563EB]"
                    >
                      {entry.displayName}
                    </Link>
                    <span className="shrink-0 text-[11px] tabular-nums text-slate-400" dir="ltr">
                      {formatNumber(rowOffset + index + 1)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{entry.entity ?? "—"}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">{entry.academicTitle ?? "—"}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-semibold tabular-nums text-slate-900" dir="ltr">
                      {formatNumber(entry.score)}
                    </span>
                    <Badge variant="outline" className={cn("text-[10px]", level.className)}>
                      {level.label}
                    </Badge>
                    <span className="text-[11px] text-slate-500">
                      بحوث{" "}
                      <span className="tabular-nums" dir="ltr">
                        {formatNumber(entry.researchCount)}
                      </span>
                    </span>
                    <span className="text-[11px] text-slate-500">
                      أنشطة{" "}
                      <span className="tabular-nums" dir="ltr">
                        {formatNumber(entry.activitiesTotal)}
                      </span>
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <div className="hidden overflow-x-auto sm:block">
          <Table className="w-full min-w-[760px] text-xs">
            <TableHeader>
              <TableRow className="bg-[#1e3a8a] hover:bg-[#1e3a8a] border-0">
                <TableHead className="text-white font-semibold text-center px-2 py-2.5 w-[44px]">
                  #
                </TableHead>
                <TableHead className="text-white font-semibold text-right px-3 py-2.5">
                  اسم التدريسي
                </TableHead>
                <TableHead className="text-white font-semibold text-right px-3 py-2.5">
                  التشكيل
                </TableHead>
                <TableHead className="text-white font-semibold text-right px-3 py-2.5">
                  اللقب العلمي
                </TableHead>
                <TableHead className="text-white font-semibold text-center px-3 py-2.5">
                  التقييم
                </TableHead>
                <TableHead className="text-white font-semibold text-center px-3 py-2.5">
                  المستوى
                </TableHead>
                <TableHead className="text-white font-semibold text-center px-3 py-2.5">
                  بحوث
                </TableHead>
                <TableHead className="text-white font-semibold text-center px-3 py-2.5">
                  أنشطة
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleEntries.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-10 text-slate-500">
                    لا توجد نتائج مطابقة
                  </TableCell>
                </TableRow>
              ) : (
                visibleEntries.map((entry, index) => {
                  const level = getPerformanceLevel(entry.score);
                  return (
                    <TableRow key={entry.id} className="hover:bg-slate-50/80 border-slate-100">
                      <TableCell
                        className="text-center text-slate-400 tabular-nums px-2 py-2.5"
                        dir="ltr"
                      >
                        {formatNumber(rowOffset + index + 1)}
                      </TableCell>
                      <TableCell className="px-3 py-2.5">
                        <Link
                          href={`/admin/faculty/${entry.id}`}
                          className="font-medium text-[#2563EB] hover:underline"
                        >
                          {entry.displayName}
                        </Link>
                      </TableCell>
                      <TableCell className="text-slate-600 px-3 py-2.5">
                        {entry.entity ?? "—"}
                      </TableCell>
                      <TableCell className="text-slate-600 px-3 py-2.5 whitespace-nowrap">
                        {entry.academicTitle ?? "—"}
                      </TableCell>
                      <TableCell className="text-center font-semibold text-slate-900 px-3 py-2.5 tabular-nums" dir="ltr">
                        {formatNumber(entry.score)}
                      </TableCell>
                      <TableCell className="text-center px-3 py-2.5">
                        <Badge variant="outline" className={cn("text-[10px]", level.className)}>
                          {level.label}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center text-slate-700 px-3 py-2.5 tabular-nums" dir="ltr">
                        {formatNumber(entry.researchCount)}
                      </TableCell>
                      <TableCell className="text-center text-slate-700 px-3 py-2.5 tabular-nums" dir="ltr">
                        {formatNumber(entry.activitiesTotal)}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>

        {filteredEntries.length > PAGE_SIZE && (
          <EvaluationPaginationBar
            page={page}
            totalCount={filteredEntries.length}
            onPageChange={setPage}
          />
        )}
      </div>
    </div>
  );
}

function EvaluationPaginationBar({
  page,
  totalCount,
  onPageChange,
}: {
  page: number;
  totalCount: number;
  onPageChange: (page: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const rowOffset = (page - 1) * PAGE_SIZE;
  const from = rowOffset + 1;
  const to = Math.min(rowOffset + PAGE_SIZE, totalCount);
  const pageNumbers = getPageNumbers(page, totalPages);

  return (
    <div className="flex flex-col items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/80 px-3 py-2.5 sm:flex-row sm:gap-3 sm:py-3">
      <p className="text-xs text-slate-500">
        عرض{" "}
        <span dir="ltr" className="tabular-nums">
          {formatNumber(from)}–{formatNumber(to)}
        </span>{" "}
        من {formatNumber(totalCount)} تدريسي · {formatNumber(PAGE_SIZE)} لكل صفحة
      </p>
      <div className="flex flex-wrap items-center justify-center gap-1 sm:flex-nowrap sm:justify-start">
        <Button
          variant="outline"
          size="sm"
          className="h-8 px-2 border-slate-200"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronRight className="h-4 w-4" />
          <span className="sr-only">السابق</span>
        </Button>
        {pageNumbers.map((item, index) =>
          item === "ellipsis" ? (
            <span key={`e-${index}`} className="px-1 text-slate-400 text-sm">
              …
            </span>
          ) : (
            <Button
              key={item}
              variant={item === page ? "default" : "outline"}
              size="sm"
              className={cn(
                "h-8 min-w-8 px-2 text-xs",
                item === page
                  ? "bg-[#2563EB] hover:bg-[#1D4ED8] text-white"
                  : "border-slate-200"
              )}
              onClick={() => onPageChange(item)}
            >
              <span dir="ltr" className="tabular-nums">
                {item}
              </span>
            </Button>
          )
        )}
        <Button
          variant="outline"
          size="sm"
          className="h-8 px-2 border-slate-200"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          <ChevronLeft className="h-4 w-4" />
          <span className="sr-only">التالي</span>
        </Button>
      </div>
    </div>
  );
}
