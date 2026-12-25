"use client";

import { useState } from "react";
import { ChevronDown, FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { FacultyGeneralReport } from "@/lib/admin/facultyGeneralReport";

export function FacultyGeneralReportButton() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (format: "excel" | "pdf") => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/faculty/general-report", {
        credentials: "include",
        cache: "no-store",
      });
      if (!response.ok) throw new Error("report");
      const report = (await response.json()) as FacultyGeneralReport;
      if (
        !report.generatedAt ||
        !Array.isArray(report.formations) ||
        !Array.isArray(report.formationPerformance)
      ) {
        throw new Error("report");
      }
      const exporter = await import("@/lib/admin/facultyGeneralReport");
      if (format === "excel") {
        exporter.exportFacultyGeneralExcel(report);
        return;
      }
      const opened = exporter.exportFacultyGeneralPdf(report);
      if (!opened) setError("اسمح بالنوافذ المنبثقة لحفظ ملف PDF.");
    } catch {
      setError("تعذر تصدير التقرير العام. حاول مرة أخرى.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex shrink-0 flex-col items-stretch gap-1">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            disabled={busy}
            className="h-9 rounded-lg bg-primary px-3 text-white hover:bg-blue-700"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
            تقرير عام
            <ChevronDown className="h-3.5 w-3.5 opacity-80" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem disabled={busy} onSelect={() => void run("excel")}>
            <FileSpreadsheet className="text-emerald-700" />
            Excel
          </DropdownMenuItem>
          <DropdownMenuItem disabled={busy} onSelect={() => void run("pdf")}>
            <FileText className="text-rose-700" />
            PDF
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {error ? <p className="max-w-44 text-xs text-red-600">{error}</p> : null}
    </div>
  );
}
