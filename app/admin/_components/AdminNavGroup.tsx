"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { AdminNavItem } from "./AdminNavItem";
import { AdminNavSubItem } from "./AdminNavSubItem";
import type { AdminMenuGroup } from "./adminMenuItems";

interface AdminNavGroupProps {
  group: AdminMenuGroup;
  onNavigate?: () => void;
}

export function AdminNavGroup({ group, onNavigate }: AdminNavGroupProps) {
  const pathname = usePathname();
  const isSectionActive = pathname === group.href || pathname?.startsWith(group.href + "/");
  const [open, setOpen] = useState(Boolean(isSectionActive));
  const wasActive = useRef(Boolean(isSectionActive));

  useEffect(() => {
    if (isSectionActive && !wasActive.current) setOpen(true);
    wasActive.current = Boolean(isSectionActive);
  }, [isSectionActive]);

  return (
    <div className="space-y-0.5">
      <div className="flex items-center gap-0.5">
        <div className="min-w-0 flex-1" onClick={onNavigate}>
          <AdminNavItem href={group.href} label={group.label} icon={group.icon} />
        </div>
        <button
          type="button"
          className={cn(
            "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-800",
            isSectionActive && "text-primary hover:bg-blue-50"
          )}
          aria-expanded={open}
          aria-label={open ? `إغلاق قائمة ${group.label}` : `فتح قائمة ${group.label}`}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            setOpen((value) => !value);
          }}
        >
          <ChevronDown className={cn("h-4 w-4 transition-transform duration-200", open && "rotate-180")} />
        </button>
      </div>
      {open && (
        <div className="mr-[1.125rem] space-y-0.5 border-r border-slate-200 pr-2">
          {group.children.map((child) => (
            <AdminNavSubItem key={child.href} item={child} onNavigate={onNavigate} />
          ))}
        </div>
      )}
    </div>
  );
}
