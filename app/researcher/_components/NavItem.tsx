"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface NavItemProps {
  href: string;
  label: string;
  icon: LucideIcon;
}

export function NavItem({ href, label, icon: Icon }: NavItemProps) {
  const pathname = usePathname();
  const isActive = pathname === href || pathname.startsWith(href + "/");

  return (
    <Link href={href}>
      <div
        className={cn(
          "group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-200",
          isActive
            ? "bg-primary/10 text-primary"
            : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
        )}
      >
        {isActive && (
          <div className="absolute right-0 top-1/2 -translate-y-1/2 h-6 w-1 rounded-l-full bg-primary" />
        )}
        <Icon
          className={cn(
            "h-5 w-5 flex-shrink-0",
            isActive ? "text-primary" : "text-slate-500 group-hover:text-slate-600"
          )}
        />
        <span>{label}</span>
      </div>
    </Link>
  );
}
