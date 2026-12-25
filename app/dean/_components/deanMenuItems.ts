import {
  LayoutDashboard,
  Building2,
  GraduationCap,
  BookOpen,
  BarChart3,
  Link2,
  Bell,
} from "lucide-react";
import {
  isAdminMenuGroup,
  type AdminDataNavEntry,
  type AdminMenuGroup,
  type AdminMenuItem,
  type AdminSubMenuItem,
} from "@/app/admin/_components/adminMenuItems";

export { isAdminMenuGroup };
export type { AdminDataNavEntry, AdminMenuGroup, AdminMenuItem, AdminSubMenuItem };

export const deanResearchSubMenuItems: AdminSubMenuItem[] = [
  { href: "/dean/research", label: "رؤية شاملة", exact: true },
  { href: "/dean/research/indicators", label: "مؤشرات الباحثين" },
  { href: "/dean/research/international", label: "البحوث العالمية" },
  { href: "/dean/research/scopus", label: "بحوث سكوبس" },
  { href: "/dean/research/evaluation", label: "تقييم وانجازات" },
];

export const deanNotificationsSubMenuItems: AdminSubMenuItem[] = [
  { href: "/dean/notifications", label: "مركز الإشعارات", exact: true },
  { href: "/dean/notifications/manage", label: "إدارة الإشعارات" },
];

export const deanMainMenuItems: (AdminMenuItem | AdminMenuGroup)[] = [
  { href: "/dean/dashboard", label: "لوحة التحكم", icon: LayoutDashboard },
  {
    href: "/dean/notifications",
    label: "الإشعارات",
    icon: Bell,
    children: deanNotificationsSubMenuItems,
  },
];

export const deanDataMenuItems: AdminDataNavEntry[] = [
  { href: "/dean/entities", label: "الأقسام أو الفروع", icon: Building2 },
  { href: "/dean/faculty", label: "التدريسيون", icon: GraduationCap },
  {
    href: "/dean/research",
    label: "البحوث",
    icon: BookOpen,
    children: deanResearchSubMenuItems,
  },
  {
    href: "/dean/h-index",
    label: "المؤشرات البحثية",
    icon: BarChart3,
    children: [
      { href: "/dean/h-index", label: "نظرة عامة", exact: true },
      { href: "/dean/h-index/scopus", label: "سكوبس" },
      { href: "/dean/h-index/orcid", label: "أوركيد" },
      { href: "/dean/h-index/scholar", label: "سكولار" },
    ],
  },
  { href: "/dean/research-links", label: "الروابط البحثية", icon: Link2 },
];

export const deanMobileMenuItems: (AdminMenuItem | AdminMenuGroup)[] = [
  ...deanMainMenuItems,
  ...deanDataMenuItems,
];

export const deanPageTitles: Record<string, string> = {
  "/dean/dashboard": "لوحة التحكم",
  "/dean/notifications": "مركز الإشعارات",
  "/dean/notifications/manage": "إدارة الإشعارات",
  "/dean/entities": "الأقسام أو الفروع",
  "/dean/faculty": "التدريسيون",
  "/dean/research": "البحوث — رؤية شاملة",
  "/dean/research/indicators": "البحوث — مؤشرات الباحثين",
  "/dean/research/international": "البحوث — العالمية",
  "/dean/research/scopus": "البحوث — سكوبس",
  "/dean/research/evaluation": "البحوث — تقييم وانجازات",
  "/dean/h-index": "المؤشرات البحثية",
  "/dean/h-index/scopus": "المؤشرات البحثية — سكوبس",
  "/dean/h-index/orcid": "المؤشرات البحثية — أوركيد",
  "/dean/h-index/scholar": "المؤشرات البحثية — سكولار",
  "/dean/research-links": "الروابط البحثية",
};

export function getDeanPageTitle(pathname: string): string {
  if (deanPageTitles[pathname]) return deanPageTitles[pathname];
  if (/^\/dean\/faculty\/[^/]+$/.test(pathname)) return "بروفايل التدريسي";
  const match = Object.keys(deanPageTitles)
    .filter((p) => p !== "/dean/research")
    .find((path) => pathname.startsWith(path + "/"));
  if (match) return deanPageTitles[match];
  if (pathname.startsWith("/dean/research/")) return "البحوث";
  return "لوحة التشكيل";
}

export type DeanPortalUser = {
  fullName: string;
  avatarUrl: string | null;
  title: string;
  entity: string;
};
