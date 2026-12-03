"use client";

import { AlertTriangle, ShieldAlert, ShieldCheck, ShieldQuestion } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type IntegrityStatus =
  | "NOT_ASSESSED"
  | "ACTIVE"
  | "CORRECTION_RECORD"
  | "RETRACTION_NOTICE_RECORD"
  | "TITLE_HINT_RETRACTED"
  | "SOURCE_FLAGGED_RETRACTED"
  | "PUBLISHER_CONFIRMED_RETRACTED"
  | "CONFLICTING_EVIDENCE"
  | "NEEDS_REVIEW";

export const INTEGRITY_LABELS: Record<string, string> = {
  NOT_ASSESSED: "غير مقيَّم",
  ACTIVE: "لا توجد إشارات سحب معروفة",
  CORRECTION_RECORD: "سجل تصحيح",
  RETRACTION_NOTICE_RECORD: "إشعار سحب",
  TITLE_HINT_RETRACTED: "مؤشر سحب من العنوان",
  SOURCE_FLAGGED_RETRACTED: "مسحوب حسب المصدر",
  PUBLISHER_CONFIRMED_RETRACTED: "سحب مؤكد من الناشر",
  CONFLICTING_EVIDENCE: "أدلة متعارضة",
  NEEDS_REVIEW: "يحتاج مراجعة",
};

const STYLES: Record<string, string> = {
  NOT_ASSESSED: "border-slate-200 bg-slate-50 text-slate-500",
  ACTIVE: "border-emerald-200 bg-emerald-50 text-emerald-700",
  CORRECTION_RECORD: "border-sky-200 bg-sky-50 text-sky-700",
  RETRACTION_NOTICE_RECORD: "border-orange-200 bg-orange-50 text-orange-700",
  TITLE_HINT_RETRACTED: "border-amber-200 bg-amber-50 text-amber-700",
  SOURCE_FLAGGED_RETRACTED: "border-red-200 bg-red-50 text-red-700",
  PUBLISHER_CONFIRMED_RETRACTED: "border-red-700 bg-red-700 text-white",
  CONFLICTING_EVIDENCE:
    "border-fuchsia-600 bg-fuchsia-600 text-white font-bold ring-2 ring-fuchsia-200 shadow-sm",
  NEEDS_REVIEW: "border-amber-300 bg-amber-100 text-amber-800",
};

export function integrityLabel(status: string | null | undefined): string {
  if (!status) return INTEGRITY_LABELS.NOT_ASSESSED;
  return INTEGRITY_LABELS[status] ?? status;
}

export function IntegrityBadge({
  status,
  notes,
  className,
}: {
  status: string | null | undefined;
  /** Provenance / conflict notes (source + checkedAt when available) */
  notes?: string | null;
  className?: string;
}) {
  const key = status || "NOT_ASSESSED";
  const prominent = key === "CONFLICTING_EVIDENCE";
  const Icon =
    key === "ACTIVE"
      ? ShieldCheck
      : key === "NOT_ASSESSED"
        ? ShieldQuestion
        : prominent
          ? AlertTriangle
          : ShieldAlert;

  const title =
    notes?.trim() ||
    (prominent ? "تعارض في الأدلة بين المصادر — يلزم التحقق اليدوي" : undefined);

  return (
    <div className="flex flex-col gap-0.5 min-w-0">
      <Badge
        variant="outline"
        title={title}
        className={cn(
          STYLES[key] ?? STYLES.NOT_ASSESSED,
          prominent && "px-2.5 py-1 text-[13px]",
          className
        )}
      >
        <Icon className={prominent ? "!size-4" : undefined} />
        {integrityLabel(key)}
      </Badge>
      {notes?.trim() ? (
        <span className="text-[10px] text-slate-500 leading-snug line-clamp-2" dir="ltr">
          {notes}
        </span>
      ) : null}
    </div>
  );
}
