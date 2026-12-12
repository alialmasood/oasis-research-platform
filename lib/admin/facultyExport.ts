import XLSX from "xlsx-js-style";
import { formatDate, formatNumber } from "@/lib/utils";
import {
  DEGREE_LABELS,
  type FacultyDegreeType,
  type FacultyListFilters,
  type FacultyMember,
} from "@/lib/admin/facultyTypes";

export type FacultyExportScope = "filtered" | "all";

const NAVY = "0F2744";
const thinBorder = {
  top: { style: "thin", color: { rgb: "CBD5E1" } },
  bottom: { style: "thin", color: { rgb: "CBD5E1" } },
  left: { style: "thin", color: { rgb: "CBD5E1" } },
  right: { style: "thin", color: { rgb: "CBD5E1" } },
};

const HEADERS = [
  "#",
  "الاسم",
  "اللقب العلمي",
  "البريد الجامعي",
  "التشكيل",
  "القسم",
  "التخصص العام",
  "التخصص الدقيق",
  "أعلى شهادة",
  "الشهادات",
  "سنة التعيين",
  "الجنس",
  "اكتمال الملف",
] as const;

function textStyle(options: {
  bold?: boolean;
  color?: string;
  size?: number;
  fill?: string;
  align?: "right" | "center";
  wrap?: boolean;
}) {
  return {
    font: {
      name: "Arial",
      sz: options.size ?? 10,
      bold: options.bold ?? false,
      color: { rgb: options.color ?? "1E293B" },
    },
    fill: { patternType: "solid", fgColor: { rgb: options.fill ?? "FFFFFF" } },
    alignment: {
      horizontal: options.align ?? "right",
      vertical: "center",
      wrapText: options.wrap ?? false,
      readingOrder: 2,
    },
    border: thinBorder,
  };
}

function cell(value: string, style: object) {
  return { v: value, t: "s" as const, s: style };
}

function blankCell() {
  return cell("", {
    font: { name: "Arial", sz: 10 },
    alignment: { horizontal: "center", vertical: "center", readingOrder: 2 },
  });
}

export function describeFacultyFilters(filters: FacultyListFilters): string {
  const parts: string[] = [];
  if (filters.search.trim()) parts.push(`البحث: ${filters.search.trim()}`);
  if (filters.entity) parts.push(`التشكيل: ${filters.entity}`);
  if (filters.department) parts.push(`القسم: ${filters.department}`);
  if (filters.degree && filters.degree in DEGREE_LABELS) {
    parts.push(`الشهادة: ${DEGREE_LABELS[filters.degree as FacultyDegreeType]}`);
  }
  if (filters.completion === "complete") parts.push("الملف: مكتمل");
  if (filters.completion === "incomplete") parts.push("الملف: غير مكتمل");
  return parts.length > 0 ? parts.join(" · ") : "بدون تصفية";
}

function scopeLabel(scope: FacultyExportScope): string {
  return scope === "all" ? "جميع التدريسيين المسجّلين" : "النتائج حسب التصفية الحالية";
}

function completionLabel(percent: number): string {
  return percent === 100 ? "مكتمل" : `${formatNumber(percent)}%`;
}

function completionColors(percent: number): { fill: string; color: string } {
  if (percent === 100) return { fill: "DCFCE7", color: "166534" };
  if (percent >= 66) return { fill: "FEF3C7", color: "92400E" };
  return { fill: "FEE2E2", color: "991B1B" };
}

function dash(value: string | number | null | undefined): string {
  if (value == null) return "—";
  const text = String(value).trim();
  return text || "—";
}

export function exportFacultyExcel(
  rows: FacultyMember[],
  filters: FacultyListFilters,
  scope: FacultyExportScope,
  generatedAt: string
) {
  const span = HEADERS.length;
  const dateLabel = formatDate(generatedAt, { year: "numeric", month: "long", day: "numeric" });
  const meta = `تاريخ التقرير: ${dateLabel} · ${scopeLabel(scope)} · ${formatNumber(rows.length)} تدريسي · ${describeFacultyFilters(filters)}`;
  const pad = () => Array.from({ length: span - 1 }, () => blankCell());
  const banner = (value: string, size: number, color: string, bold = true) =>
    cell(value, {
      font: { name: "Arial", sz: size, bold, color: { rgb: color } },
      alignment: { horizontal: "center", vertical: "center", wrapText: true, readingOrder: 2 },
    });

  const sheetRows: object[][] = [
    [banner("جامعة البصرة — واحة الباحث", 16, NAVY), ...pad()],
    [banner("سجل أعضاء هيئة التدريس", 13, "334155"), ...pad()],
    [banner(meta, 10, "64748B", false), ...pad()],
    Array.from({ length: span }, () => blankCell()),
    HEADERS.map((header) =>
      cell(header, textStyle({ bold: true, color: "FFFFFF", size: 11, fill: NAVY, align: "center" }))
    ),
  ];

  if (rows.length === 0) {
    sheetRows.push([
      cell("لا توجد سجلات مطابقة.", textStyle({ fill: "F8FAFC" })),
      ...Array.from({ length: span - 1 }, () => cell("", textStyle({ fill: "F8FAFC" }))),
    ]);
  } else {
    rows.forEach((member, index) => {
      const fill = index % 2 === 0 ? "FFFFFF" : "F8FAFC";
      const completion = completionColors(member.profileCompletePercent);
      const values = [
        formatNumber(index + 1),
        dash(member.displayName),
        dash(member.academicTitle),
        dash(member.email),
        dash(member.entity),
        dash(member.department),
        dash(member.generalSpecialization),
        dash(member.specificSpecialization),
        dash(member.highestDegree),
        formatNumber(member.degreesCount),
        member.appointmentYear != null ? formatNumber(member.appointmentYear) : "—",
        dash(member.gender),
        completionLabel(member.profileCompletePercent),
      ];
      sheetRows.push(
        values.map((value, colIndex) => {
          const isCompletion = colIndex === values.length - 1;
          const centered = colIndex === 0 || colIndex >= 8;
          return cell(
            value,
            textStyle({
              fill: isCompletion ? completion.fill : fill,
              color: isCompletion ? completion.color : "1E293B",
              bold: colIndex === 1 || isCompletion,
              align: centered ? "center" : "right",
              wrap: true,
            })
          );
        })
      );
    });
  }

  const worksheet = XLSX.utils.aoa_to_sheet(sheetRows);
  worksheet["!cols"] = [6, 28, 16, 32, 28, 22, 18, 18, 14, 12, 14, 10, 14].map((wch) => ({ wch }));
  worksheet["!merges"] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: span - 1 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: span - 1 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: span - 1 } },
    ...(rows.length === 0
      ? [{ s: { r: sheetRows.length - 1, c: 0 }, e: { r: sheetRows.length - 1, c: span - 1 } }]
      : []),
  ];
  worksheet["!rows"] = [{ hpt: 26 }, { hpt: 20 }, { hpt: 32 }];

  const workbook = XLSX.utils.book_new();
  workbook.Workbook = { Views: [{ RTL: true }] };
  XLSX.utils.book_append_sheet(workbook, worksheet, "التدريسيون");
  const stamp = generatedAt.slice(0, 10);
  const suffix = scope === "all" ? "all" : "filtered";
  XLSX.writeFile(workbook, `uob-faculty-${suffix}-${stamp}.xlsx`);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function exportFacultyPdf(
  rows: FacultyMember[],
  filters: FacultyListFilters,
  scope: FacultyExportScope,
  generatedAt: string
): boolean {
  const printWindow = window.open("", "_blank");
  if (!printWindow) return false;

  const dateLabel = formatDate(generatedAt, { year: "numeric", month: "long", day: "numeric" });
  const logoUrl = `${window.location.origin}/logo.png`;
  const body =
    rows.length === 0
      ? `<tr><td class="empty" colspan="${HEADERS.length}">لا توجد سجلات مطابقة.</td></tr>`
      : rows
          .map((member, index) => {
            const tone =
              member.profileCompletePercent === 100
                ? "ok"
                : member.profileCompletePercent >= 66
                  ? "mid"
                  : "low";
            const cells = [
              formatNumber(index + 1),
              dash(member.displayName),
              dash(member.academicTitle),
              dash(member.email),
              dash(member.entity),
              dash(member.department),
              dash(member.generalSpecialization),
              dash(member.specificSpecialization),
              dash(member.highestDegree),
              formatNumber(member.degreesCount),
              member.appointmentYear != null ? formatNumber(member.appointmentYear) : "—",
              dash(member.gender),
              completionLabel(member.profileCompletePercent),
            ];
            return `<tr>${cells
              .map((value, colIndex) => {
                const cls = [
                  colIndex === 0 || colIndex >= 8 ? "center" : "",
                  colIndex === 1 ? "name" : "",
                  colIndex === cells.length - 1 ? `completion ${tone}` : "",
                  colIndex === 3 ? "email" : "",
                ]
                  .filter(Boolean)
                  .join(" ");
                return `<td class="${cls}"${colIndex === 3 ? ' dir="ltr"' : ""}>${escapeHtml(value)}</td>`;
              })
              .join("")}</tr>`;
          })
          .join("");

  printWindow.document.write(`<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="UTF-8" />
  <title>سجل التدريسيين — جامعة البصرة</title>
  <style>
    @page { size: A4 landscape; margin: 8mm 7mm 10mm; }
    * { box-sizing: border-box; }
    html { background: #fff; color-scheme: light; }
    body {
      margin: 0;
      background: #fff;
      color: #1e293b;
      font-family: "Segoe UI", Tahoma, Arial, sans-serif;
      direction: rtl;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .mast {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      background: #0f2744;
      color: #fff;
      border-radius: 10px;
      padding: 12px 14px;
      margin-bottom: 8px;
    }
    .mast img { width: 48px; height: 48px; object-fit: contain; background: #fff; border-radius: 8px; padding: 3px; }
    .mast h1 { margin: 0; font-size: 18px; }
    .mast p { margin: 3px 0 0; font-size: 11px; opacity: 0.9; }
    .meta { margin: 0 0 10px; text-align: center; color: #64748b; font-size: 11px; }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 8.5px; }
    th, td { border: 1px solid #cbd5e1; padding: 4px 3px; vertical-align: top; text-align: right; overflow-wrap: anywhere; }
    th { background: #0f2744; color: #fff; text-align: center; font-weight: 700; }
    thead { display: table-header-group; }
    tr { break-inside: avoid; page-break-inside: avoid; }
    tbody tr:nth-child(even) td { background: #f8fafc; }
    td.center { text-align: center; }
    td.name { font-weight: 700; }
    td.email { direction: ltr; text-align: left; font-family: Consolas, "Segoe UI", monospace; }
    td.completion { font-weight: 700; text-align: center; }
    td.completion.ok { background: #dcfce7; color: #166534; }
    td.completion.mid { background: #fef3c7; color: #92400e; }
    td.completion.low { background: #fee2e2; color: #991b1b; }
    td.empty { text-align: center; color: #64748b; padding: 16px; }
    .foot { margin-top: 8px; text-align: center; color: #94a3b8; font-size: 10px; }
  </style>
</head>
<body>
  <header class="mast">
    <div>
      <h1>سجل أعضاء هيئة التدريس</h1>
      <p>جامعة البصرة — منصة واحة الباحث · ${escapeHtml(scopeLabel(scope))}</p>
    </div>
    <img src="${escapeHtml(logoUrl)}" alt="جامعة البصرة" />
  </header>
  <p class="meta">${escapeHtml(dateLabel)} · ${formatNumber(rows.length)} تدريسي · ${escapeHtml(describeFacultyFilters(scope === "all" ? { ...filters, search: "", entity: "", department: "", degree: "", completion: "all" } : filters))}</p>
  <table>
    <colgroup>
      <col style="width:4%" /><col style="width:12%" /><col style="width:8%" /><col style="width:13%" />
      <col style="width:11%" /><col style="width:9%" /><col style="width:8%" /><col style="width:8%" />
      <col style="width:7%" /><col style="width:5%" /><col style="width:6%" /><col style="width:4%" /><col style="width:5%" />
    </colgroup>
    <thead><tr>${HEADERS.map((header) => `<th>${escapeHtml(header)}</th>`).join("")}</tr></thead>
    <tbody>${body}</tbody>
  </table>
  <p class="foot">جامعة البصرة · واحة الباحث · ${escapeHtml(dateLabel)}</p>
</body>
</html>`);
  printWindow.document.close();
  printWindow.focus();
  setTimeout(() => printWindow.print(), 400);
  return true;
}
