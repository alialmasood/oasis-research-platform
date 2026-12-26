"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ResearchLinkItem } from "@/lib/admin/researchLinksShared";

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through */
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export function ResearchLinkActions({
  item,
  label,
  compact = false,
  layout = "chip",
}: {
  item: ResearchLinkItem | null;
  label: string;
  compact?: boolean;
  layout?: "chip" | "row";
}) {
  const [copied, setCopied] = useState(false);

  if (!item) {
    if (layout === "row") {
      return (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-dashed border-slate-200 bg-slate-50 px-2.5 py-2">
          <span className="text-xs font-medium text-slate-500">{label}</span>
          <span className="text-[11px] text-slate-400">غير مضاف</span>
        </div>
      );
    }
    return (
      <span
        className={cn(
          "inline-flex items-center justify-center rounded-md border border-dashed border-slate-200 bg-slate-50 text-slate-400",
          compact ? "h-7 min-w-[4.5rem] px-1.5 text-[11px]" : "h-8 min-w-[5.5rem] px-2 text-xs"
        )}
        title={`${label}: غير مضاف`}
      >
        {compact ? "—" : label}
      </span>
    );
  }

  const copy = async () => {
    const ok = await copyText(item.href);
    if (!ok) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 rounded-md border border-emerald-200 bg-emerald-50/80",
        layout === "row" ? "h-9 w-full justify-between px-2" : compact ? "h-7 px-1" : "h-8 px-1.5"
      )}
      title={item.href}
    >
      <span
        className={cn(
          "px-1 font-medium text-emerald-900",
          layout === "row" ? "text-xs" : compact ? "text-[11px]" : "text-xs"
        )}
      >
        {label}
      </span>
      {layout === "row" ? <span className="ms-auto" /> : null}
      <a
        href={item.href}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex h-6 w-6 items-center justify-center rounded text-emerald-800 hover:bg-emerald-100"
        aria-label={`فتح ${item.label}`}
      >
        <ExternalLink className="h-3.5 w-3.5" />
      </a>
      <button
        type="button"
        onClick={() => void copy()}
        className="inline-flex h-6 w-6 items-center justify-center rounded text-emerald-800 hover:bg-emerald-100"
        aria-label={`نسخ ${item.label}`}
      >
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      </button>
    </span>
  );
}
