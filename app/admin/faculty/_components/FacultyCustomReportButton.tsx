"use client";

import { useState } from "react";
import { ChevronDown, FileSpreadsheet, FileText, Loader2, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { FacultyListFilters, FacultyMember } from "@/lib/admin/facultyTypes";
import type { FacultyExportScope } from "@/lib/admin/facultyExport";
import {
  FACULTY_REPORT_COLUMNS,
  type FacultyReportColumnKey,
} from "@/lib/admin/facultyCustomReport";

interface FacultyCustomReportButtonProps {
  filters: FacultyListFilters;
}

const ALL_KEYS = FACULTY_REPORT_COLUMNS.map((column) => column.key);

export function FacultyCustomReportButton({ filters }: FacultyCustomReportButtonProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [columns, setColumns] = useState<FacultyReportColumnKey[]>(ALL_KEYS);

  const toggle = (key: FacultyReportColumnKey) => {
    setColumns((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key]
    );
  };

  const run = async (format: "excel" | "pdf", scope: FacultyExportScope) => {
    if (busy) return;
    if (columns.length === 0) {
      setError("اختر عموداً واحداً على الأقل.");
      return;
    }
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
        departmentsByEntity?: Record<string, string[]>;
      };
      if (!data.rows || !data.generatedAt || !data.filters) throw new Error("export");
      const exporter = await import("@/lib/admin/facultyCustomReport");
      const ordered = FACULTY_REPORT_COLUMNS.map((column) => column.key).filter((key) =>
        columns.includes(key)
      );
      if (format === "excel") {
        exporter.exportFacultyCustomExcel(
          data.rows,
          ordered,
          data.filters,
          scope,
          data.generatedAt,
          data.departmentsByEntity
        );
        setOpen(false);
        return;
      }
      const opened = exporter.exportFacultyCustomPdf(
        data.rows,
        ordered,
        data.filters,
        scope,
        data.generatedAt,
        data.departmentsByEntity
      );
      if (!opened) setError("اسمح بالنوافذ المنبثقة لحفظ ملف PDF.");
      else setOpen(false);
    } catch {
      setError("تعذر تصدير التقرير. حاول مرة أخرى.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex shrink-0 flex-col items-stretch gap-1">
      <Button
        type="button"
        disabled={busy}
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
        className="h-9 rounded-lg bg-primary px-3 text-white hover:bg-blue-700"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <SlidersHorizontal className="h-4 w-4" />}
        تقرير مخصص
        <ChevronDown className="h-3.5 w-3.5 opacity-80" />
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto text-right sm:max-w-lg" dir="rtl">
          <DialogHeader className="text-right sm:text-right">
            <DialogTitle>تقرير مخصص</DialogTitle>
            <DialogDescription>
              أظهر أو أخفِ أعمدة السجل. يظهر في بداية التقرير اسم التشكيل، وعدد الأقسام أو الفروع، وعدد الباحثين المسجلين.
            </DialogDescription>
          </DialogHeader>

          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-slate-800">أعمدة الجدول</p>
            <div className="flex gap-1">
              <Button type="button" variant="ghost" size="sm" className="h-8 px-2" onClick={() => setColumns(ALL_KEYS)}>
                إظهار الكل
              </Button>
              <Button type="button" variant="ghost" size="sm" className="h-8 px-2" onClick={() => setColumns([])}>
                إخفاء الكل
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {FACULTY_REPORT_COLUMNS.map((column) => (
              <label
                key={column.key}
                className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-2 text-sm text-slate-800"
              >
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-primary"
                  checked={columns.includes(column.key)}
                  onChange={() => toggle(column.key)}
                />
                {column.label}
              </label>
            ))}
          </div>

          {error ? <p className="text-sm text-red-600">{error}</p> : null}

          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => void run("excel", "filtered")}>
              <FileSpreadsheet className="text-emerald-700" />
              Excel المصفّى
            </Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => void run("pdf", "filtered")}>
              <FileText className="text-rose-700" />
              PDF المصفّى
            </Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => void run("excel", "all")}>
              <FileSpreadsheet className="text-emerald-700" />
              Excel الكل
            </Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => void run("pdf", "all")}>
              <FileText className="text-rose-700" />
              PDF الكل
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
