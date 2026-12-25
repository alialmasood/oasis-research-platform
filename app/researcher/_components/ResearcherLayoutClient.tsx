"use client";

import { useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { Sidebar } from "./Sidebar";
import { SubSidebar } from "./SubSidebar";
import { Header } from "./Header";
import {
  NewsTicker,
  type NewsTickerItemView,
} from "./NewsTicker";
import type { ResearcherActivityCounts } from "@/lib/researcherActivityCounts";
import { onDashboardUpdate } from "@/lib/dashboardSync";
import { ProfileCompletionReminder } from "@/components/researcher/ProfileCompletionReminder";
import { SessionKeepAlive } from "@/components/auth/SessionKeepAlive";
import { MandatoryPushGate } from "@/components/push/MandatoryPushGate";

interface ResearcherLayoutClientProps {
  user: {
    fullName: string;
    /** اللقب العلمي المعرّف (+ الدكتور عند الدكتوراه) */
    nameHonorific?: string | null;
    /** اسم التشكيل/الكلية من الانتماء الأكاديمي */
    entity: string | null;
    department: string | null;
    roles: string[];
    avatarUrl: string | null;
  };
  activityCounts: ResearcherActivityCounts;
  needsTripleNameCompletion?: boolean;
  needsAvatarUpload?: boolean;
  initialNewsItems?: NewsTickerItemView[];
  children: React.ReactNode;
}

export function ResearcherLayoutClient({
  user,
  activityCounts,
  needsTripleNameCompletion = false,
  needsAvatarUpload = false,
  initialNewsItems,
  children,
}: ResearcherLayoutClientProps) {
  const pathname = usePathname();
  const [isSubSidebarOpen, setIsSubSidebarOpen] = useState(false);
  const [counts, setCounts] = useState(activityCounts);

  // إغلاق القائمة الثانوية فقط عند الخروج من صفحات النشاطات (بدون فتح تلقائي عند التحميل)
  useEffect(() => {
    if (!pathname?.startsWith("/researcher/activities")) {
      setIsSubSidebarOpen(false);
    }
  }, [pathname]);

  useEffect(() => {
    setCounts(activityCounts);
  }, [activityCounts]);

  const refreshCounts = () => {
    fetch("/api/researcher/activity-counts")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { counts?: ResearcherActivityCounts } | null) => {
        if (data?.counts) setCounts(data.counts);
      })
      .catch(() => undefined);
  };

  // تحميل العدّادات بعد الرسم حتى لا يُحجب التنقل بين الصفحات
  useEffect(() => {
    refreshCounts();
  }, []);

  useEffect(() => {
    return onDashboardUpdate(() => {
      refreshCounts();
    });
  }, []);

  /** نبضة حضور: عند التركيب، كل 45 ثانية، وعند عودة التركيز للصفحة */
  useEffect(() => {
    let cancelled = false;

    const sendHeartbeat = () => {
      if (cancelled) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }
      void fetch("/api/researcher/presence/heartbeat", {
        method: "POST",
        credentials: "include",
      }).catch(() => undefined);
    };

    sendHeartbeat();
    const intervalId = window.setInterval(sendHeartbeat, 45_000);

    const onVisible = () => {
      if (document.visibilityState === "visible") sendHeartbeat();
    };
    const onFocus = () => sendHeartbeat();

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  const handleActivitiesToggle = () => {
    setIsSubSidebarOpen((prev) => !prev);
  };

  return (
    <MandatoryPushGate>
    <div className="min-h-dvh min-h-screen bg-[#F5F7FB] w-full max-w-full overflow-x-hidden">
      <SessionKeepAlive />
      {/* Subtle gradient overlay */}
      <div className="fixed inset-0 bg-gradient-to-br from-blue-50/30 via-transparent to-purple-50/20 pointer-events-none z-0" />

      {/* Sidebar - Fixed on desktop; on mobile use Header menu (Drawer) */}
      <div className="hidden md:block print:hidden dashboard-print-hide">
      <Sidebar
        user={{
          fullName: user.fullName,
          nameHonorific: user.nameHonorific,
          entity: user.entity,
        }}
        onActivitiesToggle={handleActivitiesToggle}
        isActivitiesOpen={isSubSidebarOpen}
      />
      </div>

      {/* SubSidebar - فوق المحتوى بدون إزاحة الصفحة */}
      <div className="print:hidden dashboard-print-hide">
      <SubSidebar
        isOpen={isSubSidebarOpen}
        onClose={() => setIsSubSidebarOpen(false)}
        counts={counts}
      />
      </div>

      {/* Main Content Area - عرض ثابت؛ بالموبايل بدون إزاحة (السايدبار في Drawer) */}
      <div className="flex-1 min-w-0 flex flex-col relative z-10 mr-0 md:mr-64">
        {/* هاتف + حاسوب: هيدر وشريط إخباري ثابتان فوق المحتوى */}
        {/* حاسوب: right-64 يترك السايدبار؛ بدون width:100% حتى لا يغطي الأزرار */}
        <div className="fixed top-0 left-0 right-0 z-50 flex-shrink-0 print:hidden dashboard-print-hide md:right-64 bg-white/95 backdrop-blur-md shadow-sm">
          <Header
            userName={user.fullName}
            nameHonorific={user.nameHonorific}
            entity={user.entity}
            department={user.department}
            avatarUrl={user.avatarUrl}
            activityCounts={{
              research: counts.research,
              extractedResearch: counts.extractedResearch,
            }}
          />
          <NewsTicker initialItems={initialNewsItems} />
        </div>

        {/* Page Content - Container with max-width */}
        {/* لوحة التحكم على الموبايل فقط: بدون حشو أفقي لضمان امتداد الأقسام من الجهتين */}
        {/* pt: هاتف = هيدر 3.5rem + شريط 2.25rem | حاسوب = هيدر 4rem + شريط 2.25rem */}
        <main className="flex-1 overflow-y-auto pt-[calc(5.75rem+env(safe-area-inset-top,0px))] md:pt-[6.25rem]">
          <div
            className={cn(
              "max-w-[1200px] xl:max-w-[1400px] 2xl:max-w-[1500px] mx-auto py-4 lg:py-5",
              pathname === "/researcher/dashboard"
                ? "px-0 pt-0 md:px-6 md:pt-4 lg:px-8"
                : "px-4 sm:px-6 lg:px-8"
            )}
          >
            {children}
          </div>
        </main>
      </div>
      <ProfileCompletionReminder
        needsTripleNameCompletion={needsTripleNameCompletion}
        needsAvatarUpload={needsAvatarUpload}
      />
    </div>
    </MandatoryPushGate>
  );
}
