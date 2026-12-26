"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { adminResearchSubMenuItems } from "../../_components/adminMenuItems";

export function ResearchSubNav({
  portalBase = "/admin",
  hideSync = false,
}: {
  portalBase?: "/admin" | "/dean";
  hideSync?: boolean;
}) {
  const pathname = usePathname();
  const items = adminResearchSubMenuItems
    .filter((item) => !(hideSync && item.href.endsWith("/sync-status")))
    .filter(
      (item) =>
        !(portalBase === "/dean" && item.href.endsWith("/scholar-verify"))
    )
    .map((item) => ({ ...item, href: item.href.replace(/^\/admin/, portalBase) }));

  return (
    <nav className="flex flex-wrap gap-1 border-b border-slate-200 pb-3 mb-1">
      {items.map((item) => {
        const isActive = item.exact
          ? pathname === item.href
          : pathname === item.href || pathname?.startsWith(item.href + "/");

        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
              isActive
                ? "bg-primary text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
