import XLSX from "xlsx-js-style";
import { formatDate, formatNumber } from "@/lib/utils";
import {
  ENTITY_KIND_LABEL,
  UNIT_KIND_LABEL,
  countActiveResearchers,
  countResearchers,
  countUnits,
  type EntitiesReport,
  type EntitiesReportGroup,
  type EntitiesReportPerson,
  type EntityKind,
  type UnitKind,
} from "@/lib/admin/entitiesReportModel";

const NAVY = "0F2744";
const BLUE = "1D4ED8";
const INDIGO = "4338CA";
const AMBER = "B45309";
const ROSE = "9F1239";

const thinBorder = {
  top: { style: "thin", color: { rgb: "CBD5E1" } },
  bottom: { style: "thin", color: { rgb: "CBD5E1" } },
  left: { style: "thin", color: { rgb: "CBD5E1" } },
  right: { style: "thin", color: { rgb: "CBD5E1" } },
};

type Align = "right" | "center";

function textStyle(options: {
  bold?: boolean;
  color?: string;
  size?: number;
  fill?: string;
  align?: Align;
  wrap?: boolean;
}) {
  return {
    font: {
      name: "Arial",
      sz: options.size ?? 10,
      bold: options.bold ?? false,
      color: { rgb: options.color ?? "1E293B" },
    },
    fill: {
      patternType: "solid",
      fgColor: { rgb: options.fill ?? "FFFFFF" },
    },
    alignment: {
      horizontal: options.align ?? "right",
      vertical: "center",
      wrapText: options.wrap ?? false,
      readingOrder: 2,
    },
    border: thinBorder,
  };
}

function bannerStyle(size: number, color: string, bold = true) {
  return {
    font: { name: "Arial", sz: size, bold, color: { rgb: color } },
    alignment: { horizontal: "center", vertical: "center", readingOrder: 2, wrapText: true },
  };
}

function cell(value: string | number, style: object) {
  return {
    v: value,
    t: typeof value === "number" ? "n" : "s",
    s: style,
  };
}

function reportDate(report: EntitiesReport): string {
  return formatDate(report.generatedAt, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function fileStamp(report: EntitiesReport): string {
  return report.generatedAt.slice(0, 10);
}

function peopleNames(people: EntitiesReportPerson[]): string {
  if (people.length === 0) return "—";
  return people
    .map((person) => (person.isActive ? person.name : `${person.name} (معطّل)`))
    .join("\n");
}

function kindFill(kind: EntityKind): string {
  if (kind === "college") return "EFF6FF";
  if (kind === "center") return "EEF2FF";
  if (kind === "other") return "FFFBEB";
  return "FFF1F2";
}

function unitFill(kind: UnitKind): string {
  if (kind === "department") return "F0F9FF";
  if (kind === "branch") return "F0FDFA";
  return "FFFBEB";
}

function kindColor(kind: EntityKind): string {
  if (kind === "college") return BLUE;
  if (kind === "center") return INDIGO;
  if (kind === "other") return AMBER;
  return ROSE;
}

function appendSheet(
  workbook: XLSX.WorkBook,
  name: string,
  rows: object[][],
  widths: number[],
  merges: { s: { r: number; c: number }; e: { r: number; c: number } }[],
  heights?: { row: number; hpt: number }[]
) {
  const worksheet = XLSX.utils.aoa_to_sheet(rows);
  worksheet["!cols"] = widths.map((wch) => ({ wch }));
  worksheet["!merges"] = merges;
  if (heights?.length) {
    const rowMeta: { hpt?: number }[] = [];
    for (const height of heights) rowMeta[height.row] = { hpt: height.hpt };
    worksheet["!rows"] = rowMeta;
  }
  XLSX.utils.book_append_sheet(workbook, worksheet, name);
}

function blankCell() {
  return cell("", bannerStyle(10, "64748B", false));
}

function bannerRows(title: string, subtitle: string, meta: string, span: number) {
  const pad = () => Array.from({ length: span - 1 }, () => blankCell());
  return [
    [cell(title, bannerStyle(16, NAVY)), ...pad()],
    [cell(subtitle, bannerStyle(12, "334155")), ...pad()],
    [cell(meta, bannerStyle(10, "64748B", false)), ...pad()],
    Array.from({ length: span }, () => blankCell()),
  ];
}

function listedTotals(groups: EntitiesReportGroup[]) {
  return {
    departments: groups.reduce((sum, group) => sum + countUnits(group, "department"), 0),
    branches: groups.reduce((sum, group) => sum + countUnits(group, "branch"), 0),
    researchers: groups.reduce((sum, group) => sum + countResearchers(group), 0),
    active: groups.reduce((sum, group) => sum + countActiveResearchers(group), 0),
  };
}

function headerRow(headers: string[]) {
  return headers.map((header) =>
    cell(
      header,
      textStyle({ bold: true, color: "FFFFFF", size: 11, fill: NAVY, align: "center" })
    )
  );
}

function summaryGroups(report: EntitiesReport): EntitiesReportGroup[] {
  return report.groups.filter(
    (group) => group.kind !== "external" || countResearchers(group) > 0
  );
}

export function exportEntitiesReportExcel(report: EntitiesReport) {
  const dateLabel = reportDate(report);
  const meta = `تاريخ التقرير: ${dateLabel} · الباحثون المسجّلون: ${formatNumber(report.totals.researchers)} · النشطون: ${formatNumber(report.totals.activeResearchers)}`;
  const workbook = XLSX.utils.book_new();
  workbook.Workbook = { Views: [{ RTL: true }] };

  const summarySpan = 7;
  const summaryHeader = ["#", "التشكيل", "النوع", "الأقسام", "الفروع", "الباحثون", "النشطون"];
  const listed = summaryGroups(report);
  const summaryBody = listed.map((group, index) => {
    const fill = kindFill(group.kind);
    const style = textStyle({ fill, wrap: true });
    const center = textStyle({ fill, align: "center" });
    const nameStyle = textStyle({ fill, bold: true, color: kindColor(group.kind), wrap: true });
    return [
      cell(formatNumber(index + 1), center),
      cell(group.name, nameStyle),
      cell(ENTITY_KIND_LABEL[group.kind], center),
      cell(formatNumber(countUnits(group, "department")), center),
      cell(formatNumber(countUnits(group, "branch")), center),
      cell(formatNumber(countResearchers(group)), center),
      cell(formatNumber(countActiveResearchers(group)), center),
    ];
  });
  const totals = listedTotals(listed);
  const totalFill = "E2E8F0";
  const totalStyle = textStyle({ fill: totalFill, bold: true, align: "center" });
  const summaryTotal = [
    cell("", totalStyle),
    cell("المجموع", textStyle({ fill: totalFill, bold: true })),
    cell("", totalStyle),
    cell(formatNumber(totals.departments), totalStyle),
    cell(formatNumber(totals.branches), totalStyle),
    cell(formatNumber(totals.researchers), totalStyle),
    cell(formatNumber(totals.active), totalStyle),
  ];
  const summaryRows = [
    ...bannerRows("جامعة البصرة — واحة الباحث", "تقرير التشكيلات التنظيمية والباحثين المسجّلين", meta, summarySpan),
    headerRow(summaryHeader),
    ...summaryBody,
    summaryTotal,
    [
      cell(
        "يشمل التقرير دليل الكليات والمراكز والأقسام والفروع، مع أسماء الباحثين المسجّلين. من لا يطابق الدليل يظهر ضمن «غير مصنّف» أو «خارج الدليل».",
        { ...bannerStyle(9, "64748B", false), alignment: { horizontal: "right", vertical: "center", wrapText: true, readingOrder: 2 } }
      ),
    ],
  ];
  appendSheet(
    workbook,
    "الملخص",
    summaryRows,
    [6, 42, 16, 12, 12, 14, 12],
    [
      { s: { r: 0, c: 0 }, e: { r: 0, c: summarySpan - 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: summarySpan - 1 } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: summarySpan - 1 } },
      { s: { r: summaryRows.length - 1, c: 0 }, e: { r: summaryRows.length - 1, c: summarySpan - 1 } },
    ],
    [
      { row: 0, hpt: 26 },
      { row: 1, hpt: 20 },
      { row: summaryRows.length - 1, hpt: 32 },
    ]
  );

  const unitSpan = 7;
  const unitRows: object[][] = [
    ...bannerRows("جامعة البصرة — واحة الباحث", "الأقسام والفروع وأسماء الباحثين", meta, unitSpan),
    headerRow(["#", "التشكيل", "نوع التشكيل", "الوحدة", "نوع الوحدة", "العدد", "أسماء الباحثين"]),
  ];
  const unitHeights: { row: number; hpt: number }[] = [
    { row: 0, hpt: 26 },
    { row: 1, hpt: 20 },
  ];
  let unitIndex = 0;
  for (const group of listed) {
    const visibleUnits =
      group.units.length > 0
        ? group.units
        : [
            {
              name: "—",
              kind: "unclassified" as const,
              researchers: [],
            },
          ];
    for (const unit of visibleUnits) {
      unitIndex += 1;
      const fill = unitFill(unit.kind);
      const names = peopleNames(unit.researchers);
      unitRows.push([
        cell(formatNumber(unitIndex), textStyle({ fill, align: "center" })),
        cell(group.name, textStyle({ fill, bold: true, color: kindColor(group.kind), wrap: true })),
        cell(ENTITY_KIND_LABEL[group.kind], textStyle({ fill, align: "center" })),
        cell(unit.name, textStyle({ fill, wrap: true })),
        cell(UNIT_KIND_LABEL[unit.kind], textStyle({ fill, align: "center" })),
        cell(formatNumber(unit.researchers.length), textStyle({ fill, align: "center", bold: true })),
        cell(names, textStyle({ fill, wrap: true })),
      ]);
      const lines = names === "—" ? 1 : names.split("\n").length;
      unitHeights.push({
        row: unitRows.length - 1,
        hpt: Math.min(20 + Math.max(0, lines - 1) * 14, 300),
      });
    }
  }
  appendSheet(
    workbook,
    "الوحدات",
    unitRows,
    [6, 36, 16, 32, 14, 10, 48],
    [
      { s: { r: 0, c: 0 }, e: { r: 0, c: unitSpan - 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: unitSpan - 1 } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: unitSpan - 1 } },
    ],
    unitHeights
  );

  const rosterSpan = 8;
  const rosterRows: object[][] = [
    ...bannerRows("جامعة البصرة — واحة الباحث", "كشف أسماء الباحثين المسجّلين", meta, rosterSpan),
    headerRow(["#", "الاسم", "اللقب العلمي", "الحالة", "التشكيل", "نوع التشكيل", "الوحدة", "نوع الوحدة"]),
  ];
  report.roster.forEach((row, index) => {
    const fill = index % 2 === 0 ? "FFFFFF" : "F8FAFC";
    const statusFill = row.isActive ? "DCFCE7" : "F1F5F9";
    const statusColor = row.isActive ? "166534" : "475569";
    rosterRows.push([
      cell(formatNumber(index + 1), textStyle({ fill, align: "center" })),
      cell(row.name, textStyle({ fill, bold: true, wrap: true })),
      cell(row.academicTitle || "—", textStyle({ fill, wrap: true })),
      cell(row.isActive ? "نشط" : "معطّل", textStyle({ fill: statusFill, align: "center", bold: true, color: statusColor })),
      cell(row.entity, textStyle({ fill, wrap: true })),
      cell(ENTITY_KIND_LABEL[row.entityKind], textStyle({ fill, align: "center", color: kindColor(row.entityKind) })),
      cell(row.unit, textStyle({ fill, wrap: true })),
      cell(UNIT_KIND_LABEL[row.unitKind], textStyle({ fill, align: "center" })),
    ]);
  });
  if (report.roster.length === 0) {
    rosterRows.push([
      cell("لا يوجد باحثون مسجّلون.", textStyle({ fill: "F8FAFC" })),
      ...Array.from({ length: rosterSpan - 1 }, () => cell("", textStyle({ fill: "F8FAFC" }))),
    ]);
  }
  appendSheet(
    workbook,
    "الباحثون",
    rosterRows,
    [6, 32, 18, 12, 36, 16, 28, 14],
    [
      { s: { r: 0, c: 0 }, e: { r: 0, c: rosterSpan - 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: rosterSpan - 1 } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: rosterSpan - 1 } },
      ...(report.roster.length === 0
        ? [{ s: { r: rosterRows.length - 1, c: 0 }, e: { r: rosterRows.length - 1, c: rosterSpan - 1 } }]
        : []),
    ],
    [
      { row: 0, hpt: 26 },
      { row: 1, hpt: 20 },
    ]
  );

  XLSX.writeFile(workbook, `uob-entities-report-${fileStamp(report)}.xlsx`);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function namesHtml(people: EntitiesReportPerson[]): string {
  if (people.length === 0) return `<span class="muted">—</span>`;
  return people
    .map((person) => {
      const status = person.isActive ? "" : ` <span class="tag">معطّل</span>`;
      return `<div class="${person.isActive ? "person" : "person inactive"}">${escapeHtml(person.name)}${status}</div>`;
    })
    .join("");
}

export function buildPdfHtml(report: EntitiesReport, logoUrl: string): string {
  const dateLabel = reportDate(report);
  const listed = summaryGroups(report);
  const kpi = [
    ["الكليات", report.totals.colleges, "college"],
    ["المراكز", report.totals.centers, "center"],
    ["تشكيلات أخرى", report.totals.others, "other"],
    ["الأقسام", report.totals.departments, "dept"],
    ["الفروع", report.totals.branches, "branch"],
    ["الباحثون", report.totals.researchers, "people"],
    ["النشطون", report.totals.activeResearchers, "active"],
  ] as const;

  const totals = listedTotals(listed);
  const summaryRows = listed
    .map((group, index) => {
      return `<tr class="kind-${group.kind}">
        <td class="num" lang="en">${formatNumber(index + 1)}</td>
        <td class="strong">${escapeHtml(group.name)}</td>
        <td class="center">${escapeHtml(ENTITY_KIND_LABEL[group.kind])}</td>
        <td class="num" lang="en">${formatNumber(countUnits(group, "department"))}</td>
        <td class="num" lang="en">${formatNumber(countUnits(group, "branch"))}</td>
        <td class="num" lang="en">${formatNumber(countResearchers(group))}</td>
        <td class="num" lang="en">${formatNumber(countActiveResearchers(group))}</td>
      </tr>`;
    })
    .join("");

  const detail = listed
    .map((group) => {
      const head = `<header class="entity-head kind-${group.kind}">
        <h3>${escapeHtml(group.name)}</h3>
        <p>${escapeHtml(ENTITY_KIND_LABEL[group.kind])} · ${formatNumber(countUnits(group, "department"))} قسم · ${formatNumber(countUnits(group, "branch"))} فرع · ${formatNumber(countResearchers(group))} باحث</p>
      </header>`;
      if (group.units.length === 0) {
        return `<section class="entity">${head}<p class="empty">لا توجد أقسام أو فروع، ولا باحثون مسجّلون.</p></section>`;
      }
      const rows = group.units
        .map((unit, index) => {
          return `<tr class="unit-${unit.kind}">
            <td class="num" lang="en">${formatNumber(index + 1)}</td>
            <td>${escapeHtml(unit.name)}</td>
            <td class="center">${escapeHtml(UNIT_KIND_LABEL[unit.kind])}</td>
            <td class="num" lang="en">${formatNumber(unit.researchers.length)}</td>
            <td class="names">${namesHtml(unit.researchers)}</td>
          </tr>`;
        })
        .join("");
      return `<section class="entity">${head}
        <table>
          <colgroup>
            <col style="width:6%" />
            <col style="width:24%" />
            <col style="width:12%" />
            <col style="width:10%" />
            <col style="width:48%" />
          </colgroup>
          <thead>
            <tr>
              <th class="num">#</th>
              <th>الوحدة</th>
              <th>النوع</th>
              <th class="num">العدد</th>
              <th>أسماء الباحثين</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </section>`;
    })
    .join("");

  const rosterRows =
    report.roster.length === 0
      ? `<tr><td class="empty-cell" colspan="8">لا يوجد باحثون مسجّلون.</td></tr>`
      : report.roster
          .map((row, index) => {
            return `<tr>
              <td class="num" lang="en">${formatNumber(index + 1)}</td>
              <td class="strong">${escapeHtml(row.name)}</td>
              <td>${escapeHtml(row.academicTitle || "—")}</td>
              <td class="center"><span class="${row.isActive ? "status on" : "status off"}">${row.isActive ? "نشط" : "معطّل"}</span></td>
              <td>${escapeHtml(row.entity)}</td>
              <td class="center kind-text-${row.entityKind}">${escapeHtml(ENTITY_KIND_LABEL[row.entityKind])}</td>
              <td>${escapeHtml(row.unit)}</td>
              <td class="center">${escapeHtml(UNIT_KIND_LABEL[row.unitKind])}</td>
            </tr>`;
          })
          .join("");

  return `<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="UTF-8" />
  <title>تقرير التشكيلات — جامعة البصرة</title>
  <style>
    @page { size: A4 landscape; margin: 10mm 9mm 12mm; }
    * { box-sizing: border-box; }
    html { background: #ffffff; color-scheme: light; }
    body {
      margin: 0;
      padding: 16px;
      background: #ffffff;
      color: #1e293b;
      font-family: "Segoe UI", Tahoma, Arial, sans-serif;
      direction: rtl;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .mast {
      display: flex;
      align-items: center;
      gap: 14px;
      background: #0f2744;
      color: #fff;
      border-radius: 10px;
      padding: 14px 16px;
      margin-bottom: 12px;
    }
    .mast img { width: 54px; height: 54px; object-fit: contain; background: #fff; border-radius: 8px; padding: 4px; }
    .mast .uni { margin: 0; font-size: 12px; letter-spacing: 0; opacity: 0.85; }
    .mast h1 { margin: 2px 0 0; font-size: 20px; font-weight: 700; }
    .mast .sub { margin: 3px 0 0; font-size: 12px; opacity: 0.9; }
    .meta { margin: 0 0 12px; text-align: center; color: #64748b; font-size: 11px; }
    h2 { margin: 16px 0 8px; font-size: 14px; color: #0f2744; }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 10.5px; margin-bottom: 8px; }
    th, td { border: 1px solid #cbd5e1; padding: 5px 7px; vertical-align: top; text-align: right; overflow-wrap: anywhere; }
    th { background: #0f2744; color: #fff; font-weight: 600; text-align: center; }
    thead { display: table-header-group; }
    tr, .entity-head { break-inside: avoid; page-break-inside: avoid; }
    td.num, th.num { text-align: center; width: 28px; font-variant-numeric: lining-nums tabular-nums; }
    td.center { text-align: center; white-space: nowrap; }
    td.strong { font-weight: 700; }
    table.summary th:nth-child(2),
    table.summary td.strong { text-align: right; }
    .kpi { margin-bottom: 8px; }
    .kpi th { font-size: 11px; }
    .kpi td { text-align: center; font-size: 16px; font-weight: 700; background: #f8fafc; }
    .kpi th.college { background: #1d4ed8; }
    .kind-college td.strong { color: #1d4ed8; }
    .kpi th.center { background: #312e81; }
    .kpi th.other { background: #92400e; }
    .kpi th.dept { background: #075985; }
    .kpi th.branch { background: #115e59; }
    .kpi th.people { background: #1e3a8a; }
    .kpi th.active { background: #166534; }
    tr.kind-college td { background: #eff6ff; }
    tr.kind-center td { background: #eef2ff; }
    tr.kind-other td { background: #fffbeb; }
    tr.kind-external td { background: #fff1f2; }
    tr.unit-department td { background: #f0f9ff; }
    tr.unit-branch td { background: #f0fdfa; }
    tr.unit-unclassified td { background: #fffbeb; }
    .entity { margin: 0 0 12px; }
    .entity-head {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      align-items: center;
      width: 100%;
      padding: 8px 10px;
      border-radius: 8px 8px 0 0;
      color: #fff;
    }
    .entity-head h3 { margin: 0; font-size: 13px; }
    .entity-head p { margin: 0; font-size: 11px; white-space: nowrap; }
    .entity-head.kind-college { background: #1d4ed8; }
    .entity-head.kind-center { background: #4338ca; }
    .entity-head.kind-other { background: #b45309; }
    .entity-head.kind-external { background: #9f1239; }
    .entity table { margin-top: 0; }
    .names .person { line-height: 1.45; }
    .names .inactive { color: #64748b; }
    .tag, .status {
      display: inline-block;
      border-radius: 999px;
      padding: 0 6px;
      font-size: 9px;
      font-weight: 700;
    }
    .tag, .status.off { background: #e2e8f0; color: #475569; }
    .status.on { background: #dcfce7; color: #166534; }
    .muted, .empty, .empty-cell { color: #94a3b8; }
    .empty { margin: 0; padding: 8px 10px; border: 1px dashed #cbd5e1; border-top: 0; }
    .kind-text-college { color: #1d4ed8; font-weight: 700; }
    .kind-text-center { color: #4338ca; font-weight: 700; }
    .kind-text-other { color: #b45309; font-weight: 700; }
    .kind-text-external { color: #9f1239; font-weight: 700; }
    .roster { break-before: page; page-break-before: always; }
    .foot {
      margin-top: 10px;
      border-top: 1px solid #e2e8f0;
      padding-top: 6px;
      text-align: center;
      color: #94a3b8;
      font-size: 10px;
    }
    @media print {
      body { padding: 0; }
    }
  </style>
</head>
<body>
  <header class="mast">
    <img src="${escapeHtml(logoUrl)}" alt="جامعة البصرة" />
    <div>
      <p class="uni">جامعة البصرة</p>
      <h1>تقرير التشكيلات التنظيمية</h1>
      <p class="sub">الكليات والمراكز والأقسام والفروع، وعدد الباحثين المسجّلين وأسماؤهم</p>
    </div>
  </header>
  <p class="meta">منصة واحة الباحث — لوحة الإدارة · تاريخ التقرير: ${escapeHtml(dateLabel)}</p>
  <h2>ملخص عام</h2>
  <table class="kpi">
    <thead>
      <tr>${kpi.map(([label, , tone]) => `<th class="${tone}">${escapeHtml(label)}</th>`).join("")}</tr>
    </thead>
    <tbody>
      <tr>${kpi.map(([, value]) => `<td lang="en">${formatNumber(value)}</td>`).join("")}</tr>
    </tbody>
  </table>
  <h2>ملخص التشكيلات</h2>
  <table class="summary">
    <colgroup>
      <col style="width:6%" />
      <col style="width:40%" />
      <col style="width:14%" />
      <col style="width:10%" />
      <col style="width:10%" />
      <col style="width:10%" />
      <col style="width:10%" />
    </colgroup>
    <thead>
      <tr>
        <th class="num">#</th>
        <th>التشكيل</th>
        <th>النوع</th>
        <th class="num">الأقسام</th>
        <th class="num">الفروع</th>
        <th class="num">الباحثون</th>
        <th class="num">النشطون</th>
      </tr>
    </thead>
    <tbody>
      ${summaryRows}
      <tr>
        <td></td>
        <td class="strong">المجموع</td>
        <td></td>
        <td class="num" lang="en">${formatNumber(totals.departments)}</td>
        <td class="num" lang="en">${formatNumber(totals.branches)}</td>
        <td class="num" lang="en">${formatNumber(totals.researchers)}</td>
        <td class="num" lang="en">${formatNumber(totals.active)}</td>
      </tr>
    </tbody>
  </table>
  <h2>تفصيل الأقسام والفروع</h2>
  ${detail}
  <section class="roster">
    <h2>كشف أسماء الباحثين</h2>
    <table class="roster-table">
      <colgroup>
        <col style="width:5%" />
        <col style="width:18%" />
        <col style="width:12%" />
        <col style="width:9%" />
        <col style="width:20%" />
        <col style="width:12%" />
        <col style="width:14%" />
        <col style="width:10%" />
      </colgroup>
      <thead>
        <tr>
          <th class="num">#</th>
          <th>الاسم</th>
          <th>اللقب العلمي</th>
          <th>الحالة</th>
          <th>التشكيل</th>
          <th>نوع التشكيل</th>
          <th>الوحدة</th>
          <th>نوع الوحدة</th>
        </tr>
      </thead>
      <tbody>${rosterRows}</tbody>
    </table>
  </section>
  <p class="foot">جامعة البصرة · واحة الباحث · ${escapeHtml(dateLabel)} · الأرقام بالصيغة الإنجليزية</p>
</body>
</html>`;
}

export function exportEntitiesReportPdf(report: EntitiesReport): boolean {
  const printWindow = window.open("", "_blank");
  if (!printWindow) return false;
  const logoUrl = `${window.location.origin}/logo.png`;
  printWindow.document.write(buildPdfHtml(report, logoUrl));
  printWindow.document.close();
  printWindow.focus();
  setTimeout(() => printWindow.print(), 400);
  return true;
}
