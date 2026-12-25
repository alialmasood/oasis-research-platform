"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Search, Filter, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AdminPageHeader } from "../../_components/AdminPageHeader";
import { FacultyStatsCards } from "./FacultyStatsCards";
import { FacultyShowcaseStrip } from "./FacultyShowcaseStrip";
import { FacultyTable } from "./FacultyTable";
import { FacultyExportButton } from "./FacultyExportButton";
import { FacultyCustomReportButton } from "./FacultyCustomReportButton";
import { FacultyGeneralReportButton } from "./FacultyGeneralReportButton";
import {
  DEGREE_LABELS,
  type FacultyDegreeType,
  type FacultyPageData,
} from "@/lib/admin/facultyTypes";
import { presentDegreeTypes } from "@/lib/admin/facultySearch";
import { buildFacultyListUrl } from "@/lib/admin/facultyListUrl";
import { formatNumber } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";

interface FacultyPageClientProps {
  data: FacultyPageData;
  portalBase?: "/admin" | "/dean";
  readOnly?: boolean;
  lockEntity?: boolean;
}

const ALL = "__all__";

export function FacultyPageClient({
  data,
  portalBase = "/admin",
  readOnly = false,
  lockEntity = false,
}: FacultyPageClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [searchInput, setSearchInput] = useState(data.filters.search);
  const facultyPath = `${portalBase}/faculty`;

  useEffect(() => {
    setSearchInput(data.filters.search);
  }, [data.filters.search]);

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === data.filters.search.trim()) return;

    const timer = setTimeout(() => {
      startTransition(() => {
        router.push(
          buildFacultyListUrl(
            {
              ...data.filters,
              search: trimmed,
              page: 1,
            },
            facultyPath
          )
        );
      });
    }, 400);

    return () => clearTimeout(timer);
  }, [searchInput, data.filters, router, facultyPath]);

  const navigate = (patch: Partial<typeof data.filters> & { page?: number }) => {
    startTransition(() => {
      router.push(buildFacultyListUrl({ ...data.filters, ...patch }, facultyPath));
    });
  };

  const hasActiveFilters =
    data.filters.search.trim() !== "" ||
    !!data.filters.entity ||
    !!data.filters.department ||
    !!data.filters.degree ||
    (data.filters.completion !== "all" && !!data.filters.completion);

  const selectedDegree =
    data.filters.degree in DEGREE_LABELS ? (data.filters.degree as FacultyDegreeType) : null;
  const degreeOptions = presentDegreeTypes([...data.degrees, selectedDegree]);

  const resetFilters = () => {
    setSearchInput("");
    startTransition(() => router.push(facultyPath));
  };

  return (
    <div className={`space-y-4 sm:space-y-6 ${isPending ? "opacity-70 pointer-events-none" : ""}`}>
      <AdminPageHeader title="التدريسيون" description="سجل رسمي لأعضاء هيئة التدريس" />

      <FacultyStatsCards stats={data.stats} />

      <FacultyShowcaseStrip
        items={data.showcase}
        entity={data.filters.entity}
        department={data.filters.department}
      />

      <Card className="gap-0 border-slate-100 bg-white py-0 shadow-sm sm:gap-6 sm:py-6 sm:shadow-sm">
        <CardContent className="px-3 py-2.5 sm:px-4 sm:py-3">
          <div className="grid w-full grid-cols-2 items-stretch gap-2 sm:flex sm:flex-wrap sm:items-center">
            <div className="hidden shrink-0 items-center gap-1.5 pl-1 text-slate-700 sm:flex">
              <Filter className="h-4 w-4 text-primary" />
              <span className="whitespace-nowrap text-sm font-medium">
                البحث والتصفية
              </span>
            </div>

            <div className="relative min-w-0 max-sm:col-span-2 max-sm:w-full max-sm:max-w-none sm:min-w-[160px] sm:max-w-[320px] sm:flex-[2]">
              <Search className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="بحث في كل أعمدة الجدول..."
                className="h-9 pr-9 text-sm border-slate-200 focus:border-primary focus:ring-primary/20"
              />
            </div>

            {!lockEntity ? (
            <div className="min-w-0 max-sm:w-full sm:min-w-[120px] sm:max-w-[220px] sm:flex-1">
              <Select
                value={data.filters.entity || ALL}
                onValueChange={(value) =>
                  navigate({
                    entity: value === ALL ? "" : value,
                    department: "",
                    page: 1,
                  })
                }
              >
                <SelectTrigger className="h-9 w-full border-slate-200 text-sm max-sm:min-w-0 max-sm:max-w-full max-sm:overflow-hidden max-sm:px-2">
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
            </div>
            ) : null}

            <div className="min-w-0 max-sm:w-full sm:min-w-[110px] sm:max-w-[200px] sm:flex-1">
              <Select
                value={data.filters.department || ALL}
                onValueChange={(value) =>
                  navigate({ department: value === ALL ? "" : value, page: 1 })
                }
              >
                <SelectTrigger className="h-9 w-full border-slate-200 text-sm max-sm:min-w-0 max-sm:max-w-full max-sm:overflow-hidden max-sm:px-2">
                  <SelectValue placeholder="القسم" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>كل الأقسام</SelectItem>
                  {data.departments.map((department) => (
                    <SelectItem key={department} value={department}>
                      {department}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="min-w-0 max-sm:w-full sm:min-w-[110px] sm:max-w-[130px] sm:flex-1">
              <Select
                value={data.filters.degree || ALL}
                onValueChange={(value) =>
                  navigate({ degree: value === ALL ? "" : value, page: 1 })
                }
              >
                <SelectTrigger className="h-9 w-full border-slate-200 text-sm max-sm:min-w-0 max-sm:max-w-full max-sm:overflow-hidden max-sm:px-2">
                  <SelectValue placeholder="أعلى شهادة" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>كل الشهادات</SelectItem>
                  {degreeOptions.map((key) => (
                    <SelectItem key={key} value={key}>
                      {DEGREE_LABELS[key]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="min-w-0 max-sm:w-full sm:min-w-[110px] sm:max-w-[130px] sm:flex-1">
              <Select
                value={data.filters.completion || "all"}
                onValueChange={(value) => navigate({ completion: value, page: 1 })}
              >
                <SelectTrigger className="h-9 w-full border-slate-200 text-sm max-sm:min-w-0 max-sm:max-w-full max-sm:overflow-hidden max-sm:px-2">
                  <SelectValue placeholder="اكتمال الملف" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">الكل</SelectItem>
                  <SelectItem value="complete">مكتمل 100%</SelectItem>
                  <SelectItem value="incomplete">غير مكتمل</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center justify-between gap-2 max-sm:col-span-2 sm:contents">
            {hasActiveFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={resetFilters}
                className="h-9 shrink-0 px-2 text-slate-500 hover:text-slate-800"
              >
                <X className="ml-1 h-4 w-4" />
                <span className="whitespace-nowrap">مسح</span>
              </Button>
            )}

            <span className="shrink-0 whitespace-nowrap text-xs text-slate-500">
              {formatNumber(data.pagination.totalCount)} نتيجة
            </span>
            <div className="flex flex-wrap items-center justify-end gap-2 sm:ms-auto">
              {!readOnly ? (
                <>
                  <FacultyGeneralReportButton />
                  <FacultyCustomReportButton filters={data.filters} />
                  <FacultyExportButton filters={data.filters} />
                </>
              ) : null}
            </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <FacultyTable
        faculty={data.faculty}
        rowOffset={data.pagination.rowOffset}
        pagination={data.pagination}
        filters={data.filters}
        portalBase={portalBase}
        readOnly={readOnly}
      />
    </div>
  );
}
