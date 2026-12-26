import Link from "next/link";
import { requireDeanPage } from "@/lib/auth/pageGuards";
import { prisma } from "@/lib/db";
import { FACULTY_BASE_WHERE, getFacultyStats } from "@/lib/admin/facultyRepo";
import { getAdminResearchPageData } from "@/lib/admin/researchRepo";
import { loadResearchIndicatorsOverview } from "@/lib/admin/researchIndicators";
import { loadResearchLinksOverview } from "@/lib/admin/researchLinks";
import { parseResearchListFilters } from "@/lib/admin/researchListUrl";
import { loadUniversityCatalog } from "@/lib/universityCatalog";
import {
  ESSENTIAL_LINK_KEYS,
  ESSENTIAL_LINK_META,
} from "@/lib/admin/researchLinksShared";
import { DeanDashboardCharts } from "./_components/DeanDashboardCharts";
import { cn, formatNumber } from "@/lib/utils";
import {
  BarChart3,
  BookOpen,
  Building2,
  GraduationCap,
  Link2,
  type LucideIcon,
} from "lucide-react";

function StatTile({
  label,
  value,
  hint,
}: {
  label: string;
  value: number;
  hint?: string;
}) {
  return (
    <div className="rounded-xl border border-white/80 bg-white px-3 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:px-3.5 sm:py-3">
      <p className="text-[11px] font-medium leading-snug text-slate-500 sm:text-xs">{label}</p>
      <p className="mt-1 text-lg font-bold tabular-nums text-navy sm:mt-1.5 sm:text-xl">{formatNumber(value)}</p>
      {hint ? <p className="mt-1 text-[11px] leading-snug text-slate-400">{hint}</p> : null}
    </div>
  );
}

function SectionCard({
  href,
  title,
  description,
  phoneDescription,
  icon: Icon,
  tone,
  headerTone,
  gridClassName,
  children,
}: {
  href: string;
  title: string;
  description: string;
  phoneDescription?: string;
  icon: LucideIcon;
  tone: string;
  headerTone: string;
  gridClassName: string;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-sm">
      <div className={cn("border-b px-3.5 py-3 sm:px-5 sm:py-4", headerTone)}>
        <div className="flex items-start justify-between gap-3 sm:flex-wrap">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <div className={cn("rounded-xl p-2 shadow-sm", tone)}>
                <Icon className="h-4 w-4" />
              </div>
              <h2 className="text-base font-semibold text-navy">{title}</h2>
            </div>
            <p className="mt-1.5 hidden text-xs leading-relaxed text-slate-500 sm:block">{description}</p>
          </div>
          <Link
            href={href}
            className="shrink-0 rounded-lg bg-white/90 px-3 py-1.5 text-xs font-medium text-primary shadow-sm ring-1 ring-slate-200/80 transition-colors hover:bg-white hover:text-blue-700"
          >
            عرض التفاصيل
          </Link>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-500 sm:hidden">
          {phoneDescription ?? description}
        </p>
      </div>
      <div
        className={cn(
          "grid grid-cols-2 gap-2 bg-slate-50/70 p-3 sm:gap-2.5 sm:p-5 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2",
          gridClassName
        )}
      >
        {children}
      </div>
    </section>
  );
}

export default async function DeanDashboardPage() {
  const manager = await requireDeanPage();
  const emptyResearchFilters = parseResearchListFilters({}, "overview");

  const [faculty, research, indicators, links, catalog, facultyByDepartmentRows] = await Promise.all([
    getFacultyStats(manager.entity),
    getAdminResearchPageData(emptyResearchFilters, manager.entity),
    loadResearchIndicatorsOverview(manager.entity),
    loadResearchLinksOverview(manager.entity),
    loadUniversityCatalog(),
    prisma.user.groupBy({
      by: ["department"],
      where: { AND: [FACULTY_BASE_WHERE, { entity: manager.entity }] },
      _count: { _all: true },
    }),
  ]);

  const entity = catalog.entities.find((item) => item.name === manager.entity);
  const departmentsCount = entity?.units.filter((unit) => unit.kind === "department").length ?? 0;
  const branchesCount = entity?.units.filter((unit) => unit.kind === "branch").length ?? 0;
  const scopus = indicators.sources.find((source) => source.source === "scopus");
  const orcid = indicators.sources.find((source) => source.source === "orcid");
  const scholar = indicators.sources.find((source) => source.source === "scholar");
  const facultyByDepartment = facultyByDepartmentRows
    .map((row) => ({
      name: row.department?.trim() || "غير محدد",
      value: row._count._all,
    }))
    .sort((a, b) => b.value - a.value);

  const summary = [
    {
      href: "/dean/faculty",
      label: "التدريسيون",
      value: faculty.totalFaculty,
      hint: `${formatNumber(faculty.completeProfiles)} ملف مكتمل`,
      icon: GraduationCap,
      accent: "bg-blue-600",
      wash: "from-blue-50/90 to-white",
      iconTone: "bg-blue-600 text-white",
    },
    {
      href: "/dean/entities",
      label: "الأقسام والفروع",
      value: departmentsCount + branchesCount,
      hint: `${formatNumber(departmentsCount)} قسم · ${formatNumber(branchesCount)} فرع`,
      icon: Building2,
      accent: "bg-teal-600",
      wash: "from-teal-50/90 to-white",
      iconTone: "bg-teal-600 text-white",
    },
    {
      href: "/dean/research",
      label: "البحوث",
      value: research.stats.total,
      hint: `${formatNumber(research.stats.published)} منشور`,
      icon: BookOpen,
      accent: "bg-indigo-600",
      wash: "from-indigo-50/90 to-white",
      iconTone: "bg-indigo-600 text-white",
    },
    {
      href: "/dean/research-links",
      label: "روابط مكتملة",
      value: links.complete,
      hint: `من أصل ${formatNumber(links.researchers)}`,
      icon: Link2,
      accent: "bg-emerald-600",
      wash: "from-emerald-50/90 to-white",
      iconTone: "bg-emerald-600 text-white",
    },
    {
      href: "/dean/h-index",
      label: "مؤشرات Scopus",
      value: scopus?.stats.withMetrics ?? 0,
      hint: `${formatNumber(scopus?.stats.linked ?? 0)} مرتبط`,
      icon: BarChart3,
      accent: "bg-violet-600",
      wash: "from-violet-50/90 to-white",
      iconTone: "bg-violet-600 text-white",
    },
  ];

  return (
    <div className="space-y-4 sm:space-y-5">
      <section className="overflow-hidden rounded-2xl bg-gradient-to-l from-navy via-[#1d4e89] to-blue-600 text-white shadow-md">
        <div className="relative px-4 py-4 sm:px-6 sm:py-6">
          <div className="pointer-events-none absolute -left-10 -top-16 hidden h-40 w-40 rounded-full bg-white/10 lg:block" />
          <div className="pointer-events-none absolute -bottom-16 left-24 hidden h-36 w-36 rounded-full bg-gold/20 lg:block" />
          <p className="relative text-sm font-medium text-blue-100">جامعة البصرة · لوحة التشكيل</p>
          <div className="relative mt-1.5 flex flex-col items-start gap-3 lg:flex-row lg:flex-wrap lg:items-end lg:justify-between">
            <div className="min-w-0 flex-1">
              <h1 className="text-xl font-bold sm:text-2xl">لوحة التحكم</h1>
              <p className="mt-1 text-sm leading-relaxed text-blue-100">
                إحصاءات عامة لـ {manager.entity} — {manager.title}
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-white ring-1 ring-white/20">
              عرض ومتابعة
            </span>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3 xl:grid-cols-5">
        {summary.map((card, index) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.href}
              href={card.href}
              className={cn(
                "group relative overflow-hidden rounded-2xl border border-slate-200/70 bg-gradient-to-br p-3 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md sm:p-4",
                card.wash,
                index === summary.length - 1 && "max-sm:col-span-2"
              )}
            >
              <span className={cn("absolute inset-x-0 top-0 h-1", card.accent)} />
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-medium text-slate-600">{card.label}</p>
                <span className={cn("rounded-xl p-1.5 shadow-sm sm:p-2", card.iconTone)}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-2 text-xl font-bold tabular-nums text-navy sm:mt-3 sm:text-2xl">
                {formatNumber(card.value)}
              </p>
              <p className="mt-1 text-xs text-slate-500">{card.hint}</p>
            </Link>
          );
        })}
      </div>

      <DeanDashboardCharts
        data={{
          profileComplete: faculty.completeProfiles,
          profileIncomplete: faculty.incompleteProfiles,
          facultyByDepartment,
          researchPublished: research.stats.published,
          researchUnpublished: research.stats.unpublished,
          researchCompleted: research.stats.completed,
          researchInProgress: research.stats.inProgress,
          researchByYear: research.chartStats.byYear,
          linksResearchers: links.researchers,
          linksCoverage: ESSENTIAL_LINK_KEYS.map((key) => ({
            name: ESSENTIAL_LINK_META[key].label,
            value: links.essentialCoverage[key],
          })),
          indicatorsResearchers: indicators.researchers,
          indicatorsCoverage: [
            { name: "Scopus", value: scopus?.stats.withMetrics ?? 0 },
            { name: "ORCID", value: orcid?.stats.withMetrics ?? 0 },
            { name: "Google Scholar", value: scholar?.stats.withMetrics ?? 0 },
          ],
        }}
      />

      <SectionCard
        href="/dean/faculty"
        title="التدريسيون"
        description="أعداد الباحثين وملفاتهم العلمية داخل التشكيل"
        icon={GraduationCap}
        tone="bg-blue-600 text-white"
        headerTone="border-blue-100 bg-blue-50/80"
        gridClassName="sm:grid-cols-3"
      >
        <StatTile label="إجمالي التدريسيين" value={faculty.totalFaculty} />
        <StatTile label="ملفات مكتملة" value={faculty.completeProfiles} />
        <StatTile label="ملفات غير مكتملة" value={faculty.incompleteProfiles} />
        <StatTile label="حملة الدكتوراه" value={faculty.phdHolders} />
        <StatTile label="ماجستير فأعلى" value={faculty.mastersHolders} />
        <StatTile label="لديهم شهادات علمية" value={faculty.withAcademicDegrees} />
      </SectionCard>

      <SectionCard
        href="/dean/entities"
        title="الأقسام والفروع"
        description="الهيكل التنظيمي للتشكيل"
        icon={Building2}
        tone="bg-teal-600 text-white"
        headerTone="border-teal-100 bg-teal-50/80"
        gridClassName="sm:grid-cols-2 lg:grid-cols-4"
      >
        <StatTile label="الأقسام" value={departmentsCount} />
        <StatTile label="الفروع" value={branchesCount} />
        <StatTile label="إجمالي الوحدات" value={departmentsCount + branchesCount} />
        <StatTile
          label="تدريسيون مرتبطون بقسم"
          value={faculty.departmentsCount}
          hint="أقسام ظاهرة في ملفات التدريسيين"
        />
      </SectionCard>

      <SectionCard
        href="/dean/research"
        title="البحوث"
        description="البحوث المسجّلة لمنتسبي التشكيل"
        icon={BookOpen}
        tone="bg-indigo-600 text-white"
        headerTone="border-indigo-100 bg-indigo-50/80"
        gridClassName="sm:grid-cols-3"
      >
        <StatTile label="إجمالي البحوث" value={research.stats.total} />
        <StatTile label="منشورة" value={research.stats.published} />
        <StatTile label="غير منشورة" value={research.stats.unpublished} />
        <StatTile label="منجزة" value={research.stats.completed} />
        <StatTile label="غير منجزة" value={research.stats.inProgress} />
        <StatTile label="دولية" value={research.stats.international} />
        <StatTile label="محلية" value={research.stats.local} />
        <StatTile label="بحوث Scopus" value={research.stats.scopus} />
        <StatTile label="باحثون لديهم بحوث" value={research.stats.researchersWithResearch} />
      </SectionCard>

      <SectionCard
        href="/dean/research-links"
        title="الروابط البحثية"
        description="اكتمال الروابط الأساسية: Scopus وORCID وGoogle Scholar وResearchGate وWeb of Science"
        phoneDescription="اكتمال الروابط الأساسية للباحثين داخل التشكيل"
        icon={Link2}
        tone="bg-emerald-600 text-white"
        headerTone="border-emerald-100 bg-emerald-50/80"
        gridClassName="sm:grid-cols-3"
      >
        <StatTile label="الباحثون" value={links.researchers} />
        <StatTile label="روابط مكتملة" value={links.complete} />
        <StatTile label="روابط غير مكتملة" value={links.incomplete} />
        <StatTile label="بدون روابط أساسية" value={links.withNoEssential} />
        {ESSENTIAL_LINK_KEYS.map((key) => (
          <StatTile
            key={key}
            label={ESSENTIAL_LINK_META[key].label}
            value={links.essentialCoverage[key]}
          />
        ))}
      </SectionCard>

      <SectionCard
        href="/dean/h-index"
        title="المؤشرات البحثية"
        description="تغطية مؤشرات Scopus وORCID وGoogle Scholar لباحثي التشكيل"
        phoneDescription="تغطية مؤشرات Scopus وORCID وGoogle Scholar"
        icon={BarChart3}
        tone="bg-violet-600 text-white"
        headerTone="border-violet-100 bg-violet-50/80"
        gridClassName="sm:grid-cols-2 lg:grid-cols-4"
      >
        <StatTile label="الباحثون" value={indicators.researchers} />
        <StatTile label="Scopus لديهم مؤشرات" value={scopus?.stats.withMetrics ?? 0} />
        <StatTile label="Scopus مرتبطون" value={scopus?.stats.linked ?? 0} />
        <StatTile label="Scopus بلا رابط" value={scopus?.stats.missingLink ?? 0} />
        <StatTile label="ORCID لديهم مؤشرات" value={orcid?.stats.withMetrics ?? 0} />
        <StatTile label="ORCID مرتبطون" value={orcid?.stats.linked ?? 0} />
        <StatTile label="Google Scholar لديهم مؤشرات" value={scholar?.stats.withMetrics ?? 0} />
        <StatTile label="Google Scholar مرتبطون" value={scholar?.stats.linked ?? 0} />
      </SectionCard>
    </div>
  );
}
