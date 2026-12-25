import XLSX from "xlsx-js-style";
import { DEPARTMENTS_BY_ENTITY, isBranchUnit } from "@/lib/entities";
import { formatDate, formatNumber } from "@/lib/utils";
import type { FacultyExportScope } from "@/lib/admin/facultyExport";
import { describeFacultyFilters } from "@/lib/admin/facultyExport";
import type { FacultyListFilters, FacultyMember } from "@/lib/admin/facultyTypes";

const NAVY = "0F2744";
const thinBorder = {
  top: { style: "thin", color: { rgb: "CBD5E1" } },
  bottom: { style: "thin", color: { rgb: "CBD5E1" } },
  left: { style: "thin", color: { rgb: "CBD5E1" } },
  right: { style: "thin", color: { rgb: "CBD5E1" } },
};

export const FACULTY_REPORT_COLUMNS = [
  { key: "displayName", label: "الاسم", excelWidth: 28 },
  { key: "academicTitle", label: "اللقب العلمي", excelWidth: 16 },
  { key: "email", label: "البريد الجامعي", excelWidth: 32 },
  { key: "entity", label: "التشكيل", excelWidth: 28 },
  { key: "department", label: "القسم", excelWidth: 22 },
  { key: "generalSpecialization", label: "التخصص العام", excelWidth: 18 },
  { key: "specificSpecialization", label: "التخصص الدقيق", excelWidth: 18 },
  { key: "highestDegree", label: "أعلى شهادة", excelWidth: 14 },
  { key: "degreesCount", label: "الشهادات", excelWidth: 12 },
  { key: "appointmentYear", label: "سنة التعيين", excelWidth: 14 },
  { key: "gender", label: "الجنس", excelWidth: 10 },
  { key: "profileCompletePercent", label: "اكتمال الملف", excelWidth: 14 },
] as const;

export type FacultyReportColumnKey = (typeof FACULTY_REPORT_COLUMNS)[number]["key"];

const CENTERED = new Set<FacultyReportColumnKey>([
  "highestDegree",
  "degreesCount",
  "appointmentYear",
  "gender",
  "profileCompletePercent",
]);

export type FormationSummary = {
  entity: string;
  unitsLabel: string;
  researchers: number;
};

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

function dash(value: string | number | null | undefined): string {
  if (value == null) return "—";
  const text = String(value).trim();
  return text || "—";
}

function completionLabel(percent: number): string {
  return percent === 100 ? "مكتمل" : `${formatNumber(percent)}%`;
}

function completionColors(percent: number): { fill: string; color: string } {
  if (percent === 100) return { fill: "DCFCE7", color: "166534" };
  if (percent >= 66) return { fill: "FEF3C7", color: "92400E" };
  return { fill: "FEE2E2", color: "991B1B" };
}

function scopeLabel(scope: FacultyExportScope): string {
  return scope === "all" ? "جميع التدريسيين المسجّلين" : "النتائج حسب التصفية الحالية";
}

function unitPhrase(departments: number, branches: number): string {
  const parts: string[] = [];
  if (departments > 0) {
    parts.push(`${formatNumber(departments)} ${departments === 1 ? "قسم" : "أقسام"}`);
  }
  if (branches > 0) {
    parts.push(`${formatNumber(branches)} ${branches === 1 ? "فرع" : "فروع"}`);
  }
  return parts.length > 0 ? parts.join(" و ") : "0";
}

function unitNamesForEntity(
  entity: string,
  members: FacultyMember[],
  departmentsByEntity: Record<string, string[]> = DEPARTMENTS_BY_ENTITY
): string[] {
  if (entity !== "بدون تشكيل" && Object.prototype.hasOwnProperty.call(departmentsByEntity, entity)) {
    return [
      ...new Set(
        (departmentsByEntity[entity] ?? []).map((name) => name.trim()).filter(Boolean)
      ),
    ];
  }
  return [
    ...new Set(members.map((member) => member.department?.trim() || "").filter(Boolean)),
  ];
}

export function buildFormationSummaries(
  rows: FacultyMember[],
  departmentsByEntity: Record<string, string[]> = DEPARTMENTS_BY_ENTITY
): FormationSummary[] {
  const groups = new Map<string, FacultyMember[]>();
  for (const row of rows) {
    const entity = row.entity?.trim() || "بدون تشكيل";
    const list = groups.get(entity) ?? [];
    list.push(row);
    groups.set(entity, list);
  }

  return [...groups.entries()]
    .sort((a, b) => a[0].localeCompare(b[0], "ar"))
    .map(([entity, members]) => {
      const names = unitNamesForEntity(entity, members, departmentsByEntity);
      let departments = 0;
      let branches = 0;
      for (const name of names) {
        if (isBranchUnit(name, entity === "بدون تشكيل" ? undefined : entity)) branches += 1;
        else departments += 1;
      }
      return {
        entity,
        unitsLabel: unitPhrase(departments, branches),
        researchers: members.length,
      };
    });
}

function columnValue(member: FacultyMember, key: FacultyReportColumnKey): string {
  switch (key) {
    case "displayName":
      return dash(member.displayName);
    case "academicTitle":
      return dash(member.academicTitle);
    case "email":
      return dash(member.email);
    case "entity":
      return dash(member.entity);
    case "department":
      return dash(member.department);
    case "generalSpecialization":
      return dash(member.generalSpecialization);
    case "specificSpecialization":
      return dash(member.specificSpecialization);
    case "highestDegree":
      return dash(member.highestDegree);
    case "degreesCount":
      return formatNumber(member.degreesCount);
    case "appointmentYear":
      return member.appointmentYear != null ? formatNumber(member.appointmentYear) : "—";
    case "gender":
      return dash(member.gender);
    case "profileCompletePercent":
      return completionLabel(member.profileCompletePercent);
  }
}

function selectedColumns(keys: FacultyReportColumnKey[]) {
  const wanted = new Set(keys);
  return FACULTY_REPORT_COLUMNS.filter((column) => wanted.has(column.key));
}

function safeFileName(value: string): string {
  return value.replace(/[\\/:*?"<>|]/g, " ").replace(/\s+/g, " ").trim();
}

export function customReportFileTitle(
  rows: FacultyMember[],
  filters: FacultyListFilters,
  scope: FacultyExportScope
): string {
  const selected = scope === "filtered" ? filters.entity.trim() : "";
  if (selected) return safeFileName(selected) || "تقرير مخصص";

  const entities = [
    ...new Set(rows.map((row) => row.entity?.trim() || "").filter(Boolean)),
  ];
  if (entities.length === 1) return safeFileName(entities[0]) || "تقرير مخصص";
  if (rows.length > 0 && entities.length === 0) return "بدون تشكيل";
  return "كل التشكيلات";
}

export function exportFacultyCustomExcel(
  rows: FacultyMember[],
  columns: FacultyReportColumnKey[],
  filters: FacultyListFilters,
  scope: FacultyExportScope,
  generatedAt: string,
  departmentsByEntity: Record<string, string[]> = DEPARTMENTS_BY_ENTITY
) {
  const chosen = selectedColumns(columns);
  const headers = ["#", ...chosen.map((column) => column.label)];
  const span = Math.max(headers.length, 3);
  const summaries = buildFormationSummaries(rows, departmentsByEntity);
  const dateLabel = formatDate(generatedAt, { year: "numeric", month: "long", day: "numeric" });
  const meta = `تاريخ التقرير: ${dateLabel} · ${scopeLabel(scope)} · ${formatNumber(rows.length)} باحث · ${describeFacultyFilters(filters)}`;
  const pad = (count: number) => Array.from({ length: count }, () => blankCell());
  const banner = (value: string, size: number, color: string, bold = true) =>
    cell(value, {
      font: { name: "Arial", sz: size, bold, color: { rgb: color } },
      alignment: { horizontal: "center", vertical: "center", wrapText: true, readingOrder: 2 },
    });
  const summaryHead = textStyle({ bold: true, color: "FFFFFF", size: 11, fill: "1E3A8A", align: "center" });
  const summaryCell = textStyle({ fill: "EFF6FF", align: "center", wrap: true, bold: true });

  const sheetRows: object[][] = [
    [banner("جامعة البصرة — واحة الباحث", 16, NAVY), ...pad(span - 1)],
    [banner("تقرير مخصص — سجل أعضاء هيئة التدريس", 13, "334155"), ...pad(span - 1)],
    [banner(meta, 10, "64748B", false), ...pad(span - 1)],
    pad(span),
    [
      cell("اسم التشكيل", summaryHead),
      cell("عدد الأقسام أو الفروع", summaryHead),
      cell("عدد الباحثين المسجلين", summaryHead),
      ...pad(span - 3),
    ],
  ];

  if (summaries.length === 0) {
    sheetRows.push([
      cell("لا توجد تشكيلات مطابقة.", textStyle({ fill: "F8FAFC", align: "center" })),
      cell("", textStyle({ fill: "F8FAFC" })),
      cell("", textStyle({ fill: "F8FAFC" })),
      ...pad(span - 3),
    ]);
  } else {
    for (const summary of summaries) {
      sheetRows.push([
        cell(summary.entity, summaryCell),
        cell(summary.unitsLabel, summaryCell),
        cell(formatNumber(summary.researchers), summaryCell),
        ...pad(span - 3),
      ]);
    }
  }

  sheetRows.push(pad(span));
  sheetRows.push(
    headers
      .map((header) =>
        cell(header, textStyle({ bold: true, color: "FFFFFF", size: 11, fill: NAVY, align: "center" }))
      )
      .concat(pad(span - headers.length))
  );

  if (rows.length === 0) {
    sheetRows.push([
      cell("لا توجد سجلات مطابقة.", textStyle({ fill: "F8FAFC", align: "center" })),
      ...pad(span - 1),
    ]);
  } else {
    rows.forEach((member, index) => {
      const fill = index % 2 === 0 ? "FFFFFF" : "F8FAFC";
      const completion = completionColors(member.profileCompletePercent);
      const values = [formatNumber(index + 1), ...chosen.map((column) => columnValue(member, column.key))];
      sheetRows.push(
        values
          .map((value, colIndex) => {
            const key = colIndex === 0 ? null : chosen[colIndex - 1]?.key;
            const isCompletion = key === "profileCompletePercent";
            const centered = colIndex === 0 || (key != null && CENTERED.has(key));
            return cell(
              value,
              textStyle({
                fill: isCompletion ? completion.fill : fill,
                color: isCompletion ? completion.color : "1E293B",
                bold: key === "displayName" || isCompletion,
                align: centered ? "center" : "right",
                wrap: true,
              })
            );
          })
          .concat(pad(span - values.length))
      );
    });
  }

  const worksheet = XLSX.utils.aoa_to_sheet(sheetRows);
  worksheet["!cols"] = [6, ...chosen.map((column) => column.excelWidth), ...Array(Math.max(0, span - headers.length)).fill(14)].map(
    (wch) => ({ wch })
  );
  const merges = [0, 1, 2].map((row) => ({ s: { r: row, c: 0 }, e: { r: row, c: span - 1 } }));
  if (summaries.length === 0) {
    merges.push({ s: { r: 5, c: 0 }, e: { r: 5, c: 2 } });
  }
  if (rows.length === 0) {
    merges.push({
      s: { r: sheetRows.length - 1, c: 0 },
      e: { r: sheetRows.length - 1, c: span - 1 },
    });
  }
  worksheet["!merges"] = merges;
  worksheet["!rows"] = [{ hpt: 26 }, { hpt: 20 }, { hpt: 32 }];

  const workbook = XLSX.utils.book_new();
  workbook.Workbook = { Views: [{ RTL: true }] };
  XLSX.utils.book_append_sheet(workbook, worksheet, "تقرير مخصص");
  XLSX.writeFile(workbook, `${customReportFileTitle(rows, filters, scope)}.xlsx`);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function exportFacultyCustomPdf(
  rows: FacultyMember[],
  columns: FacultyReportColumnKey[],
  filters: FacultyListFilters,
  scope: FacultyExportScope,
  generatedAt: string,
  departmentsByEntity: Record<string, string[]> = DEPARTMENTS_BY_ENTITY
): boolean {
  const printWindow = window.open("", "_blank");
  if (!printWindow) return false;

  const chosen = selectedColumns(columns);
  const headers = ["#", ...chosen.map((column) => column.label)];
  const summaries = buildFormationSummaries(rows, departmentsByEntity);
  const fileTitle = customReportFileTitle(rows, filters, scope);
  const dateLabel = formatDate(generatedAt, { year: "numeric", month: "long", day: "numeric" });
  const logoUrl = `${window.location.origin}/logo.png`;
  const filterText = describeFacultyFilters(
    scope === "all"
      ? { ...filters, search: "", entity: "", department: "", degree: "", completion: "all" }
      : filters
  );

  const summaryBody =
    summaries.length === 0
      ? `<tr><td class="empty" colspan="3">لا توجد تشكيلات مطابقة.</td></tr>`
      : summaries
          .map(
            (summary) => `<tr>
              <td class="name">${escapeHtml(summary.entity)}</td>
              <td class="center">${escapeHtml(summary.unitsLabel)}</td>
              <td class="center" dir="ltr">${formatNumber(summary.researchers)}</td>
            </tr>`
          )
          .join("");

  const detailBody =
    rows.length === 0
      ? `<tr><td class="empty" colspan="${headers.length}">لا توجد سجلات مطابقة.</td></tr>`
      : rows
          .map((member, index) => {
            const tone =
              member.profileCompletePercent === 100
                ? "ok"
                : member.profileCompletePercent >= 66
                  ? "mid"
                  : "low";
            const cells = [formatNumber(index + 1), ...chosen.map((column) => columnValue(member, column.key))];
            return `<tr>${cells
              .map((value, colIndex) => {
                const key = colIndex === 0 ? null : chosen[colIndex - 1]?.key;
                const cls = [
                  colIndex === 0 || (key != null && CENTERED.has(key)) ? "center" : "",
                  key === "displayName" ? "name" : "",
                  key === "profileCompletePercent" ? `completion ${tone}` : "",
                  key === "email" ? "email" : "",
                ]
                  .filter(Boolean)
                  .join(" ");
                return `<td class="${cls}"${key === "email" ? ' dir="ltr"' : ""}>${escapeHtml(value)}</td>`;
              })
              .join("")}</tr>`;
          })
          .join("");

  const share = Math.max(8, Math.floor(96 / Math.max(headers.length, 1)));
  const colgroup = headers
    .map((_, index) => `<col style="width:${index === 0 ? 4 : share}%" />`)
    .join("");

  printWindow.document.write(`<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(fileTitle)}</title>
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
    h2 { margin: 0 0 6px; font-size: 13px; color: #0f2744; }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 8.5px; margin-bottom: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 4px 3px; vertical-align: top; text-align: right; overflow-wrap: anywhere; }
    th { background: #0f2744; color: #fff; text-align: center; font-weight: 700; }
    table.summary th { background: #1e3a8a; }
    table.summary td { background: #eff6ff; text-align: center; font-size: 11px; }
    thead { display: table-header-group; }
    tr { break-inside: avoid; page-break-inside: avoid; }
    tbody tr:nth-child(even) td { background: #f8fafc; }
    table.summary tbody tr:nth-child(even) td { background: #dbeafe; }
    td.center { text-align: center; }
    td.name { font-weight: 700; text-align: right; }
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
      <h1>تقرير مخصص — سجل أعضاء هيئة التدريس</h1>
      <p>جامعة البصرة — منصة واحة الباحث · ${escapeHtml(scopeLabel(scope))}</p>
    </div>
    <img src="${escapeHtml(logoUrl)}" alt="جامعة البصرة" />
  </header>
  <p class="meta">${escapeHtml(dateLabel)} · ${formatNumber(rows.length)} باحث · ${escapeHtml(filterText)}</p>
  <h2>ملخص التشكيلات</h2>
  <table class="summary">
    <colgroup><col style="width:46%" /><col style="width:27%" /><col style="width:27%" /></colgroup>
    <thead>
      <tr>
        <th>اسم التشكيل</th>
        <th>عدد الأقسام أو الفروع</th>
        <th>عدد الباحثين المسجلين</th>
      </tr>
    </thead>
    <tbody>${summaryBody}</tbody>
  </table>
  <h2>سجل التدريسيين</h2>
  <table>
    <colgroup>${colgroup}</colgroup>
    <thead><tr>${headers.map((header) => `<th>${escapeHtml(header)}</th>`).join("")}</tr></thead>
    <tbody>${detailBody}</tbody>
  </table>
  <p class="foot">جامعة البصرة · واحة الباحث · ${escapeHtml(dateLabel)}</p>
</body>
</html>`);
  printWindow.document.close();
  printWindow.focus();
  setTimeout(() => printWindow.print(), 400);
  return true;
}
