import Link from "next/link";
import { requireDeanPage } from "@/lib/auth/pageGuards";
import { getFacultyStats } from "@/lib/admin/facultyRepo";
import { getAdminResearchPageData } from "@/lib/admin/researchRepo";
import { loadResearchIndicatorsOverview } from "@/lib/admin/researchIndicators";
import { loadResearchLinksOverview } from "@/lib/admin/researchLinks";
import { parseResearchListFilters } from "@/lib/admin/researchListUrl";
import { AdminPageHeader } from "@/app/admin/_components/AdminPageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { formatNumber } from "@/lib/utils";
import {
  BarChart3,
  BookOpen,
  Building2,
  GraduationCap,
  Link2,
  Users,
} from "lucide-react";

export default async function DeanDashboardPage() {
  const manager = await requireDeanPage();
  const emptyResearchFilters = parseResearchListFilters({}, "overview");

  const [faculty, research, indicators, links] = await Promise.all([
    getFacultyStats(manager.entity),
    getAdminResearchPageData(emptyResearchFilters, manager.entity),
    loadResearchIndicatorsOverview(manager.entity),
    loadResearchLinksOverview(manager.entity),
  ]);

  const cards = [
    {
      href: "/dean/faculty",
      label: "التدريسيون",
      value: faculty.totalFaculty,
      hint: `${formatNumber(faculty.completeProfiles)} ملف مكتمل`,
      icon: GraduationCap,
    },
    {
      href: "/dean/entities",
      label: "الأقسام أو الفروع",
      value: faculty.departmentsCount,
      hint: manager.entity,
      icon: Building2,
    },
    {
      href: "/dean/research",
      label: "البحوث",
      value: research.pagination.totalCount,
      hint: "بحوث مسجّلة لمنتسبي التشكيل",
      icon: BookOpen,
    },
    {
      href: "/dean/h-index",
      label: "المؤشرات البحثية",
      value: indicators.sources[0]?.stats.withMetrics ?? 0,
      hint: "باحثون لديهم مؤشرات سكوبس",
      icon: BarChart3,
    },
    {
      href: "/dean/research-links",
      label: "الروابط البحثية",
      value: links.complete,
      hint: `${formatNumber(links.researchers)} باحث`,
      icon: Link2,
    },
    {
      href: "/dean/notifications/manage",
      label: "الإشعارات",
      value: faculty.totalFaculty,
      hint: "إرسال داخل التشكيل فقط",
      icon: Users,
    },
  ];

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="لوحة التحكم"
        description={`${manager.title} · ${manager.entity} — عرض ومتابعة دون صلاحية التعديل`}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link key={card.href} href={card.href}>
              <Card className="h-full border-slate-100 bg-white shadow-sm transition-colors hover:border-primary/30">
                <CardContent className="flex items-start justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-500">{card.label}</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
                      {formatNumber(card.value)}
                    </p>
                    <p className="mt-1 truncate text-xs text-slate-500">{card.hint}</p>
                  </div>
                  <div className="rounded-lg bg-primary/10 p-2 text-primary">
                    <Icon className="h-4 w-4" />
                  </div>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
