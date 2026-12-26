"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AdminPageHeader } from "../../_components/AdminPageHeader";
import { EntitiesReportButton } from "./EntitiesReportButton";
import {
  EntityUnitOverviewDialog,
  type EntityUnitTarget,
} from "./EntityUnitOverviewDialog";
import { cn, formatNumber } from "@/lib/utils";
import {
  Building2,
  Eye,
  GitBranch,
  Network,
  School,
  Search,
  Settings2,
  type LucideIcon,
} from "lucide-react";

export type EntityGroupView = {
  name: string;
  departments: string[];
  branches: string[];
  researcherCounts?: Record<string, number>;
};

export type EntitiesPageData = {
  structure: {
    colleges: number;
    centers: number;
    departments: number;
    branches: number;
  };
  colleges: EntityGroupView[];
  centers: EntityGroupView[];
  others: string[];
};

type OrgKind = "college" | "center";

const ORG_COPY: Record<
  OrgKind,
  {
    kindLabel: string;
    unitTitle: string;
    emptyMessage: string;
    searchPlaceholder: string;
    emptySearch: string;
    listTitle: string;
    accentBar: string;
    badge: string;
    listActive: string;
    panelHeader: string;
    panelBorder: string;
  }
> = {
  college: {
    kindLabel: "كلية",
    unitTitle: "الأقسام الأكاديمية",
    emptyMessage: "لا توجد أقسام أو فروع مسجّلة لهذه الكلية.",
    searchPlaceholder: "ابحث باسم الكلية أو القسم أو الفرع...",
    emptySearch: "لا توجد كليات مطابقة للبحث.",
    listTitle: "قائمة الكليات",
    accentBar: "bg-blue-600",
    badge: "bg-blue-100 text-blue-800 ring-blue-200",
    listActive: "bg-blue-50 border-slate-200",
    panelHeader: "bg-blue-50/70 border-blue-100",
    panelBorder: "border-blue-200",
  },
  center: {
    kindLabel: "مركز",
    unitTitle: "الأقسام والوحدات",
    emptyMessage: "لا توجد وحدات تنظيمية فرعية مسجّلة لهذا المركز.",
    searchPlaceholder: "ابحث باسم المركز أو القسم أو الفرع...",
    emptySearch: "لا توجد مراكز مطابقة للبحث.",
    listTitle: "قائمة المراكز",
    accentBar: "bg-indigo-600",
    badge: "bg-indigo-100 text-indigo-800 ring-indigo-200",
    listActive: "bg-indigo-50 border-slate-200",
    panelHeader: "bg-indigo-50/70 border-indigo-100",
    panelBorder: "border-indigo-200",
  },
};

function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  accent,
}: {
  label: string;
  value: number;
  hint: string;
  icon: LucideIcon;
  accent: string;
}) {
  return (
    <div
      className={cn(
        "min-h-[100px] rounded-xl border border-slate-100 bg-white shadow-sm px-4 py-3.5",
        accent
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500">{label}</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900 leading-none">
            {formatNumber(value)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 truncate">{hint}</p>
        </div>
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-primary">
          <Icon className="h-4 w-4" aria-hidden />
        </div>
      </div>
    </div>
  );
}

function UnitCard({
  index,
  name,
  tone = "dept",
  researchers,
  onView,
}: {
  index: number;
  name: string;
  tone?: "dept" | "branch";
  researchers?: number;
  onView: () => void;
}) {
  return (
    <div
      className={cn(
        "flex items-start gap-2.5 rounded-xl border px-3 py-3 transition-colors",
        tone === "dept"
          ? "border-sky-200 bg-sky-50/60 hover:bg-sky-50"
          : "border-teal-200 bg-teal-50/60 hover:bg-teal-50"
      )}
    >
      <span
        className={cn(
          "inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-md px-1.5 text-xs font-bold tabular-nums ring-1",
          tone === "dept"
            ? "bg-sky-600 text-white ring-sky-600/20"
            : "bg-teal-600 text-white ring-teal-600/20"
        )}
      >
        {formatNumber(index)}
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="text-[13px] font-medium leading-snug text-slate-900">{name}</p>
        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
          <p
            className={cn(
              "text-xs font-semibold tracking-[0.04em]",
              tone === "dept" ? "text-sky-700" : "text-teal-700"
            )}
          >
            {tone === "dept" ? "قسم" : "فرع"}
          </p>
          {typeof researchers === "number" ? (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ring-1",
                tone === "dept"
                  ? "bg-white text-sky-800 ring-sky-200"
                  : "bg-white text-teal-800 ring-teal-200"
              )}
            >
              <span className="tabular-nums">{formatNumber(researchers)}</span>
              باحث
            </span>
          ) : null}
        </div>
      </div>
      <button
        type="button"
        onClick={onView}
        title={`عرض ${tone === "dept" ? "القسم" : "الفرع"}`}
        aria-label={`عرض ${name}`}
        className={cn(
          "mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border bg-white transition-colors",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30",
          tone === "dept"
            ? "border-sky-200 text-sky-700 hover:bg-sky-100"
            : "border-teal-200 text-teal-700 hover:bg-teal-100"
        )}
      >
        <Eye className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}

function EntityDetailPanel({
  entity,
  kind,
  portalBase = "/admin",
}: {
  entity: EntityGroupView;
  kind: OrgKind;
  portalBase?: "/admin" | "/dean";
}) {
  const copy = ORG_COPY[kind];
  const deptCount = entity.departments.length;
  const branchCount = entity.branches.length;
  const isEmpty = deptCount === 0 && branchCount === 0;
  const [unitTarget, setUnitTarget] = useState<EntityUnitTarget | null>(null);
  const [unitOpen, setUnitOpen] = useState(false);

  const openUnit = (unitName: string, unitKind: "department" | "branch") => {
    setUnitTarget({
      entity: entity.name,
      unitName,
      unitKind,
    });
    setUnitOpen(true);
  };

  return (
    <>
    <div
      className={cn(
        "relative flex h-full min-h-[22rem] flex-col overflow-hidden rounded-xl border bg-white",
        copy.panelBorder
      )}
    >
      <div className={cn("border-b px-4 py-3.5 md:ps-6 md:px-5", copy.panelHeader)}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <span
              className={cn(
                "inline-flex rounded-md px-2 py-0.5 text-xs font-semibold ring-1",
                copy.badge
              )}
            >
              {copy.kindLabel}
            </span>
            <h3 className="text-[15px] md:text-base font-semibold text-slate-900 leading-snug">
              {entity.name}
            </h3>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-xs text-sky-800">
              <Network className="h-3.5 w-3.5 text-sky-600" aria-hidden />
              <span className="tabular-nums font-semibold">
                {formatNumber(deptCount)}
              </span>
              <span>أقسام</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-xs text-teal-800">
              <GitBranch className="h-3.5 w-3.5 text-teal-600" aria-hidden />
              <span className="tabular-nums font-semibold">
                {formatNumber(branchCount)}
              </span>
              <span>فروع</span>
            </span>
          </div>
        </div>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 md:ps-6 md:px-5 md:py-5">
        {isEmpty ? (
          <div className="flex h-full min-h-[12rem] items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 text-center text-sm text-slate-500">
            {copy.emptyMessage}
          </div>
        ) : (
          <>
            {deptCount > 0 ? (
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2 rounded-lg bg-sky-50 px-3 py-2 border border-sky-100">
                  <h4 className="flex items-center gap-2 text-[13px] font-semibold text-sky-900">
                    <span className="h-2 w-2 rounded-full bg-sky-500" aria-hidden />
                    {copy.unitTitle}
                  </h4>
                  <span className="text-xs tabular-nums font-semibold text-sky-700">
                    {formatNumber(deptCount)}
                  </span>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {entity.departments.map((dept, index) => (
                    <UnitCard
                      key={dept}
                      index={index + 1}
                      name={dept}
                      tone="dept"
                      researchers={entity.researcherCounts?.[dept]}
                      onView={() => openUnit(dept, "department")}
                    />
                  ))}
                </div>
              </section>
            ) : null}

            {branchCount > 0 ? (
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2 rounded-lg bg-teal-50 px-3 py-2 border border-teal-100">
                  <h4 className="flex items-center gap-2 text-[13px] font-semibold text-teal-900">
                    <span className="h-2 w-2 rounded-full bg-teal-500" aria-hidden />
                    الفروع
                  </h4>
                  <span className="text-xs tabular-nums font-semibold text-teal-700">
                    {formatNumber(branchCount)}
                  </span>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {entity.branches.map((branch, index) => (
                    <UnitCard
                      key={branch}
                      index={index + 1}
                      name={branch}
                      tone="branch"
                      researchers={entity.researcherCounts?.[branch]}
                      onView={() => openUnit(branch, "branch")}
                    />
                  ))}
                </div>
              </section>
            ) : null}
          </>
        )}
      </div>
    </div>

    <EntityUnitOverviewDialog
      target={unitTarget}
      open={unitOpen}
      onOpenChange={setUnitOpen}
      portalBase={portalBase}
    />
    </>
  );
}

function EntityPanel({
  groups,
  variant,
  portalBase = "/admin",
}: {
  groups: EntityGroupView[];
  variant: OrgKind;
  portalBase?: "/admin" | "/dean";
}) {
  const copy = ORG_COPY[variant];
  const [query, setQuery] = useState("");
  const [selectedName, setSelectedName] = useState<string | null>(
    groups[0]?.name ?? null
  );

  const filtered = useMemo(() => {
    const q = query.trim();
    if (!q) return groups;
    return groups.filter((group) => {
      const hay = [group.name, ...group.departments, ...group.branches].join(" ");
      return hay.includes(q);
    });
  }, [groups, query]);

  useEffect(() => {
    if (filtered.length === 0) {
      setSelectedName(null);
      return;
    }
    if (!selectedName || !filtered.some((g) => g.name === selectedName)) {
      setSelectedName(filtered[0]?.name ?? null);
    }
  }, [filtered, selectedName]);

  const selected =
    filtered.find((group) => group.name === selectedName) ?? filtered[0] ?? null;

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search
          className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
          aria-hidden
        />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={copy.searchPlaceholder}
          className="h-10 rounded-xl border-slate-200 bg-white pr-9 text-sm shadow-none focus-visible:ring-primary/25"
        />
      </div>

      <p className="text-xs text-slate-500">
        <span className="tabular-nums font-medium text-slate-600">
          {formatNumber(filtered.length)}
        </span>{" "}
        {filtered.length === 1 ? "نتيجة" : "نتائج"}
        {query.trim() ? (
          <>
            {" "}
            من أصل{" "}
            <span className="tabular-nums">{formatNumber(groups.length)}</span>
          </>
        ) : null}
        <span className="hidden md:inline">
          {" "}
          — اختر تشكيلاً من القائمة لعرض أقسامه وفروعه
        </span>
      </p>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-10 text-center text-sm text-slate-500">
          {copy.emptySearch}
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-12 lg:gap-4 lg:items-start">
          {/* قائمة التشكيلات */}
          <aside className="lg:col-span-4 xl:col-span-3">
            <div
              className={cn(
                "overflow-hidden rounded-xl border bg-white",
                copy.panelBorder
              )}
            >
              <div
                className={cn(
                  "flex items-center gap-2 border-b px-3.5 py-2.5",
                  copy.panelHeader
                )}
              >
                <span
                  className={cn("h-2.5 w-2.5 rounded-full", copy.accentBar)}
                  aria-hidden
                />
                <p className="text-[12px] font-semibold text-slate-800">
                  {copy.listTitle}
                </p>
              </div>
              <ul className="max-h-[28rem] overflow-y-auto divide-y divide-slate-100">
                {filtered.map((group) => {
                  const active = selected?.name === group.name;
                  return (
                    <li key={group.name}>
                      <button
                        type="button"
                        onClick={() => setSelectedName(group.name)}
                        className={cn(
                          "flex w-full items-start gap-2.5 px-3.5 py-3 text-right transition-colors ",
                          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/30",
                          active
                            ? copy.listActive
                            : "border-r-transparent hover:bg-slate-50"
                        )}
                      >
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <p
                            className={cn(
                              "text-[13px] leading-snug line-clamp-2",
                              active
                                ? "font-semibold text-slate-900"
                                : "font-medium text-slate-800"
                            )}
                          >
                            {group.name}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 rounded-md bg-sky-50 px-1.5 py-0.5 text-xs font-medium text-sky-700 ring-1 ring-sky-100">
                              <span className="tabular-nums font-semibold">
                                {formatNumber(group.departments.length)}
                              </span>
                              أقسام
                            </span>
                            {group.branches.length > 0 ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-teal-50 px-1.5 py-0.5 text-xs font-medium text-teal-700 ring-1 ring-teal-100">
                                <span className="tabular-nums font-semibold">
                                  {formatNumber(group.branches.length)}
                                </span>
                                فروع
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </aside>

          {/* تفاصيل الأقسام */}
          <div className="lg:col-span-8 xl:col-span-9">
            {selected ? (
              <EntityDetailPanel entity={selected} kind={variant} portalBase={portalBase} />
            ) : (
              <div className="flex min-h-[22rem] items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 text-sm text-slate-500">
                اختر تشكيلاً لعرض أقسامه
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function EntitiesPageClient({
  data,
  readOnly = false,
  title = "التشكيلات",
  description = "الهيكل التنظيمي للكليات والمراكز والوحدات التابعة لجامعة البصرة",
  portalBase = "/admin",
  singleFormation = false,
}: {
  data: EntitiesPageData;
  readOnly?: boolean;
  title?: string;
  description?: string;
  portalBase?: "/admin" | "/dean";
  singleFormation?: boolean;
}) {
  const { structure, colleges, centers, others } = data;
  const formation = colleges[0] ?? centers[0] ?? null;
  const formationKind: OrgKind = colleges.length > 0 ? "college" : "center";

  return (
    <div className="space-y-5 md:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <AdminPageHeader
          title={title}
          description={description}
        />
        <div className="flex flex-wrap items-start gap-2">
          {!readOnly ? (
          <Button asChild variant="outline" className="h-9 rounded-lg">
            <Link href="/admin/entities/manage">
              <Settings2 className="h-4 w-4" />
              إدارة التشكيلات
            </Link>
          </Button>
          ) : null}
          {!readOnly ? <EntitiesReportButton /> : null}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="الكليات"
          value={structure.colleges}
          hint="تبدأ باسم كلية"
          icon={School}
          accent="border-slate-200"
        />
        <StatCard
          label="المراكز"
          value={structure.centers}
          hint="تبدأ باسم مركز"
          icon={Building2}
          accent="border-slate-200"
        />
        <StatCard
          label="الأقسام"
          value={structure.departments}
          hint="تحت الكليات والمراكز"
          icon={Network}
          accent="border-slate-200"
        />
        <StatCard
          label="الفروع"
          value={structure.branches}
          hint="تحت الكليات والمراكز"
          icon={GitBranch}
          accent="border-slate-200"
        />
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 bg-gradient-to-l from-slate-50 to-white px-4 py-3.5 sm:px-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-semibold text-slate-900">
                {singleFormation ? "الهيكل التنظيمي للتشكيل" : "دليل التشكيلات"}
              </h2>
              <p className="mt-0.5 text-[12px] leading-relaxed text-slate-500">
                {singleFormation
                  ? formation
                    ? `الأقسام والفروع التابعة لـ ${formation.name}`
                    : "الأقسام والفروع التابعة لهذا التشكيل"
                  : "استعرض الهيكل التنظيمي والوحدات التابعة"}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {singleFormation ? null : (
                <>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800 ring-1 ring-blue-100">
                    <span className="h-1.5 w-1.5 rounded-full bg-blue-600" aria-hidden />
                    كلية
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-800 ring-1 ring-indigo-100">
                    <span className="h-1.5 w-1.5 rounded-full bg-indigo-600" aria-hidden />
                    مركز
                  </span>
                </>
              )}
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-800 ring-1 ring-sky-100">
                <span className="h-1.5 w-1.5 rounded-full bg-sky-500" aria-hidden />
                قسم
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 ring-1 ring-teal-100">
                <span className="h-1.5 w-1.5 rounded-full bg-teal-500" aria-hidden />
                فرع
              </span>
            </div>
          </div>
        </div>

        <div className="px-4 py-4 sm:px-5 sm:py-5">
          {singleFormation ? (
            formation ? (
              <EntityDetailPanel entity={formation} kind={formationKind} portalBase={portalBase} />
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-10 text-center text-sm text-slate-500">
                لا توجد وحدات تنظيمية مسجّلة لهذا التشكيل.
              </div>
            )
          ) : (
          <Tabs defaultValue={colleges.length > 0 ? "colleges" : centers.length > 0 ? "centers" : "others"} className="gap-4">
            <TabsList className="grid h-auto w-full grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
              <TabsTrigger
                value="colleges"
                className={cn(
                  "rounded-lg px-2 py-2 text-xs font-medium text-slate-500 shadow-none sm:text-sm",
                  "data-[state=active]:bg-blue-600 data-[state=active]:font-semibold data-[state=active]:text-white",
                  "data-[state=active]:shadow-sm"
                )}
              >
                الكليات ({formatNumber(colleges.length)})
              </TabsTrigger>
              <TabsTrigger
                value="centers"
                className={cn(
                  "rounded-lg px-2 py-2 text-xs font-medium text-slate-500 shadow-none sm:text-sm",
                  "data-[state=active]:bg-indigo-600 data-[state=active]:font-semibold data-[state=active]:text-white",
                  "data-[state=active]:shadow-sm"
                )}
              >
                المراكز ({formatNumber(centers.length)})
              </TabsTrigger>
              <TabsTrigger
                value="others"
                className={cn(
                  "rounded-lg px-2 py-2 text-xs font-medium text-slate-500 shadow-none sm:text-sm",
                  "data-[state=active]:bg-amber-600 data-[state=active]:font-semibold data-[state=active]:text-white",
                  "data-[state=active]:shadow-sm"
                )}
              >
                أخرى ({formatNumber(others.length)})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="colleges" className="mt-0 outline-none">
              <EntityPanel groups={colleges} variant="college" portalBase={portalBase} />
            </TabsContent>

            <TabsContent value="centers" className="mt-0 outline-none">
              <EntityPanel groups={centers} variant="center" portalBase={portalBase} />
            </TabsContent>

            <TabsContent value="others" className="mt-0 outline-none">
              {others.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-10 text-center text-sm text-slate-500">
                  لا توجد تشكيلات أخرى.
                </div>
              ) : (
                <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                  {others.map((name, index) => (
                    <div
                      key={name}
                      className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/50 px-3.5 py-3"
                    >
                      <span className="inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-md bg-amber-600 px-1.5 text-xs font-bold tabular-nums text-white">
                        {formatNumber(index + 1)}
                      </span>
                      <div className="min-w-0 pt-0.5">
                        <p className="text-[13px] font-medium leading-snug text-slate-900">
                          {name}
                        </p>
                        <p className="mt-0.5 text-xs font-semibold text-amber-700">
                          تشكيل آخر
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>
          )}
        </div>
      </section>
    </div>
  );
}
