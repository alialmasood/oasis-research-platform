"use client";

import { FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import type {
  ResearchIndicatorRow,
  ResearchIndicatorSourceMeta,
} from "@/lib/admin/researchIndicatorsShared";

export function ResearchIndicatorExportButton({
  meta,
  rows,
}: {
  meta: ResearchIndicatorSourceMeta;
  rows: ResearchIndicatorRow[];
}) {
  const exportExcel = async () => {
    const XLSX = await import("xlsx");
    const sheetRows = rows.map((row) => ({
      الترتيب: row.rank ?? "—",
      الاسم: row.name,
      "اللقب العلمي": row.academicTitle ?? "—",
      التشكيل: row.entity ?? "—",
      القسم: row.department ?? "—",
      [meta.primaryLabel]: row.hIndex ?? "—",
      [meta.citationsLabel]: row.citations ?? "—",
      [meta.publicationsLabel]: row.publications ?? "—",
      [meta.extraLabel]: row.extraValue ?? "—",
      الحالة: row.statusLabel,
    }));
    const worksheet = XLSX.utils.json_to_sheet(sheetRows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, meta.shortLabel);
    XLSX.writeFile(workbook, `${meta.label}.xlsx`);
  };

  return (
    <Button
      type="button"
      variant="outline"
      className="h-9 rounded-lg"
      onClick={() => void exportExcel()}
      disabled={rows.length === 0}
    >
      <FileSpreadsheet className="h-4 w-4" />
      تصدير Excel
    </Button>
  );
}
