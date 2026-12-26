"use client";

import { FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  ESSENTIAL_LINK_KEYS,
  ESSENTIAL_LINK_META,
  type ResearchLinksRow,
} from "@/lib/admin/researchLinksShared";

export function ResearchLinksExportButton({ rows }: { rows: ResearchLinksRow[] }) {
  const exportExcel = async () => {
    const XLSX = await import("xlsx");
    const sheetRows = rows.map((row) => ({
      الاسم: row.name,
      "اللقب العلمي": row.academicTitle ?? "—",
      التشكيل: row.entity ?? "—",
      القسم: row.department ?? "—",
      الحالة: row.complete ? "مكتملة" : "غير مكتملة",
      "عدد الروابط الأساسية": row.essentialCount,
      ...Object.fromEntries(
        ESSENTIAL_LINK_KEYS.map((key) => [
          ESSENTIAL_LINK_META[key].label,
          row.essential[key]?.href ?? "—",
        ])
      ),
      "الروابط غير الأساسية":
        row.secondary.length === 0
          ? "—"
          : row.secondary.map((item) => `${item.label}: ${item.href}`).join(" | "),
    }));
    const worksheet = XLSX.utils.json_to_sheet(sheetRows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "الروابط البحثية");
    XLSX.writeFile(workbook, "الروابط-البحثية.xlsx");
  };

  return (
    <Button
      type="button"
      variant="outline"
      className="h-9 rounded-lg max-sm:px-3"
      onClick={() => void exportExcel()}
      disabled={rows.length === 0}
    >
      <FileSpreadsheet className="h-4 w-4" />
      تصدير Excel
    </Button>
  );
}
