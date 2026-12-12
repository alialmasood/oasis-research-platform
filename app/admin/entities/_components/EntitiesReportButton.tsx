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
import type { EntitiesReport } from "@/lib/admin/entitiesReportModel";

async function loadEntitiesReport(): Promise<EntitiesReport> {
  const response = await fetch("/api/admin/entities/report", {
    credentials: "include",
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error("report");
  }
  const data = (await response.json()) as { report?: EntitiesReport };
  if (!data.report) throw new Error("report");
  return data.report;
}

export function EntitiesReportButton() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (format: "excel" | "pdf") => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const report = await loadEntitiesReport();
      const exporter = await import("@/lib/admin/entitiesReportExport");
      if (format === "excel") {
        exporter.exportEntitiesReportExcel(report);
        return;
      }
      const opened = exporter.exportEntitiesReportPdf(report);
      if (!opened) {
        setError("اسمح بالنوافذ المنبثقة لحفظ التقرير بصيغة PDF.");
      }
    } catch {
      setError("تعذر إعداد التقرير. حاول مرة أخرى.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex shrink-0 flex-col items-stretch gap-1.5 sm:items-end">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            disabled={busy}
            className="h-9 rounded-lg bg-[#2563EB] px-3 text-white hover:bg-[#1d4ed8]"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
            تقرير
            <ChevronDown className="h-3.5 w-3.5 opacity-80" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuItem disabled={busy} onSelect={() => void run("excel")}>
            <FileSpreadsheet className="text-emerald-700" />
            تصدير Excel
          </DropdownMenuItem>
          <DropdownMenuItem disabled={busy} onSelect={() => void run("pdf")}>
            <FileText className="text-rose-700" />
            تصدير PDF
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {error ? <p className="text-[11px] text-red-600">{error}</p> : null}
    </div>
  );
}
