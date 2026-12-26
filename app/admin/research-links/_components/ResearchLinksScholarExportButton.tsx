"use client";

import { FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ResearchLinksRow } from "@/lib/admin/researchLinksShared";

export function ResearchLinksScholarExportButton({
  rows,
}: {
  rows: ResearchLinksRow[];
}) {
  const exportExcel = async () => {
    const XLSX = await import("xlsx");
    const sheetRows = rows
      .filter((row) => Boolean(row.essential.googleScholar?.href))
      .map((row) => ({
        الاسم: row.name,
        "البريد الإلكتروني": row.email,
        "رابط سكولار": row.essential.googleScholar?.href ?? "",
      }));
    const worksheet = XLSX.utils.json_to_sheet(sheetRows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "روابط سكولار");
    XLSX.writeFile(workbook, "روابط-سكولار.xlsx");
  };

  const count = rows.filter((row) => Boolean(row.essential.googleScholar?.href)).length;

  return (
    <Button
      type="button"
      variant="outline"
      className="h-9 rounded-lg max-sm:px-3"
      onClick={() => void exportExcel()}
      disabled={count === 0}
    >
      <FileSpreadsheet className="h-4 w-4" />
      تصدير روابط سكولار
    </Button>
  );
}
