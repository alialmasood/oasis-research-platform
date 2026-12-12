"use client";

import { Card, CardContent } from "@/components/ui/card";
import {
  Users,
  GraduationCap,
  Award,
  Building2,
  CheckCircle2,
  AlertCircle,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { FacultyStats } from "@/lib/admin/facultyTypes";

type StatCard = {
  label: string;
  value: number | string;
  hint?: string;
  icon: LucideIcon;
  border: string;
  iconBg: string;
  iconColor: string;
};

interface FacultyStatsCardsProps {
  stats: FacultyStats;
}

export function FacultyStatsCards({ stats }: FacultyStatsCardsProps) {
  const cards: StatCard[] = [
    {
      label: "إجمالي التدريسيين",
      value: stats.totalFaculty,
      hint: "المسجلون في النظام",
      icon: Users,
      border: "border-r-blue-600",
      iconBg: "bg-blue-600/10",
      iconColor: "text-blue-600",
    },
    {
      label: "الشهادات العلمية",
      value: stats.totalDegrees,
      hint: `${stats.withAcademicDegrees} تدريسي لديهم شهادات`,
      icon: GraduationCap,
      border: "border-r-indigo-600",
      iconBg: "bg-indigo-600/10",
      iconColor: "text-indigo-600",
    },
    {
      label: "حاملي الدكتوراه",
      value: stats.phdHolders,
      icon: Award,
      border: "border-r-emerald-600",
      iconBg: "bg-emerald-600/10",
      iconColor: "text-emerald-600",
    },
    {
      label: "التشكيلات",
      value: stats.entitiesCount,
      hint: `${stats.departmentsCount} قسم`,
      icon: Building2,
      border: "border-r-amber-600",
      iconBg: "bg-amber-600/10",
      iconColor: "text-amber-600",
    },
    {
      label: "ملفات مكتملة",
      value: stats.completeProfiles,
      hint: "100% من بيانات الملف",
      icon: CheckCircle2,
      border: "border-r-teal-600",
      iconBg: "bg-teal-600/10",
      iconColor: "text-teal-600",
    },
    {
      label: "بانتظار الإكمال",
      value: stats.incompleteProfiles,
      hint: "تحتاج استكمال البيانات",
      icon: AlertCircle,
      border: "border-r-orange-600",
      iconBg: "bg-orange-600/10",
      iconColor: "text-orange-600",
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3 2xl:grid-cols-6">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <Card
            key={card.label}
            className={cn(
              "min-h-0 gap-0 border border-slate-100 border-r-4 bg-white py-0 shadow-sm sm:min-h-[108px] sm:gap-6 sm:py-6 sm:shadow-lg",
              card.border
            )}
          >
            <CardContent className="p-2.5 sm:p-4">
              <div className="flex items-start justify-between gap-2 sm:gap-3">
                <div className="min-w-0">
                  <p className="mb-0.5 text-[11px] font-medium leading-snug text-slate-500 sm:mb-1 sm:text-xs">
                    {card.label}
                  </p>
                  <p className="text-lg font-bold text-slate-900 sm:text-2xl">{card.value}</p>
                  {card.hint && (
                    <p className="mt-1 hidden truncate text-[11px] text-slate-400 sm:block">{card.hint}</p>
                  )}
                </div>
                <div className={cn("shrink-0 rounded-lg p-1.5 sm:p-2.5", card.iconBg)}>
                  <Icon className={cn("h-4 w-4 sm:h-5 sm:w-5", card.iconColor)} />
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
