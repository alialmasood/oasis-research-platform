"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search, Users, Menu, LogOut, User, Settings } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetTrigger,
} from "@/components/ui/sheet";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { logoutWithPushCleanup } from "@/lib/push/client/logoutCleanup";
import { MobileSidebar } from "./MobileSidebar";
import { peerAffiliationLabel } from "@/lib/entities";

interface HeaderProps {
  userName: string;
  nameHonorific?: string | null;
  /** اسم التشكيل/الكلية من الانتماء الأكاديمي */
  entity?: string | null;
  department?: string | null;
  avatarUrl: string | null;
  activityCounts?: {
    research?: number;
    extractedResearch?: number;
  } | null;
}

type OnlineUser = {
  id: string;
  fullName: string;
  entity: string | null;
  department: string | null;
  lastActiveAt: string;
};

const pageTitles: Record<string, string> = {
  "/researcher/dashboard": "لوحة التحكم",
  "/researcher/profile": "الملف الشخصي",
  "/researcher/activities": "النشاطات الأكاديمية",
  "/researcher/activities/research": "الأبحاث",
  "/researcher/activities/conferences": "المؤتمرات",
  "/researcher/activities/positions": "المناصب",
  "/researcher/activities/seminars": "الندوات",
  "/researcher/activities/courses": "الدورات",
  "/researcher/activities/workshops": "ورش العمل",
  "/researcher/activities/assignments": "التكليفات",
  "/researcher/activities/thanks": "كتب الشكر",
  "/researcher/activities/committees": "اللجان",
  "/researcher/activities/certificates": "شهادات المشاركة",
  "/researcher/activities/journals": "إدارة المجلات",
  "/researcher/activities/supervision": "الإشراف على الطلبة",
  "/researcher/activities/reviewing": "التقويم العلمي",
  "/researcher/activities/volunteering": "الأعمال الطوعية",
  "/researcher/activities/field-visits": "الزيارات الميدانية",
  "/researcher/documents": "الوثائق",
  "/researcher/evaluation": "التقييم والنقاط",
  "/researcher/analytics": "التحليلات الزمنية",
  "/researcher/form-21": "استمارة رقم 21",
  "/researcher/comparison": "المقارنات",
  "/researcher/cv": "السيرة الذاتية",
  "/researcher/cv/edit": "تعديل السيرة الذاتية",
  "/researcher/academic-cv": "السيرة الأكاديمية",
  "/researcher/online": "المتصلون",
  "/researcher/report": "التقرير",
  "/researcher/settings": "الإعدادات",
  "/researcher/links": "روابط الباحث",
  "/researcher/research-data": "تحليلات البحث العلمية",
  "/researcher/collaboration": "التعاون المشترك",
  "/researcher/communication": "التواصل",
  "/researcher/notifications": "مركز الإشعارات",
};

function getPageTitle(pathname: string): string {
  if (pageTitles[pathname]) return pageTitles[pathname];
  const sortedPaths = Object.keys(pageTitles).sort((a, b) => b.length - a.length);
  const match = sortedPaths.find(
    (path) => pathname.startsWith(path + "/") || pathname === path
  );
  return match ? pageTitles[match] : "واحة الباحث";
}

export function Header({
  userName,
  nameHonorific,
  entity,
  department,
  avatarUrl,
  activityCounts,
}: HeaderProps) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState<OnlineUser[]>([]);
  const [onlineLoading, setOnlineLoading] = useState(false);
  const [onlineOpen, setOnlineOpen] = useState(false);
  const pageTitle = getPageTitle(pathname ?? "");
  const onlineCount = onlineUsers.length;

  const fetchOnline = useCallback(async () => {
    try {
      setOnlineLoading(true);
      const res = await fetch("/api/researcher/presence/online", {
        credentials: "include",
      });
      if (!res.ok) return;
      const json = (await res.json()) as { users?: OnlineUser[] };
      setOnlineUsers(Array.isArray(json.users) ? json.users : []);
    } catch {
      // تجاهل أخطاء الشبكة المؤقتة
    } finally {
      setOnlineLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchOnline();
    const id = window.setInterval(() => {
      void fetchOnline();
    }, 30_000);
    return () => window.clearInterval(id);
  }, [fetchOnline]);

  useEffect(() => {
    if (onlineOpen) void fetchOnline();
  }, [onlineOpen, fetchOnline]);

  const handleLogout = async () => {
    await logoutWithPushCleanup("/login");
  };

  return (
    <header className="border-b border-slate-200/60 bg-white/95 backdrop-blur-md shadow-sm w-full flex-shrink-0 pt-[env(safe-area-inset-top,0px)] md:bg-white/80 md:pt-0">
      <div className="flex h-14 md:h-16 items-center justify-between gap-2 md:gap-4 px-3 md:px-6 w-full">
        {/* موبايل: زر القائمة + عنوان الصفحة بجانب بعض. حاسوب: العنوان فقط (القائمة مخفية) */}
        <div className="flex items-center gap-1.5 md:gap-4 min-w-0">
          <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="md:hidden h-9 w-9 shrink-0 text-slate-700"
                aria-label="القائمة"
              >
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent
              side="right"
              className="w-[min(100vw-2.5rem,20rem)] max-w-[20rem] p-0 gap-0 border-l border-slate-200 pt-[env(safe-area-inset-top,0px)] [&>button]:left-3 [&>button]:right-auto [&>button]:top-[calc(0.875rem+env(safe-area-inset-top,0px))] [&>button]:rounded-lg [&>button]:p-1.5 [&>button]:bg-slate-50 [&>button]:opacity-100"
            >
              <MobileSidebar
                user={{
                  fullName: userName,
                  nameHonorific: nameHonorific ?? null,
                  entity: entity ?? null,
                  avatarUrl,
                }}
                activityCounts={activityCounts}
                onNavigate={() => setMobileMenuOpen(false)}
              />
            </SheetContent>
          </Sheet>
          <p className="truncate text-base font-semibold leading-normal text-navy md:text-sm md:font-medium md:text-slate-600">
            <span className="hidden md:inline">
              {(pathname ?? "").startsWith("/researcher/activities/")
                ? "النشاطات الأكاديمية"
                : "واحة الباحث"}
              <span className="mx-2 text-slate-300" aria-hidden>
                /
              </span>
            </span>
            {pageTitle}
          </p>
        </div>

        {/* Right Section */}
        <div className="flex items-center gap-1.5 md:gap-3 shrink-0">
          {/* Search (Desktop) */}
          <div className="hidden md:flex relative max-w-[14rem] lg:max-w-xs min-w-0">
            <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <Input
              type="search"
              placeholder="بحث..."
              className="pr-10 h-9 w-full lg:w-64 border-slate-200 focus:border-primary focus:ring-primary/20"
            />
          </div>

          {/* Online Users — هاتف + حاسوب */}
          <DropdownMenu open={onlineOpen} onOpenChange={setOnlineOpen}>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="relative text-slate-600 hover:text-slate-900"
                aria-label="المتصلون"
              >
                <Users className="h-5 w-5" />
                {onlineCount > 0 ? (
                  <span className="absolute -top-0.5 -left-0.5 min-w-[1.05rem] h-[1.05rem] px-0.5 rounded-full bg-emerald-500 text-[9px] font-bold text-white leading-[1.05rem] text-center tabular-nums">
                    {onlineCount > 9 ? "9+" : onlineCount}
                  </span>
                ) : (
                  <span className="absolute top-1.5 left-1.5 h-2 w-2 rounded-full bg-slate-300" />
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-[min(100vw-2rem,20rem)] p-0 overflow-hidden"
            >
              <div className="px-3 py-2.5 border-b border-slate-100 bg-slate-50/80">
                <p className="text-sm font-semibold text-slate-900">
                  المتصلون حالياً
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {onlineLoading && onlineCount === 0
                    ? "جاري التحديث…"
                    : onlineCount > 0
                      ? `${onlineCount} باحث متصل`
                      : "لا يوجد باحثون متصلون حالياً"}
                </p>
              </div>
              <div className="max-h-72 overflow-y-auto py-1">
                {onlineUsers.length === 0 && !onlineLoading ? (
                  <p className="px-3 py-6 text-center text-xs text-slate-500">
                    لا يوجد باحثون متصلون حالياً
                  </p>
                ) : (
                  onlineUsers.map((u) => {
                    const affiliation = peerAffiliationLabel(
                      { entity, department },
                      { entity: u.entity, department: u.department }
                    );
                    return (
                    <div
                      key={u.id}
                      className="flex items-start gap-2.5 px-3 py-2.5 hover:bg-slate-50"
                    >
                      <span
                        className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-emerald-500 ring-2 ring-emerald-100"
                        aria-hidden
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">
                            {u.fullName}
                          </p>
                          {affiliation ? (
                            <span className="shrink-0 rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium leading-none text-emerald-800">
                              {affiliation}
                            </span>
                          ) : null}
                        </div>
                        <p className="text-xs text-slate-500 truncate">
                          {[u.entity, u.department].filter(Boolean).join(" · ") ||
                            "—"}
                        </p>
                      </div>
                    </div>
                    );
                  })
                )}
              </div>
            </DropdownMenuContent>
          </DropdownMenu>

          <NotificationBell inboxHref="/researcher/notifications" />

          {/* User Menu */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="flex items-center gap-2 h-9 px-2">
                <div className="relative flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 overflow-hidden">
                  {avatarUrl ? (
                    <Image
                      src={avatarUrl}
                      alt={userName}
                      fill
                      className="object-cover"
                      unoptimized={
                        avatarUrl.startsWith("/api/avatar/") ||
                        avatarUrl.startsWith("/avatars/")
                      }
                    />
                  ) : (
                    <User className="h-4 w-4 text-primary" />
                  )}
                </div>
                <span className="hidden md:block text-sm font-medium text-slate-700">
                  {userName}
                </span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>
                <div className="flex flex-col">
                  <span className="text-sm font-medium">{userName}</span>
                  <span className="text-xs text-slate-500 truncate">
                    {entity?.trim() || "باحث"}
                  </span>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link
                  href="/researcher/profile"
                  className="flex items-center gap-2 cursor-pointer"
                >
                  <User className="h-4 w-4" />
                  الملف الشخصي
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link
                  href="/researcher/settings"
                  className="flex items-center gap-2 cursor-pointer"
                >
                  <Settings className="h-4 w-4" />
                  الإعدادات
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={handleLogout}
                className="text-red-600 focus:text-red-600 cursor-pointer"
              >
                <LogOut className="h-4 w-4 ml-2" />
                تسجيل الخروج
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
