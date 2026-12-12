"use client";

import { useState } from "react";
import { ChevronDown, FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { FacultyListFilters, FacultyMember } from "@/lib/admin/facultyTypes";
import type { FacultyExportScope } from "@/lib/admin/facultyExport";

interface FacultyExportButtonProps {
  filters: FacultyListFilters;
}

export function FacultyExportButton({ filters }: FacultyExportButtonProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (format: "excel" | "pdf", scope: FacultyExportScope) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const params = new URLSearchParams({ scope });
      if (scope === "filtered") {
        if (filters.search.trim()) params.set("q", filters.search.trim());
        if (filters.entity) params.set("entity", filters.entity);
        if (filters.department) params.set("department", filters.department);
        if (filters.degree) params.set("degree", filters.degree);
        if (filters.completion && filters.completion !== "all") {
          params.set("completion", filters.completion);
        }
      }
      const response = await fetch(`/api/admin/faculty/export?${params.toString()}`, {
        credentials: "include",
        cache: "no-store",
      });
      if (!response.ok) throw new Error("export");
      const data = (await response.json()) as {
        rows?: FacultyMember[];
        generatedAt?: string;
        filters?: FacultyListFilters;
      };
      if (!data.rows || !data.generatedAt || !data.filters) throw new Error("export");
      const exporter = await import("@/lib/admin/facultyExport");
      if (format === "excel") {
        exporter.exportFacultyExcel(data.rows, data.filters, scope, data.generatedAt);
        return;
      }
      const opened = exporter.exportFacultyPdf(data.rows, data.filters, scope, data.generatedAt);
      if (!opened) setError("اسمح بالنوافذ المنبثقة لحفظ ملف PDF.");
    } catch {
      setError("تعذر تصدير الجدول. حاول مرة أخرى.");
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
            className="h-9 rounded-lg bg-[#2563EB] px-3 text-white hover:bg-[#1d4ed8]"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
            تصدير
            <ChevronDown className="h-3.5 w-3.5 opacity-80" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel>حسب التصفية الحالية</DropdownMenuLabel>
          <DropdownMenuItem disabled={busy} onSelect={() => void run("excel", "filtered")}>
            <FileSpreadsheet className="text-emerald-700" />
            Excel المصفّى
          </DropdownMenuItem>
          <DropdownMenuItem disabled={busy} onSelect={() => void run("pdf", "filtered")}>
            <FileText className="text-rose-700" />
            PDF المصفّى
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>كل التدريسيين</DropdownMenuLabel>
          <DropdownMenuItem disabled={busy} onSelect={() => void run("excel", "all")}>
            <FileSpreadsheet className="text-emerald-700" />
            Excel الكل
          </DropdownMenuItem>
          <DropdownMenuItem disabled={busy} onSelect={() => void run("pdf", "all")}>
            <FileText className="text-rose-700" />
            PDF الكل
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {error ? <p className="max-w-56 text-[11px] text-red-600">{error}</p> : null}
    </div>
  );
}
