"use client";

import Image from "next/image";
import { Shield, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { AdminNavItem } from "@/app/admin/_components/AdminNavItem";
import { AdminNavGroup } from "@/app/admin/_components/AdminNavGroup";
import { logoutWithPushCleanup } from "@/lib/push/client/logoutCleanup";
import { deanMobileMenuItems, isAdminMenuGroup } from "./deanMenuItems";

interface DeanMobileSidebarProps {
  userName: string;
  title: string;
  onClose?: () => void;
}

export function DeanMobileSidebar({ userName, title, onClose }: DeanMobileSidebarProps) {
  const handleLogout = async () => {
    await logoutWithPushCleanup("/login");
  };

  return (
    <aside className="flex h-full w-64 flex-col border-l border-slate-200 bg-white">
      <SheetTitle className="sr-only">قائمة التشكيل</SheetTitle>
      <SheetDescription className="sr-only">
        التنقل بين صفحات لوحة العميد أو مدير المركز
      </SheetDescription>
      <div className="flex items-center gap-3 border-b border-slate-100 px-6 py-5">
        <div className="relative h-10 w-10 flex-shrink-0 rounded-lg overflow-hidden bg-white shadow-sm border border-slate-100">
          <Image
            src="/uob-logo.png"
            alt="شعار جامعة البصرة"
            fill
            sizes="40px"
            className="object-contain p-1.5"
            priority
          />
        </div>
        <div className="flex flex-col">
          <span className="text-sm font-semibold text-slate-900">واحة الباحث</span>
          <span className="text-xs text-primary">لوحة التشكيل</span>
        </div>
      </div>

      <div className="border-b border-slate-100 px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10">
            <Shield className="h-5 w-5 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-slate-900 truncate">{userName}</p>
            <p className="text-xs text-slate-500">{title}</p>
          </div>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-4 py-4 space-y-1">
        {deanMobileMenuItems.map((item) => (
          <div key={item.href}>
            {isAdminMenuGroup(item) ? (
              <AdminNavGroup group={item} onNavigate={onClose} />
            ) : (
              <div onClick={onClose}>
                <AdminNavItem {...item} />
              </div>
            )}
          </div>
        ))}
      </nav>

      <div className="border-t border-slate-100 px-4 py-4">
        <Button
          variant="outline"
          className="w-full border-red-200 text-red-600 hover:bg-red-50"
          size="sm"
          onClick={handleLogout}
        >
          <LogOut className="h-4 w-4 ml-2" />
          تسجيل الخروج
        </Button>
      </div>
    </aside>
  );
}
