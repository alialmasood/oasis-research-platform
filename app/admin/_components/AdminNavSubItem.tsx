"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import type { AdminSubMenuItem } from "./adminMenuItems";

interface AdminNavSubItemProps {
  item: AdminSubMenuItem;
  onNavigate?: () => void;
}

export function AdminNavSubItem({ item, onNavigate }: AdminNavSubItemProps) {
  const pathname = usePathname();
  const isActive = item.exact
    ? pathname === item.href
    : pathname === item.href || pathname?.startsWith(item.href + "/");

  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      className={cn(
        "block rounded-lg py-2 pr-3 pl-2 text-xs font-medium transition-colors truncate",
        isActive
          ? "bg-primary/10 text-primary"
          : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
      )}
    >
      {item.label}
    </Link>
  );
}
