import {
  LayoutDashboard,
  Building2,
  GraduationCap,
  BookOpen,
  Presentation,
  BarChart3,
  Link2,
  Users,
  Megaphone,
  Bell,
  type LucideIcon,
} from "lucide-react";

export type AdminMenuItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  disabled?: boolean;
};

export type AdminSubMenuItem = {
  href: string;
  label: string;
  /** مطابقة دقيقة فقط (مثل /admin/research) */
  exact?: boolean;
};

export type AdminMenuGroup = {
  href: string;
  label: string;
  icon: LucideIcon;
  children: AdminSubMenuItem[];
};

export type AdminDataNavEntry = AdminMenuItem | AdminMenuGroup;

export function isAdminMenuGroup(entry: AdminDataNavEntry): entry is AdminMenuGroup {
  return "children" in entry;
}

/** تبويبات فرعية لقسم البحوث — أضف عناصر جديدة هنا */
export const adminResearchSubMenuItems: AdminSubMenuItem[] = [
  { href: "/admin/research", label: "رؤية شاملة", exact: true },
  { href: "/admin/research/indicators", label: "مؤشرات الباحثين" },
  { href: "/admin/research/international", label: "البحوث العالمية" },
  { href: "/admin/research/scopus", label: "بحوث سكوبس" },
  { href: "/admin/research/evaluation", label: "تقييم وانجازات" },
  { href: "/admin/research/sync-status", label: "مزامنة التحليلات" },
  { href: "/admin/research/scholar-verify", label: "تحقق سكولار" },
];

export const adminNotificationsSubMenuItems: AdminSubMenuItem[] = [
  { href: "/admin/notifications", label: "مركز الإشعارات", exact: true },
  { href: "/admin/notifications/manage", label: "إدارة الإشعارات" },
];

export const adminMainMenuItems: (AdminMenuItem | AdminMenuGroup)[] = [
  { href: "/admin/dashboard", label: "لوحة التحكم", icon: LayoutDashboard },
  {
    href: "/admin/notifications",
    label: "الإشعارات",
    icon: Bell,
    children: adminNotificationsSubMenuItems,
  },
  { href: "/admin/announcements", label: "إدارة الإعلانات", icon: Megaphone },
];

export const adminDataMenuItems: AdminDataNavEntry[] = [
  { href: "/admin/entities", label: "التشكيلات", icon: Building2 },
  { href: "/admin/faculty", label: "التدريسيون", icon: GraduationCap },
  { href: "/admin/accounts", label: "إدارة الحسابات", icon: Users },
  {
    href: "/admin/research",
    label: "البحوث",
    icon: BookOpen,
    children: adminResearchSubMenuItems,
  },
  { href: "/admin/conferences", label: "المؤتمرات", icon: Presentation },
  {
    href: "/admin/h-index",
    label: "المؤشرات البحثية",
    icon: BarChart3,
    children: [
      { href: "/admin/h-index", label: "نظرة عامة", exact: true },
      { href: "/admin/h-index/scopus", label: "سكوبس" },
      { href: "/admin/h-index/orcid", label: "أوركيد" },
      { href: "/admin/h-index/scholar", label: "سكولار" },
    ],
  },
  { href: "/admin/research-links", label: "الروابط البحثية", icon: Link2 },
  { href: "/admin/scholar-distribution", label: "توزيع مؤشرات سكولار", icon: BarChart3 },
];

export const adminMobileMenuItems: (AdminMenuItem | AdminMenuGroup)[] = [
  ...adminMainMenuItems,
  ...adminDataMenuItems,
];

export const adminPageTitles: Record<string, string> = {
  "/admin/dashboard": "لوحة التحكم",
  "/admin/notifications": "مركز الإشعارات",
  "/admin/notifications/manage": "إدارة الإشعارات",
  "/admin/announcements": "إدارة الإعلانات",
  "/admin/entities": "التشكيلات",
  "/admin/faculty": "التدريسيون",
  "/admin/accounts": "إدارة الحسابات",
  "/admin/research": "البحوث — رؤية شاملة",
  "/admin/research/indicators": "البحوث — مؤشرات الباحثين",
  "/admin/research/international": "البحوث — العالمية",
  "/admin/research/scopus": "البحوث — سكوبس",
  "/admin/research/evaluation": "البحوث — تقييم وانجازات",
  "/admin/research/sync-status": "البحوث — مزامنة التحليلات",
  "/admin/research/scholar-verify": "البحوث — تحقق سكولار",
  "/admin/conferences": "المؤتمرات",
  "/admin/h-index": "المؤشرات البحثية",
  "/admin/h-index/scopus": "المؤشرات البحثية — سكوبس",
  "/admin/h-index/orcid": "المؤشرات البحثية — أوركيد",
  "/admin/h-index/scholar": "المؤشرات البحثية — سكولار",
  "/admin/research-links": "الروابط البحثية",
  "/admin/scholar-distribution": "توزيع مؤشرات سكولار",
};

/** عنوان الصفحة من المسار */
export function getAdminPageTitle(pathname: string): string {
  if (adminPageTitles[pathname]) return adminPageTitles[pathname];
  if (/^\/admin\/faculty\/[^/]+$/.test(pathname)) return "بروفايل التدريسي";
  const match = Object.keys(adminPageTitles)
    .filter((p) => p !== "/admin/research")
    .find((path) => pathname.startsWith(path + "/"));
  if (match) return adminPageTitles[match];
  if (pathname.startsWith("/admin/research/")) return "البحوث";
  return "لوحة الإدارة";
}
