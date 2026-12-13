import XLSX from "xlsx-js-style";
import { DEPARTMENTS_BY_ENTITY, isBranchUnit } from "@/lib/entities";
import { formatDate, formatNumber } from "@/lib/utils";

const NAVY = "0F2744";
const UNASSIGNED_ENTITY = "بدون تشكيل";
const UNASSIGNED_UNIT = "بدون قسم أو فرع";
const BAGHDAD = "Asia/Baghdad";

const thinBorder = {
  top: { style: "thin", color: { rgb: "CBD5E1" } },
  bottom: { style: "thin", color: { rgb: "CBD5E1" } },
  left: { style: "thin", color: { rgb: "CBD5E1" } },
  right: { style: "thin", color: { rgb: "CBD5E1" } },
};

export type FacultyRegistrationCount = {
  entity: string | null;
  department: string | null;
  count: number;
};

export type GeneralReportUnit = {
  name: string;
  kind: "قسم" | "فرع" | "—";
  researchers: number;
};

export type GeneralReportFormation = {
  entity: string;
  unitsLabel: string;
  researchers: number;
  units: GeneralReportUnit[];
};

export type FacultyGeneralReport = {
  generatedAt: string;
  totalResearchers: number;
  registeredFormations: number;
  formations: GeneralReportFormation[];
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

function grandUnitsLabel(formations: GeneralReportFormation[]): string {
  let departments = 0;
  let branches = 0;
  for (const formation of formations) {
    for (const unit of formation.units) {
      if (unit.kind === "قسم") departments += 1;
      else if (unit.kind === "فرع") branches += 1;
    }
  }
  return unitPhrase(departments, branches);
}

function reportDateLabel(generatedAt: string): string {
  return formatDate(generatedAt, {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: BAGHDAD,
  });
}

export function reportFileStamp(generatedAt: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: BAGHDAD,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(generatedAt));
}

export function reportFileTitle(generatedAt: string): string {
  return `تقرير عام ${reportFileStamp(generatedAt)}`;
}

export function buildFacultyGeneralReport(
  rows: FacultyRegistrationCount[],
  generatedAt: string
): FacultyGeneralReport {
  const byEntity = new Map<string, Map<string, number>>();
  let totalResearchers = 0;

  for (const row of rows) {
    if (row.count <= 0) continue;
    const entity = row.entity?.trim() || UNASSIGNED_ENTITY;
    const department = row.department?.trim() || "";
    const units = byEntity.get(entity) ?? new Map<string, number>();
    units.set(department, (units.get(department) ?? 0) + row.count);
    byEntity.set(entity, units);
    totalResearchers += row.count;
  }

  const formations = [...byEntity.entries()]
    .filter(([, units]) => [...units.values()].some((count) => count > 0))
    .sort(([a], [b]) => {
      if (a === UNASSIGNED_ENTITY) return 1;
      if (b === UNASSIGNED_ENTITY) return -1;
      return a.localeCompare(b, "ar");
    })
    .map(([entity, counts]) => {
      const catalog =
        entity !== UNASSIGNED_ENTITY &&
        Object.prototype.hasOwnProperty.call(DEPARTMENTS_BY_ENTITY, entity)
          ? [
              ...new Set(
                (DEPARTMENTS_BY_ENTITY[entity] ?? []).map((name) => name.trim()).filter(Boolean)
              ),
            ]
          : [];

      const listed = new Set<string>();
      const units: GeneralReportUnit[] = [];

      for (const name of catalog) {
        listed.add(name);
        units.push({
          name,
          kind: isBranchUnit(name, entity) ? "فرع" : "قسم",
          researchers: counts.get(name) ?? 0,
        });
      }

      const extras = [...counts.keys()]
        .filter((name) => name && !listed.has(name))
        .sort((a, b) => a.localeCompare(b, "ar"));

      for (const name of extras) {
        units.push({
          name,
          kind: isBranchUnit(name, entity === UNASSIGNED_ENTITY ? undefined : entity) ? "فرع" : "قسم",
          researchers: counts.get(name) ?? 0,
        });
      }

      const unassigned = counts.get("") ?? 0;
      if (unassigned > 0) {
        units.push({ name: UNASSIGNED_UNIT, kind: "—", researchers: unassigned });
      }

      let departments = 0;
      let branches = 0;
      let researchers = 0;
      for (const unit of units) {
        researchers += unit.researchers;
        if (unit.kind === "قسم") departments += 1;
        else if (unit.kind === "فرع") branches += 1;
      }

      return {
        entity,
        unitsLabel: unitPhrase(departments, branches),
        researchers,
        units,
      };
    });

  return {
    generatedAt,
    totalResearchers,
    registeredFormations: formations.filter(
      (formation) => formation.entity !== UNASSIGNED_ENTITY && formation.researchers > 0
    ).length,
    formations,
  };
}

export function exportFacultyGeneralExcel(report: FacultyGeneralReport) {
  const span = 4;
  const dateLabel = reportDateLabel(report.generatedAt);
  const pad = (count: number) => Array.from({ length: count }, () => blankCell());
  const banner = (value: string, size: number, color: string, bold = true) =>
    cell(value, {
      font: { name: "Arial", sz: size, bold, color: { rgb: color } },
      alignment: { horizontal: "center", vertical: "center", wrapText: true, readingOrder: 2 },
    });
  const summaryHead = textStyle({ bold: true, color: "FFFFFF", size: 11, fill: "1E3A8A", align: "center" });
  const detailHead = textStyle({ bold: true, color: "FFFFFF", size: 11, fill: NAVY, align: "center" });
  const summaryCell = textStyle({ fill: "EFF6FF", align: "center", wrap: true, bold: true });
  const totalCell = textStyle({ fill: "DBEAFE", align: "center", wrap: true, bold: true, color: NAVY });
  const merges: { s: { r: number; c: number }; e: { r: number; c: number } }[] = [];

  const sheetRows: object[][] = [
    [banner("جامعة البصرة — واحة الباحث", 16, NAVY), ...pad(span - 1)],
    [banner("تقرير عام", 14, "334155"), ...pad(span - 1)],
    [
      banner(
        `التاريخ: ${dateLabel} · العدد الكلي للتسجيل في الجامعة: ${formatNumber(report.totalResearchers)} · عدد التشكيلات المسجلة: ${formatNumber(report.registeredFormations)}`,
        10,
        "64748B",
        false
      ),
      ...pad(span - 1),
    ],
    pad(span),
    [banner("ملخص التشكيلات", 12, NAVY), ...pad(span - 1)],
    [
      cell("اسم التشكيل", summaryHead),
      cell("عدد الأقسام أو الفروع", summaryHead),
      cell("عدد الباحثين المسجلين", summaryHead),
      cell("", summaryHead),
    ],
  ];

  merges.push(
    { s: { r: 0, c: 0 }, e: { r: 0, c: span - 1 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: span - 1 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: span - 1 } },
    { s: { r: 4, c: 0 }, e: { r: 4, c: span - 1 } }
  );

  if (report.formations.length === 0) {
    sheetRows.push([
      cell("لا يوجد باحثون مسجّلون.", textStyle({ fill: "F8FAFC", align: "center" })),
      cell("", textStyle({ fill: "F8FAFC" })),
      cell("", textStyle({ fill: "F8FAFC" })),
      blankCell(),
    ]);
    merges.push({ s: { r: sheetRows.length - 1, c: 0 }, e: { r: sheetRows.length - 1, c: 2 } });
  } else {
    for (const formation of report.formations) {
      sheetRows.push([
        cell(formation.entity, summaryCell),
        cell(formation.unitsLabel, summaryCell),
        cell(formatNumber(formation.researchers), summaryCell),
        cell("", summaryCell),
      ]);
    }
    sheetRows.push([
      cell("المجموع", totalCell),
      cell(grandUnitsLabel(report.formations), totalCell),
      cell(formatNumber(report.totalResearchers), totalCell),
      cell("", totalCell),
    ]);
  }

  sheetRows.push(pad(span));
  const detailTitleRow = sheetRows.length;
  sheetRows.push([banner("الأقسام والفروع وعدد الباحثين", 12, NAVY), ...pad(span - 1)]);
  merges.push({ s: { r: detailTitleRow, c: 0 }, e: { r: detailTitleRow, c: span - 1 } });
  sheetRows.push([
    cell("اسم التشكيل", detailHead),
    cell("القسم أو الفرع", detailHead),
    cell("النوع", detailHead),
    cell("عدد الباحثين", detailHead),
  ]);

  if (report.formations.length === 0) {
    sheetRows.push([
      cell("لا يوجد باحثون مسجّلون.", textStyle({ fill: "F8FAFC", align: "center" })),
      ...pad(span - 1),
    ]);
    merges.push({
      s: { r: sheetRows.length - 1, c: 0 },
      e: { r: sheetRows.length - 1, c: span - 1 },
    });
  } else {
    for (const formation of report.formations) {
      const formationRow = sheetRows.length;
      sheetRows.push([
        cell(
          `${formation.entity} · ${formation.unitsLabel} · ${formatNumber(formation.researchers)} باحث`,
          textStyle({ bold: true, fill: "E2E8F0", align: "right", color: NAVY })
        ),
        ...pad(span - 1),
      ]);
      merges.push({ s: { r: formationRow, c: 0 }, e: { r: formationRow, c: span - 1 } });

      const visibleUnits = formation.units.filter((unit) => unit.researchers > 0 || unit.kind !== "—");
      if (visibleUnits.length === 0) {
        sheetRows.push([
          cell(formation.entity, textStyle({ align: "right" })),
          cell(UNASSIGNED_UNIT, textStyle({ align: "center" })),
          cell("—", textStyle({ align: "center" })),
          cell("0", textStyle({ align: "center", bold: true })),
        ]);
        continue;
      }

      visibleUnits.forEach((unit, index) => {
        const fill = index % 2 === 0 ? "FFFFFF" : "F8FAFC";
        sheetRows.push([
          cell(formation.entity, textStyle({ fill, align: "right", bold: true })),
          cell(unit.name, textStyle({ fill, align: "right", wrap: true })),
          cell(unit.kind, textStyle({ fill, align: "center" })),
          cell(formatNumber(unit.researchers), textStyle({ fill, align: "center", bold: true })),
        ]);
      });
    }
  }

  const worksheet = XLSX.utils.aoa_to_sheet(sheetRows);
  worksheet["!cols"] = [{ wch: 36 }, { wch: 28 }, { wch: 24 }, { wch: 18 }];
  worksheet["!merges"] = merges;
  worksheet["!rows"] = [{ hpt: 26 }, { hpt: 22 }, { hpt: 32 }];

  const workbook = XLSX.utils.book_new();
  workbook.Workbook = { Views: [{ RTL: true }] };
  XLSX.utils.book_append_sheet(workbook, worksheet, "تقرير عام");
  XLSX.writeFile(workbook, `${reportFileTitle(report.generatedAt)}.xlsx`);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function exportFacultyGeneralPdf(report: FacultyGeneralReport): boolean {
  const printWindow = window.open("", "_blank");
  if (!printWindow) return false;

  const dateLabel = reportDateLabel(report.generatedAt);
  const title = reportFileTitle(report.generatedAt);
  const logoUrl = `${window.location.origin}/logo.png`;

  const summaryBody =
    report.formations.length === 0
      ? `<tr><td class="empty" colspan="3">لا يوجد باحثون مسجّلون.</td></tr>`
      : `${report.formations
          .map(
            (formation) => `<tr>
              <td class="name">${escapeHtml(formation.entity)}</td>
              <td class="center">${escapeHtml(formation.unitsLabel)}</td>
              <td class="center" dir="ltr">${formatNumber(formation.researchers)}</td>
            </tr>`
          )
          .join("")}
        <tr class="total">
          <td class="name">المجموع</td>
          <td class="center">${escapeHtml(grandUnitsLabel(report.formations))}</td>
          <td class="center" dir="ltr">${formatNumber(report.totalResearchers)}</td>
        </tr>`;

  const detailBody =
    report.formations.length === 0
      ? `<tr><td class="empty" colspan="4">لا يوجد باحثون مسجّلون.</td></tr>`
      : report.formations
          .map((formation) => {
            const visibleUnits = formation.units.filter(
              (unit) => unit.researchers > 0 || unit.kind !== "—"
            );
            const rows =
              visibleUnits.length === 0
                ? `<tr><td class="name">${escapeHtml(formation.entity)}</td><td class="center">${UNASSIGNED_UNIT}</td><td class="center">—</td><td class="center" dir="ltr">0</td></tr>`
                : visibleUnits
                    .map(
                      (unit) => `<tr>
                        <td class="name">${escapeHtml(formation.entity)}</td>
                        <td>${escapeHtml(unit.name)}</td>
                        <td class="center">${escapeHtml(unit.kind)}</td>
                        <td class="center" dir="ltr">${formatNumber(unit.researchers)}</td>
                      </tr>`
                    )
                    .join("");
            return `<tr class="group"><td colspan="4">${escapeHtml(formation.entity)} · ${escapeHtml(formation.unitsLabel)} · ${formatNumber(formation.researchers)} باحث</td></tr>${rows}`;
          })
          .join("");

  printWindow.document.write(`<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    @page { size: A4 portrait; margin: 10mm 10mm 12mm; }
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
    .mast h1 { margin: 0; font-size: 20px; }
    .mast p { margin: 3px 0 0; font-size: 12px; opacity: 0.9; }
    .stats { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 0 0 12px; }
    .stat { border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 10px; background: #eff6ff; }
    .stat span { display: block; color: #64748b; font-size: 11px; }
    .stat strong { display: block; margin-top: 2px; color: #0f2744; font-size: 18px; direction: ltr; text-align: right; }
    .meta { margin: 0 0 10px; text-align: center; color: #64748b; font-size: 11px; }
    h2 { margin: 12px 0 6px; font-size: 14px; color: #0f2744; }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 11px; margin-bottom: 8px; }
    th, td { border: 1px solid #cbd5e1; padding: 5px 6px; vertical-align: top; text-align: right; overflow-wrap: anywhere; }
    th { background: #0f2744; color: #fff; text-align: center; font-weight: 700; }
    table.summary th { background: #1e3a8a; }
    thead { display: table-header-group; }
    tr { break-inside: avoid; page-break-inside: avoid; }
    tbody tr:nth-child(even) td { background: #f8fafc; }
    td.center { text-align: center; }
    td.name { font-weight: 700; }
    tr.total td { background: #dbeafe; color: #0f2744; font-weight: 700; }
    tr.group td { background: #e2e8f0; color: #0f2744; font-weight: 700; }
    td.empty { text-align: center; color: #64748b; padding: 16px; }
    .foot { margin-top: 8px; text-align: center; color: #94a3b8; font-size: 10px; }
  </style>
</head>
<body>
  <header class="mast">
    <div>
      <h1>تقرير عام</h1>
      <p>جامعة البصرة — منصة واحة الباحث</p>
    </div>
    <img src="${escapeHtml(logoUrl)}" alt="جامعة البصرة" />
  </header>
  <p class="meta">${escapeHtml(dateLabel)} · أعداد المسجّلين فقط، دون أسماء</p>
  <div class="stats">
    <div class="stat"><span>العدد الكلي للتسجيل في الجامعة</span><strong>${formatNumber(report.totalResearchers)}</strong></div>
    <div class="stat"><span>عدد التشكيلات المسجلة</span><strong>${formatNumber(report.registeredFormations)}</strong></div>
  </div>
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
  <h2>الأقسام والفروع</h2>
  <table>
    <colgroup><col style="width:34%" /><col style="width:34%" /><col style="width:14%" /><col style="width:18%" /></colgroup>
    <thead>
      <tr>
        <th>اسم التشكيل</th>
        <th>القسم أو الفرع</th>
        <th>النوع</th>
        <th>عدد الباحثين</th>
      </tr>
    </thead>
    <tbody>${detailBody}</tbody>
  </table>
  <p class="foot">جامعة البصرة · واحة الباحث · ${escapeHtml(title)}</p>
</body>
</html>`);
  printWindow.document.close();
  printWindow.focus();
  setTimeout(() => printWindow.print(), 400);
  return true;
}
