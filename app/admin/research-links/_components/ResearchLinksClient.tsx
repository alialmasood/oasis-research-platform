"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Filter, Link2, Search, X } from "lucide-react";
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
import { cn, formatNumber } from "@/lib/utils";
import { buildResearchLinksUrl } from "@/lib/admin/researchLinksUrl";
import {
  ESSENTIAL_LINK_KEYS,
  ESSENTIAL_LINK_META,
  type ResearchLinksPageData,
  type ResearchLinksRow,
} from "@/lib/admin/researchLinksShared";
import { ResearchLinkActions } from "./ResearchLinkActions";
import { ResearchLinksExportButton } from "./ResearchLinksExportButton";
import { ResearchLinksScholarExportButton } from "./ResearchLinksScholarExportButton";

const ALL = "__all__";

function CompletenessBadge({ row }: { row: ResearchLinksRow }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium",
        row.complete
          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
          : "border-amber-200 bg-amber-50 text-amber-800"
      )}
    >
      {row.complete ? <CheckCircle2 className="h-3.5 w-3.5" /> : null}
      {row.complete ? "مكتملة" : `${formatNumber(row.essentialCount)} / 5`}
    </span>
  );
}

function SecondaryLinks({
  row,
  layout = "chip",
}: {
  row: ResearchLinksRow;
  layout?: "chip" | "row";
}) {
  if (row.secondary.length === 0) {
    return <span className="text-xs text-slate-400">لا توجد</span>;
  }
  return (
    <div className={layout === "row" ? "grid gap-1.5" : "flex flex-wrap gap-1"}>
      {row.secondary.map((item) => (
        <ResearchLinkActions
          key={`${row.id}-${item.key}`}
          item={item}
          label={item.label}
          compact
          layout={layout}
        />
      ))}
    </div>
  );
}

export function ResearchLinksClient({
  data,
  portalBase = "/admin",
  lockEntity = false,
}: {
  data: ResearchLinksPageData;
  portalBase?: "/admin" | "/dean";
  lockEntity?: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [draft, setDraft] = useState({ value: data.filters.search, base: data.filters.search });
  const searchInput = draft.base === data.filters.search ? draft.value : data.filters.search;
  const { filters, stats, rows, pagination } = data;

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === data.filters.search.trim()) return;
    const timer = setTimeout(() => {
      startTransition(() => {
        router.push(buildResearchLinksUrl({ ...data.filters, search: trimmed, page: 1 }, portalBase));
      });
    }, 400);
    return () => clearTimeout(timer);
  }, [searchInput, data.filters, router, portalBase]);

  const navigate = (patch: Partial<typeof filters> & { page?: number }) => {
    startTransition(() => {
      router.push(buildResearchLinksUrl({ ...filters, ...patch }, portalBase));
    });
  };

  const hasActiveFilters =
    filters.search.trim() !== "" || (!lockEntity && !!filters.entity) || !!filters.department || filters.coverage !== "all";

  const scopeLabel = filters.department
    ? `${filters.entity} · ${filters.department}`
    : filters.entity || "الجامعة";

  const completePercent =
    stats.researchers === 0 ? 0 : Math.round((stats.complete / stats.researchers) * 100);

  return (
    <div className={`space-y-4 sm:space-y-5 md:space-y-6 ${isPending ? "pointer-events-none opacity-70" : ""}`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="sm:hidden">
          <AdminPageHeader title="الروابط البحثية" />
          <p className="mt-1 text-sm leading-relaxed text-slate-500">
            {lockEntity
              ? "اكتمال الروابط الأساسية لكل باحث داخل التشكيل"
              : "اكتمال الروابط الأساسية لكل باحث"}
          </p>
        </div>
        <div className="hidden sm:block">
          <AdminPageHeader
            title="الروابط البحثية"
            description="اكتمال الروابط الأساسية لكل باحث: Scopus وORCID وGoogle Scholar وResearchGate وWeb of Science"
          />
        </div>
        <div className="flex flex-wrap gap-2 max-sm:self-start">
          <ResearchLinksExportButton rows={data.exportRows} />
          {portalBase === "/admin" ? (
            <ResearchLinksScholarExportButton rows={data.exportRows} />
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        {[
          { label: "الباحثون", value: stats.researchers },
          { label: "روابط مكتملة", value: stats.complete },
          { label: "روابط غير مكتملة", value: stats.incomplete },
          {
            label: "تشكيلات مكتملة",
            phoneLabel: lockEntity ? "اكتمال التشكيل" : "تشكيلات مكتملة",
            value: stats.completeFormations,
            phoneValue: lockEntity ? completePercent : stats.completeFormations,
            phoneSuffix: lockEntity ? "٪" : "",
          },
        ].map((card) => (
          <div key={card.label} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm sm:px-4 sm:py-3">
            <p className="text-xs text-slate-500">
              <span className="sm:hidden">{card.phoneLabel ?? card.label}</span>
              <span className="hidden sm:inline">{card.label}</span>
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">
              <span className="sm:hidden">
                {formatNumber(card.phoneValue ?? card.value)}
                {card.phoneSuffix ?? ""}
              </span>
              <span className="hidden sm:inline">{formatNumber(card.value)}</span>
            </p>
          </div>
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <section className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-4">
          <div className="flex items-center gap-2 text-slate-800">
            <Link2 className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold">
              <span className="sm:hidden">تغطية الروابط الأساسية</span>
              <span className="hidden sm:inline">تغطية الروابط الأساسية في {scopeLabel}</span>
            </h2>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-500">
            نسبة الاكتمال {formatNumber(completePercent)}٪ · بلا أي رابط أساسي{" "}
            {formatNumber(stats.withNoEssential)} · لديهم روابط إضافية {formatNumber(stats.withSecondary)}
          </p>
          <dl className="mt-3 space-y-2">
            {ESSENTIAL_LINK_KEYS.map((key) => {
              const count = stats.essentialCoverage[key];
              const percent = stats.researchers === 0 ? 0 : Math.round((count / stats.researchers) * 100);
              return (
                <div key={key}>
                  <div className="flex items-center justify-between text-xs">
                    <dt className="text-slate-600">{ESSENTIAL_LINK_META[key].label}</dt>
                    <dd className="tabular-nums text-slate-800">
                      {formatNumber(count)} · {formatNumber(percent)}٪
                    </dd>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
                  </div>
                </div>
              );
            })}
          </dl>
        </section>

        <section
          className={cn(
            "rounded-xl border border-slate-200 bg-white p-4 shadow-sm",
            lockEntity && "max-sm:hidden"
          )}
        >
          <h2 className="text-sm font-semibold text-slate-800">التشكيلات الأعلى روابط</h2>
          <p className="mt-1 text-xs text-slate-500">حسب مجموع الروابط الأساسية لدى باحثي التشكيل</p>
          {stats.topFormations.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">لا توجد تشكيلات ضمن هذا النطاق.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {stats.topFormations.map((item) => (
                <li key={item.entity} className="flex items-start justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">{item.entity}</p>
                    <p className="text-xs text-slate-500">
                      مكتمل {formatNumber(item.complete)} من {formatNumber(item.researchers)}
                    </p>
                  </div>
                  <p className="shrink-0 tabular-nums font-semibold text-navy">
                    {formatNumber(item.essentialLinks)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          className={cn(
            "rounded-xl border border-slate-200 bg-white p-4 shadow-sm",
            lockEntity && "max-sm:hidden"
          )}
        >
          <h2 className="text-sm font-semibold text-slate-800">التشكيلات الأقل اكتمالاً</h2>
          <p className="mt-1 text-xs text-slate-500">
            التشكيل يُعد مكتملاً إذا اكتملت روابط جميع باحثيه · {formatNumber(stats.formations)} تشكيل
          </p>
          {stats.weakFormations.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">لا توجد تشكيلات ضمن هذا النطاق.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {stats.weakFormations.map((item) => (
                <li key={item.entity} className="flex items-start justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">{item.entity}</p>
                    <p className="text-xs text-slate-500">
                      غير مكتمل {formatNumber(item.incomplete)} من {formatNumber(item.researchers)}
                    </p>
                  </div>
                  <p className="shrink-0 tabular-nums font-semibold text-amber-800">
                    {formatNumber(item.completePercent)}٪
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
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
              onChange={(event) => setDraft({ value: event.target.value, base: data.filters.search })}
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
            <SelectTrigger className="h-9 w-full sm:w-[180px]">
              <SelectValue placeholder="الاكتمال" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الحالات</SelectItem>
              <SelectItem value="complete">مكتملة</SelectItem>
              <SelectItem value="incomplete">غير مكتملة</SelectItem>
              <SelectItem value="none">بلا روابط أساسية</SelectItem>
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
                    <Link href={`${portalBase}/faculty/${row.id}`} className="text-sm font-semibold text-slate-900">
                      {row.name}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {row.entity || "بدون تشكيل"}
                      {row.department ? ` · ${row.department}` : ""}
                    </p>
                  </div>
                  <CompletenessBadge row={row} />
                </div>
                <div className="grid gap-1.5">
                  {ESSENTIAL_LINK_KEYS.map((key) => (
                    <ResearchLinkActions
                      key={key}
                      item={row.essential[key]}
                      label={ESSENTIAL_LINK_META[key].label}
                      compact
                      layout="row"
                    />
                  ))}
                </div>
                <div>
                  <p className="mb-1.5 text-[11px] font-medium text-slate-500">روابط إضافية</p>
                  <SecondaryLinks row={row} layout="row" />
                </div>
              </li>
            ))}
          </ul>

          <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm sm:block">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-navy hover:bg-navy">
                    <TableHead className="text-right text-white">الباحث</TableHead>
                    <TableHead className="text-right text-white">التشكيل</TableHead>
                    <TableHead className="text-right text-white">القسم / الفرع</TableHead>
                    {ESSENTIAL_LINK_KEYS.map((key) => (
                      <TableHead key={key} className="text-center text-white">
                        {ESSENTIAL_LINK_META[key].shortLabel}
                      </TableHead>
                    ))}
                    <TableHead className="text-right text-white">روابط إضافية</TableHead>
                    <TableHead className="text-center text-white">الحالة</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row, index) => (
                    <TableRow key={row.id} className={index % 2 === 0 ? "bg-white" : "bg-slate-50/60"}>
                      <TableCell>
                        <Link href={`${portalBase}/faculty/${row.id}`} className="font-medium text-slate-900 hover:text-primary">
                          {row.name}
                        </Link>
                        <p className="text-xs text-slate-500">{row.academicTitle || "بدون لقب"}</p>
                      </TableCell>
                      <TableCell className="text-slate-700">{row.entity || "—"}</TableCell>
                      <TableCell className="text-slate-700">{row.department || "—"}</TableCell>
                      {ESSENTIAL_LINK_KEYS.map((key) => (
                        <TableCell key={key} className="text-center">
                          <ResearchLinkActions
                            item={row.essential[key]}
                            label={ESSENTIAL_LINK_META[key].shortLabel}
                            compact
                          />
                        </TableCell>
                      ))}
                      <TableCell>
                        <SecondaryLinks row={row} />
                      </TableCell>
                      <TableCell className="text-center">
                        <CompletenessBadge row={row} />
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
