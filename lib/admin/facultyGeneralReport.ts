import XLSX from "xlsx-js-style";
import { DEPARTMENTS_BY_ENTITY, isBranchUnit } from "@/lib/entities";
import { formatDate, formatNumber } from "@/lib/utils";

const NAVY = "0F2744";
const UNASSIGNED_ENTITY = "بدون تشكيل";
const UNASSIGNED_UNIT = "بدون قسم أو فرع";
const BAGHDAD = "Asia/Baghdad";

const ACTIVITY_LABELS = {
  conferences: "المؤتمرات",
  seminars: "الندوات",
  workshops: "ورش العمل",
  courses: "الدورات",
  positions: "المناصب",
  assignments: "التكليفات",
  thanks: "كتب الشكر",
  committees: "اللجان",
  certificates: "شهادات المشاركة",
  journals: "إدارة المجلات",
  supervision: "الإشراف على الطلبة",
  reviewing: "التقويم العلمي",
  volunteering: "الأعمال الطوعية",
  fieldVisits: "الزيارات الميدانية",
} as const;

type ActivityKey = keyof typeof ACTIVITY_LABELS;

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

export type FacultyPerformanceInput = {
  name: string;
  academicTitle: string;
  entity: string | null;
  department: string | null;
  research: number;
  activities: number;
  score: number;
  counts: Record<string, number>;
  researchByYear: Record<number, number>;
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

export type ReportYearCount = {
  year: number;
  count: number;
};

export type ReportResearcherHighlight = {
  rank: number;
  name: string;
  academicTitle: string;
  displayName: string;
  entity: string;
  department: string;
  score: number;
  research: number;
  activities: number;
};

export type ReportUnitPerformance = {
  entity: string;
  name: string;
  kind: "قسم" | "فرع" | "—";
  researchers: number;
  research: number;
  activities: number;
  score: number;
  researchByYear: ReportYearCount[];
  topResearcher: ReportResearcherHighlight | null;
};

export type ReportFormationPerformance = {
  entity: string;
  researchers: number;
  research: number;
  activities: number;
  score: number;
  researchByYear: ReportYearCount[];
  bestUnit: ReportUnitPerformance | null;
  topResearcher: ReportResearcherHighlight | null;
  topResearchers: ReportResearcherHighlight[];
  units: ReportUnitPerformance[];
};

export type FacultyGeneralReport = {
  generatedAt: string;
  totalResearchers: number;
  registeredFormations: number;
  totalResearch: number;
  totalActivities: number;
  opening: string;
  researchByYear: ReportYearCount[];
  activitiesByType: { key: string; label: string; count: number }[];
  topResearchers: ReportResearcherHighlight[];
  formations: GeneralReportFormation[];
  formationPerformance: ReportFormationPerformance[];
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

function entityKey(entity: string | null | undefined): string {
  return entity?.trim() || UNASSIGNED_ENTITY;
}

function unitKey(department: string | null | undefined): string {
  return department?.trim() || UNASSIGNED_UNIT;
}

function unitKind(name: string, entity: string): "قسم" | "فرع" | "—" {
  if (name === UNASSIGNED_UNIT) return "—";
  return isBranchUnit(name, entity === UNASSIGNED_ENTITY ? undefined : entity) ? "فرع" : "قسم";
}

function displayResearcher(member: { academicTitle: string; name: string }): string {
  if (!member.academicTitle) return member.name;
  if (member.name.startsWith(member.academicTitle)) return member.name;
  return `${member.academicTitle} ${member.name}`;
}

function hasAchievement(member: { score: number; research: number; activities: number }): boolean {
  return member.score > 0 || member.research > 0 || member.activities > 0;
}

function compareLeaders(
  a: { score: number; research: number; activities: number; name: string },
  b: { score: number; research: number; activities: number; name: string }
): number {
  if (b.score !== a.score) return b.score - a.score;
  if (b.research !== a.research) return b.research - a.research;
  if (b.activities !== a.activities) return b.activities - a.activities;
  return a.name.localeCompare(b.name, "ar");
}

function toYearCounts(years: Map<number, number>): ReportYearCount[] {
  return [...years.entries()]
    .sort(([a], [b]) => b - a)
    .map(([year, count]) => ({ year, count }));
}

function addYears(target: Map<number, number>, source: Record<number, number>) {
  for (const [year, count] of Object.entries(source)) {
    const numericYear = Number(year);
    if (!Number.isFinite(numericYear) || count <= 0) continue;
    target.set(numericYear, (target.get(numericYear) ?? 0) + count);
  }
}

function highlightFromMember(
  member: FacultyPerformanceInput,
  rank: number
): ReportResearcherHighlight {
  return {
    rank,
    name: member.name,
    academicTitle: member.academicTitle,
    displayName: displayResearcher(member),
    entity: entityKey(member.entity),
    department: unitKey(member.department),
    score: member.score,
    research: member.research,
    activities: member.activities,
  };
}

function topMembers(members: FacultyPerformanceInput[], limit: number): ReportResearcherHighlight[] {
  return [...members]
    .filter(hasAchievement)
    .sort(compareLeaders)
    .slice(0, limit)
    .map((member, index) => highlightFromMember(member, index + 1));
}

function yearLabel(rows: ReportYearCount[]): string {
  if (rows.length === 0) return "—";
  return rows.map((row) => `${formatNumber(row.year)}: ${formatNumber(row.count)}`).join(" · ");
}

function researcherCell(highlight: ReportResearcherHighlight | null): string {
  if (!highlight) return "لم يُسجَّل إنجاز بعد";
  return `${highlight.displayName} · ${formatNumber(highlight.score)} نقطة · ${formatNumber(highlight.research)} بحث · ${formatNumber(highlight.activities)} نشاط`;
}

function unitLeadLabel(unit: ReportUnitPerformance | null): string {
  if (!unit) return "لم يُسجَّل إنجاز بعد";
  return `${unit.name} · ${formatNumber(unit.research)} بحث · ${formatNumber(unit.activities)} نشاط · ${formatNumber(unit.score)} نقطة`;
}

function openingLine(report: {
  totalResearchers: number;
  registeredFormations: number;
  totalResearch: number;
  totalActivities: number;
  formationPerformance: ReportFormationPerformance[];
  topResearchers: ReportResearcherHighlight[];
}): string {
  const leadingFormation = [...report.formationPerformance]
    .filter((formation) => formation.entity !== UNASSIGNED_ENTITY)
    .sort((a, b) => b.research - a.research || b.activities - a.activities || b.score - a.score)[0];
  const top = report.topResearchers[0];
  const parts = [
    `بلغ عدد الباحثين المسجّلين ${formatNumber(report.totalResearchers)}، في ${formatNumber(report.registeredFormations)} من التشكيلات`,
    `وأُضيف على مستوى الجامعة ${formatNumber(report.totalResearch)} من الأبحاث و ${formatNumber(report.totalActivities)} من النشاطات الأكاديمية`,
  ];
  if (leadingFormation && leadingFormation.research > 0) {
    parts.push(
      `يتصدر ${leadingFormation.entity} بعدد الأبحاث (${formatNumber(leadingFormation.research)})`
    );
  }
  if (top) {
    parts.push(`ويتقدم ${top.displayName} من ${top.entity} ترتيب الجامعة`);
  }
  return `${parts.join("، ")}.`;
}

function buildRegistrationFormations(
  rows: FacultyRegistrationCount[],
  departmentsByEntity: Record<string, string[]> = DEPARTMENTS_BY_ENTITY
): {
  totalResearchers: number;
  formations: GeneralReportFormation[];
} {
  const byEntity = new Map<string, Map<string, number>>();
  let totalResearchers = 0;

  for (const row of rows) {
    if (row.count <= 0) continue;
    const entity = entityKey(row.entity);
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
        Object.prototype.hasOwnProperty.call(departmentsByEntity, entity)
          ? [
              ...new Set(
                (departmentsByEntity[entity] ?? []).map((name) => name.trim()).filter(Boolean)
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

  return { totalResearchers, formations };
}

function buildFormationPerformance(
  formations: GeneralReportFormation[],
  members: FacultyPerformanceInput[]
): ReportFormationPerformance[] {
  const membersByEntity = new Map<string, FacultyPerformanceInput[]>();
  for (const member of members) {
    const entity = entityKey(member.entity);
    const list = membersByEntity.get(entity) ?? [];
    list.push(member);
    membersByEntity.set(entity, list);
  }

  const entities = new Set<string>([
    ...formations.map((formation) => formation.entity),
    ...membersByEntity.keys(),
  ]);

  return [...entities]
    .sort((a, b) => {
      if (a === UNASSIGNED_ENTITY) return 1;
      if (b === UNASSIGNED_ENTITY) return -1;
      return a.localeCompare(b, "ar");
    })
    .map((entity) => {
      const formation = formations.find((item) => item.entity === entity);
      const entityMembers = membersByEntity.get(entity) ?? [];
      const unitNames = new Set<string>([
        ...(formation?.units.map((unit) => unit.name) ?? []),
        ...entityMembers.map((member) => unitKey(member.department)),
      ]);

      const units: ReportUnitPerformance[] = [...unitNames]
        .map((name) => {
          const unitMembers = entityMembers.filter((member) => unitKey(member.department) === name);
          const years = new Map<number, number>();
          let research = 0;
          let activities = 0;
          let score = 0;
          for (const member of unitMembers) {
            research += member.research;
            activities += member.activities;
            score += member.score;
            addYears(years, member.researchByYear);
          }
          const catalogUnit = formation?.units.find((unit) => unit.name === name);
          const researchers = catalogUnit?.researchers ?? unitMembers.length;
          return {
            entity,
            name,
            kind: catalogUnit?.kind ?? unitKind(name, entity),
            researchers,
            research,
            activities,
            score,
            researchByYear: toYearCounts(years),
            topResearcher: topMembers(unitMembers, 1)[0] ?? null,
          };
        })
        .filter((unit) => unit.researchers > 0 || unit.research > 0 || unit.activities > 0)
        .sort((a, b) => b.score - a.score || b.research - a.research || a.name.localeCompare(b.name, "ar"));

      const years = new Map<number, number>();
      let research = 0;
      let activities = 0;
      let score = 0;
      for (const member of entityMembers) {
        research += member.research;
        activities += member.activities;
        score += member.score;
        addYears(years, member.researchByYear);
      }

      const rankedUnits = units.filter(
        (unit) => unit.score > 0 || unit.research > 0 || unit.activities > 0
      );
      const bestUnit =
        rankedUnits.sort(
          (a, b) => b.score - a.score || b.research - a.research || b.activities - a.activities
        )[0] ?? null;

      return {
        entity,
        researchers: formation?.researchers ?? entityMembers.length,
        research,
        activities,
        score,
        researchByYear: toYearCounts(years),
        bestUnit,
        topResearcher: topMembers(entityMembers, 1)[0] ?? null,
        topResearchers: topMembers(entityMembers, 3),
        units,
      };
    })
    .filter((formation) => formation.researchers > 0 || formation.research > 0 || formation.activities > 0);
}

export function buildFacultyGeneralReport(
  rows: FacultyRegistrationCount[],
  generatedAt: string,
  members: FacultyPerformanceInput[] = [],
  departmentsByEntity: Record<string, string[]> = DEPARTMENTS_BY_ENTITY
): FacultyGeneralReport {
  const { totalResearchers, formations } = buildRegistrationFormations(rows, departmentsByEntity);
  const formationPerformance = buildFormationPerformance(formations, members);

  const universityYears = new Map<number, number>();
  const activityTotals = Object.fromEntries(
    (Object.keys(ACTIVITY_LABELS) as ActivityKey[]).map((key) => [key, 0])
  ) as Record<ActivityKey, number>;

  let totalResearch = 0;
  let totalActivities = 0;
  for (const member of members) {
    totalResearch += member.research;
    totalActivities += member.activities;
    addYears(universityYears, member.researchByYear);
    for (const key of Object.keys(ACTIVITY_LABELS) as ActivityKey[]) {
      activityTotals[key] += member.counts[key] ?? 0;
    }
  }

  const topResearchers = topMembers(members, 3);
  const registeredFormations = formations.filter(
    (formation) => formation.entity !== UNASSIGNED_ENTITY && formation.researchers > 0
  ).length;

  const draft = {
    totalResearchers,
    registeredFormations,
    totalResearch,
    totalActivities,
    formationPerformance,
    topResearchers,
  };

  return {
    generatedAt,
    ...draft,
    opening: openingLine(draft),
    researchByYear: toYearCounts(universityYears),
    activitiesByType: (Object.keys(ACTIVITY_LABELS) as ActivityKey[]).map((key) => ({
      key,
      label: ACTIVITY_LABELS[key],
      count: activityTotals[key],
    })),
    formations,
    formationPerformance,
  };
}

function banner(value: string, size: number, color: string, bold = true) {
  return cell(value, {
    font: { name: "Arial", sz: size, bold, color: { rgb: color } },
    alignment: { horizontal: "center", vertical: "center", wrapText: true, readingOrder: 2 },
  });
}

function pad(count: number) {
  return Array.from({ length: count }, () => blankCell());
}

function appendSheet(
  workbook: XLSX.WorkBook,
  name: string,
  rows: object[][],
  cols: { wch: number }[],
  merges: { s: { r: number; c: number }; e: { r: number; c: number } }[],
  rowHeights?: { hpt: number }[]
) {
  const worksheet = XLSX.utils.aoa_to_sheet(rows);
  worksheet["!cols"] = cols;
  worksheet["!merges"] = merges;
  if (rowHeights) worksheet["!rows"] = rowHeights;
  XLSX.utils.book_append_sheet(workbook, worksheet, name);
}

export function exportFacultyGeneralExcel(report: FacultyGeneralReport) {
  const dateLabel = reportDateLabel(report.generatedAt);
  const summaryHead = textStyle({ bold: true, color: "FFFFFF", size: 11, fill: "1E3A8A", align: "center" });
  const detailHead = textStyle({ bold: true, color: "FFFFFF", size: 11, fill: NAVY, align: "center" });
  const summaryCell = textStyle({ fill: "EFF6FF", align: "center", wrap: true, bold: true });
  const totalCell = textStyle({ fill: "DBEAFE", align: "center", wrap: true, bold: true, color: NAVY });
  const zebra = (index: number) => (index % 2 === 0 ? "FFFFFF" : "F8FAFC");
  const workbook = XLSX.utils.book_new();
  workbook.Workbook = { Views: [{ RTL: true }] };

  {
    const span = 6;
    const merges: { s: { r: number; c: number }; e: { r: number; c: number } }[] = [];
    const rows: object[][] = [
      [banner("جامعة البصرة — واحة الباحث", 16, NAVY), ...pad(span - 1)],
      [banner("تقرير عام", 14, "334155"), ...pad(span - 1)],
      [banner(`التاريخ: ${dateLabel}`, 10, "64748B", false), ...pad(span - 1)],
      pad(span),
      [banner("ابدأ من هنا", 12, NAVY), ...pad(span - 1)],
      [cell(report.opening, textStyle({ fill: "F8FAFC", wrap: true, align: "right" })), ...pad(span - 1)],
      pad(span),
      [
        cell("الباحثون المسجّلون", summaryHead),
        cell("التشكيلات المسجّلة", summaryHead),
        cell("الأبحاث المضافة", summaryHead),
        cell("النشاطات الأكاديمية", summaryHead),
        cell("سنوات الأبحاث", summaryHead),
        cell("أعلى باحث في الجامعة", summaryHead),
      ],
      [
        cell(formatNumber(report.totalResearchers), summaryCell),
        cell(formatNumber(report.registeredFormations), summaryCell),
        cell(formatNumber(report.totalResearch), summaryCell),
        cell(formatNumber(report.totalActivities), summaryCell),
        cell(
          report.researchByYear.length > 0
            ? report.researchByYear.map((row) => formatNumber(row.year)).join("، ")
            : "—",
          summaryCell
        ),
        cell(report.topResearchers[0]?.displayName ?? "لم يُسجَّل إنجاز بعد", summaryCell),
      ],
      pad(span),
      [banner("أعلى 3 باحثين في الجامعة", 12, NAVY), ...pad(span - 1)],
      [
        cell("الترتيب", detailHead),
        cell("الباحث", detailHead),
        cell("التشكيل", detailHead),
        cell("القسم أو الفرع", detailHead),
        cell("النقاط", detailHead),
        cell("الأبحاث / النشاطات", detailHead),
      ],
    ];
    merges.push(
      { s: { r: 0, c: 0 }, e: { r: 0, c: span - 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: span - 1 } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: span - 1 } },
      { s: { r: 4, c: 0 }, e: { r: 4, c: span - 1 } },
      { s: { r: 5, c: 0 }, e: { r: 5, c: span - 1 } },
      { s: { r: 10, c: 0 }, e: { r: 10, c: span - 1 } }
    );

    if (report.topResearchers.length === 0) {
      rows.push([
        cell("لم يُسجَّل إنجاز بحثي أو أكاديمي بعد.", textStyle({ fill: "F8FAFC", align: "center" })),
        ...pad(span - 1),
      ]);
      merges.push({ s: { r: rows.length - 1, c: 0 }, e: { r: rows.length - 1, c: span - 1 } });
    } else {
      report.topResearchers.forEach((researcher, index) => {
        const fill = zebra(index);
        rows.push([
          cell(formatNumber(researcher.rank), textStyle({ fill, align: "center", bold: true })),
          cell(researcher.displayName, textStyle({ fill, align: "right", bold: true, wrap: true })),
          cell(researcher.entity, textStyle({ fill, align: "right", wrap: true })),
          cell(researcher.department, textStyle({ fill, align: "right", wrap: true })),
          cell(formatNumber(researcher.score), textStyle({ fill, align: "center", bold: true })),
          cell(
            `${formatNumber(researcher.research)} بحث · ${formatNumber(researcher.activities)} نشاط`,
            textStyle({ fill, align: "center", wrap: true })
          ),
        ]);
      });
    }

    rows.push(pad(span));
    rows.push([
      cell(
        "ترتيب الأعلى إنجازاً يعتمد نقاط لوحة المقارنة في المنصة: الأبحاث أولاً ثم النشاطات الأكاديمية.",
        textStyle({ fill: "FFFBEB", wrap: true, color: "92400E" })
      ),
      ...pad(span - 1),
    ]);
    merges.push({ s: { r: rows.length - 1, c: 0 }, e: { r: rows.length - 1, c: span - 1 } });

    appendSheet(
      workbook,
      "ابدأ من هنا",
      rows,
      [{ wch: 22 }, { wch: 28 }, { wch: 24 }, { wch: 24 }, { wch: 18 }, { wch: 28 }],
      merges,
      [{ hpt: 26 }, { hpt: 22 }, { hpt: 20 }, { hpt: 12 }, { hpt: 22 }, { hpt: 48 }]
    );
  }

  {
    const span = 7;
    const merges: { s: { r: number; c: number }; e: { r: number; c: number } }[] = [];
    const rows: object[][] = [
      [banner("ملخص التشكيلات: التسجيل والإنجاز", 14, NAVY), ...pad(span - 1)],
      [
        banner(
          "كل صف يجمع عدد المسجّلين، الأبحاث، النشاطات، الوحدة الأعلى، والباحث الأعلى في التشكيل.",
          10,
          "64748B",
          false
        ),
        ...pad(span - 1),
      ],
      [
        cell("التشكيل", summaryHead),
        cell("الباحثون", summaryHead),
        cell("الأبحاث", summaryHead),
        cell("النشاطات", summaryHead),
        cell("النقاط", summaryHead),
        cell("القسم أو الفرع الأعلى", summaryHead),
        cell("الباحث الأعلى", summaryHead),
      ],
    ];
    merges.push(
      { s: { r: 0, c: 0 }, e: { r: 0, c: span - 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: span - 1 } }
    );

    const ranked = [...report.formationPerformance].sort(
      (a, b) => b.research - a.research || b.activities - a.activities || a.entity.localeCompare(b.entity, "ar")
    );

    if (ranked.length === 0) {
      rows.push([
        cell("لا توجد بيانات إنجاز.", textStyle({ fill: "F8FAFC", align: "center" })),
        ...pad(span - 1),
      ]);
      merges.push({ s: { r: rows.length - 1, c: 0 }, e: { r: rows.length - 1, c: span - 1 } });
    } else {
      ranked.forEach((formation, index) => {
        const fill = zebra(index);
        rows.push([
          cell(formation.entity, textStyle({ fill, align: "right", bold: true, wrap: true })),
          cell(formatNumber(formation.researchers), textStyle({ fill, align: "center" })),
          cell(formatNumber(formation.research), textStyle({ fill, align: "center", bold: true })),
          cell(formatNumber(formation.activities), textStyle({ fill, align: "center" })),
          cell(formatNumber(formation.score), textStyle({ fill, align: "center" })),
          cell(unitLeadLabel(formation.bestUnit), textStyle({ fill, align: "right", wrap: true })),
          cell(researcherCell(formation.topResearcher), textStyle({ fill, align: "right", wrap: true })),
        ]);
      });
      rows.push([
        cell("المجموع", totalCell),
        cell(formatNumber(report.totalResearchers), totalCell),
        cell(formatNumber(report.totalResearch), totalCell),
        cell(formatNumber(report.totalActivities), totalCell),
        cell(
          formatNumber(report.formationPerformance.reduce((sum, formation) => sum + formation.score, 0)),
          totalCell
        ),
        cell("", totalCell),
        cell("", totalCell),
      ]);
    }

    appendSheet(
      workbook,
      "التشكيلات",
      rows,
      [{ wch: 28 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 42 }, { wch: 46 }],
      merges,
      [{ hpt: 24 }, { hpt: 28 }]
    );
  }

  {
    const formationNames = report.formationPerformance.map((formation) => formation.entity);
    const span = Math.max(3, 2 + formationNames.length);
    const merges: { s: { r: number; c: number }; e: { r: number; c: number } }[] = [];
    const years = [
      ...new Set([
        ...report.researchByYear.map((row) => row.year),
        ...report.formationPerformance.flatMap((formation) =>
          formation.researchByYear.map((row) => row.year)
        ),
      ]),
    ].sort((a, b) => b - a);

    const rows: object[][] = [
      [banner("الأبحاث حسب السنة ولكل تشكيل", 14, NAVY), ...pad(span - 1)],
      [
        banner(
          `مجموع أبحاث الجامعة لكل السنوات المضافة: ${formatNumber(report.totalResearch)}`,
          10,
          "64748B",
          false
        ),
        ...pad(span - 1),
      ],
      [
        cell("السنة", summaryHead),
        cell("الجامعة", summaryHead),
        ...formationNames.map((name) => cell(name, summaryHead)),
      ],
    ];
    merges.push(
      { s: { r: 0, c: 0 }, e: { r: 0, c: span - 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: span - 1 } }
    );

    if (years.length === 0) {
      rows.push([
        cell("لا توجد أبحاث مضافة بعد.", textStyle({ fill: "F8FAFC", align: "center" })),
        ...pad(span - 1),
      ]);
      merges.push({ s: { r: rows.length - 1, c: 0 }, e: { r: rows.length - 1, c: span - 1 } });
    } else {
      years.forEach((year, index) => {
        const fill = zebra(index);
        const universityCount = report.researchByYear.find((row) => row.year === year)?.count ?? 0;
        rows.push([
          cell(formatNumber(year), textStyle({ fill, align: "center", bold: true })),
          cell(formatNumber(universityCount), textStyle({ fill, align: "center", bold: true })),
          ...report.formationPerformance.map((formation) =>
            cell(
              formatNumber(formation.researchByYear.find((row) => row.year === year)?.count ?? 0),
              textStyle({ fill, align: "center" })
            )
          ),
        ]);
      });
      rows.push([
        cell("المجموع", totalCell),
        cell(formatNumber(report.totalResearch), totalCell),
        ...report.formationPerformance.map((formation) =>
          cell(formatNumber(formation.research), totalCell)
        ),
      ]);
    }

    appendSheet(
      workbook,
      "الأبحاث حسب السنة",
      rows,
      [{ wch: 12 }, { wch: 12 }, ...formationNames.map(() => ({ wch: 18 }))],
      merges,
      [{ hpt: 24 }, { hpt: 22 }]
    );
  }

  {
    const span = 3;
    const merges: { s: { r: number; c: number }; e: { r: number; c: number } }[] = [];
    const rows: object[][] = [
      [banner("النشاطات الأكاديمية المضافة في الجامعة", 14, NAVY), ...pad(span - 1)],
      [
        banner(
          `المجموع: ${formatNumber(report.totalActivities)} نشاطاً، ويشمل المؤتمرات والندوات وورش العمل وبقية التبويبات.`,
          10,
          "64748B",
          false
        ),
        ...pad(span - 1),
      ],
      [cell("نوع النشاط", summaryHead), cell("العدد", summaryHead), cell("النسبة من المجموع", summaryHead)],
    ];
    merges.push(
      { s: { r: 0, c: 0 }, e: { r: 0, c: span - 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: span - 1 } }
    );

    report.activitiesByType.forEach((activity, index) => {
      const fill = zebra(index);
      const share =
        report.totalActivities > 0
          ? `${formatNumber(Math.round((activity.count / report.totalActivities) * 1000) / 10)}%`
          : "0%";
      rows.push([
        cell(activity.label, textStyle({ fill, align: "right", bold: true })),
        cell(formatNumber(activity.count), textStyle({ fill, align: "center", bold: true })),
        cell(share, textStyle({ fill, align: "center" })),
      ]);
    });
    rows.push([
      cell("المجموع", totalCell),
      cell(formatNumber(report.totalActivities), totalCell),
      cell(report.totalActivities > 0 ? "100%" : "0%", totalCell),
    ]);

    rows.push(pad(span));
    const formationTitle = rows.length;
    rows.push([banner("النشاطات حسب التشكيل", 12, NAVY), ...pad(span - 1)]);
    merges.push({ s: { r: formationTitle, c: 0 }, e: { r: formationTitle, c: span - 1 } });
    rows.push([
      cell("التشكيل", detailHead),
      cell("عدد النشاطات", detailHead),
      cell("عدد الأبحاث", detailHead),
    ]);
    report.formationPerformance.forEach((formation, index) => {
      const fill = zebra(index);
      rows.push([
        cell(formation.entity, textStyle({ fill, align: "right", bold: true })),
        cell(formatNumber(formation.activities), textStyle({ fill, align: "center", bold: true })),
        cell(formatNumber(formation.research), textStyle({ fill, align: "center" })),
      ]);
    });

    appendSheet(
      workbook,
      "النشاطات",
      rows,
      [{ wch: 32 }, { wch: 16 }, { wch: 18 }],
      merges,
      [{ hpt: 24 }, { hpt: 28 }]
    );
  }

  {
    const span = 6;
    const merges: { s: { r: number; c: number }; e: { r: number; c: number } }[] = [];
    const rows: object[][] = [
      [banner("الأعلى إنجازاً في كل تشكيل", 14, NAVY), ...pad(span - 1)],
      [
        banner("القسم أو الفرع الأعلى، ثم أعلى 3 باحثين في التشكيل.", 10, "64748B", false),
        ...pad(span - 1),
      ],
    ];
    merges.push(
      { s: { r: 0, c: 0 }, e: { r: 0, c: span - 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: span - 1 } }
    );

    for (const formation of report.formationPerformance) {
      rows.push(pad(span));
      const titleRow = rows.length;
      rows.push([
        cell(
          `${formation.entity} · ${formatNumber(formation.research)} بحث · ${formatNumber(formation.activities)} نشاط`,
          textStyle({ bold: true, fill: "E2E8F0", align: "right", color: NAVY })
        ),
        ...pad(span - 1),
      ]);
      merges.push({ s: { r: titleRow, c: 0 }, e: { r: titleRow, c: span - 1 } });
      rows.push([
        cell("الوحدة الأعلى", detailHead),
        cell("النوع", detailHead),
        cell("الأبحاث", detailHead),
        cell("النشاطات", detailHead),
        cell("النقاط", detailHead),
        cell("الباحث الأعلى في الوحدة", detailHead),
      ]);
      if (formation.bestUnit) {
        rows.push([
          cell(formation.bestUnit.name, textStyle({ fill: "EFF6FF", align: "right", bold: true, wrap: true })),
          cell(formation.bestUnit.kind, textStyle({ fill: "EFF6FF", align: "center" })),
          cell(formatNumber(formation.bestUnit.research), textStyle({ fill: "EFF6FF", align: "center" })),
          cell(formatNumber(formation.bestUnit.activities), textStyle({ fill: "EFF6FF", align: "center" })),
          cell(formatNumber(formation.bestUnit.score), textStyle({ fill: "EFF6FF", align: "center", bold: true })),
          cell(researcherCell(formation.bestUnit.topResearcher), textStyle({ fill: "EFF6FF", wrap: true })),
        ]);
      } else {
        rows.push([
          cell("لم يُسجَّل إنجاز بعد", textStyle({ fill: "F8FAFC", align: "center" })),
          ...pad(span - 1),
        ]);
        merges.push({ s: { r: rows.length - 1, c: 0 }, e: { r: rows.length - 1, c: span - 1 } });
      }

      rows.push([
        cell("الترتيب", summaryHead),
        cell("الباحث", summaryHead),
        cell("القسم أو الفرع", summaryHead),
        cell("النقاط", summaryHead),
        cell("الأبحاث", summaryHead),
        cell("النشاطات", summaryHead),
      ]);
      if (formation.topResearchers.length === 0) {
        rows.push([
          cell("لا يوجد باحث بإنجاز مسجّل في هذا التشكيل.", textStyle({ fill: "F8FAFC", align: "center" })),
          ...pad(span - 1),
        ]);
        merges.push({ s: { r: rows.length - 1, c: 0 }, e: { r: rows.length - 1, c: span - 1 } });
      } else {
        formation.topResearchers.forEach((researcher, index) => {
          const fill = zebra(index);
          rows.push([
            cell(formatNumber(researcher.rank), textStyle({ fill, align: "center", bold: true })),
            cell(researcher.displayName, textStyle({ fill, align: "right", bold: true, wrap: true })),
            cell(researcher.department, textStyle({ fill, align: "right", wrap: true })),
            cell(formatNumber(researcher.score), textStyle({ fill, align: "center", bold: true })),
            cell(formatNumber(researcher.research), textStyle({ fill, align: "center" })),
            cell(formatNumber(researcher.activities), textStyle({ fill, align: "center" })),
          ]);
        });
      }
    }

    appendSheet(
      workbook,
      "الأعلى إنجازاً",
      rows,
      [{ wch: 28 }, { wch: 28 }, { wch: 22 }, { wch: 12 }, { wch: 12 }, { wch: 42 }],
      merges,
      [{ hpt: 24 }, { hpt: 22 }]
    );
  }

  {
    const span = 8;
    const merges: { s: { r: number; c: number }; e: { r: number; c: number } }[] = [];
    const rows: object[][] = [
      [banner("الباحث الأعلى من كل قسم وفرع", 14, NAVY), ...pad(span - 1)],
      [
        banner("يعرض كل وحدة فيها باحثون مسجّلون، مع الأبحاث والنشاطات والباحث الأعلى.", 10, "64748B", false),
        ...pad(span - 1),
      ],
      [
        cell("التشكيل", detailHead),
        cell("القسم أو الفرع", detailHead),
        cell("النوع", detailHead),
        cell("الباحثون", detailHead),
        cell("الأبحاث", detailHead),
        cell("النشاطات", detailHead),
        cell("النقاط", detailHead),
        cell("الباحث الأعلى", detailHead),
      ],
    ];
    merges.push(
      { s: { r: 0, c: 0 }, e: { r: 0, c: span - 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: span - 1 } }
    );

    let rowIndex = 0;
    for (const formation of report.formationPerformance) {
      for (const unit of formation.units) {
        const fill = zebra(rowIndex);
        rowIndex += 1;
        rows.push([
          cell(formation.entity, textStyle({ fill, align: "right", bold: true, wrap: true })),
          cell(unit.name, textStyle({ fill, align: "right", wrap: true })),
          cell(unit.kind, textStyle({ fill, align: "center" })),
          cell(formatNumber(unit.researchers), textStyle({ fill, align: "center" })),
          cell(formatNumber(unit.research), textStyle({ fill, align: "center", bold: true })),
          cell(formatNumber(unit.activities), textStyle({ fill, align: "center" })),
          cell(formatNumber(unit.score), textStyle({ fill, align: "center" })),
          cell(researcherCell(unit.topResearcher), textStyle({ fill, align: "right", wrap: true })),
        ]);
      }
    }

    if (rowIndex === 0) {
      rows.push([
        cell("لا توجد أقسام أو فروع مسجّلة.", textStyle({ fill: "F8FAFC", align: "center" })),
        ...pad(span - 1),
      ]);
      merges.push({ s: { r: rows.length - 1, c: 0 }, e: { r: rows.length - 1, c: span - 1 } });
    }

    appendSheet(
      workbook,
      "الأقسام والفروع",
      rows,
      [
        { wch: 26 },
        { wch: 26 },
        { wch: 10 },
        { wch: 12 },
        { wch: 12 },
        { wch: 12 },
        { wch: 12 },
        { wch: 48 },
      ],
      merges,
      [{ hpt: 24 }, { hpt: 22 }]
    );
  }

  {
    const span = 4;
    const merges: { s: { r: number; c: number }; e: { r: number; c: number } }[] = [];
    const rows: object[][] = [
      [banner("التسجيل في التشكيلات والأقسام والفروع", 14, NAVY), ...pad(span - 1)],
      [
        banner(
          `العدد الكلي للتسجيل: ${formatNumber(report.totalResearchers)} · التشكيلات المسجّلة: ${formatNumber(report.registeredFormations)}`,
          10,
          "64748B",
          false
        ),
        ...pad(span - 1),
      ],
      [
        cell("اسم التشكيل", summaryHead),
        cell("عدد الأقسام أو الفروع", summaryHead),
        cell("عدد الباحثين المسجلين", summaryHead),
        cell("الأبحاث", summaryHead),
      ],
    ];
    merges.push(
      { s: { r: 0, c: 0 }, e: { r: 0, c: span - 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: span - 1 } }
    );

    if (report.formations.length === 0) {
      rows.push([
        cell("لا يوجد باحثون مسجّلون.", textStyle({ fill: "F8FAFC", align: "center" })),
        ...pad(span - 1),
      ]);
      merges.push({ s: { r: rows.length - 1, c: 0 }, e: { r: rows.length - 1, c: span - 1 } });
    } else {
      for (const formation of report.formations) {
        const performance = report.formationPerformance.find((item) => item.entity === formation.entity);
        rows.push([
          cell(formation.entity, summaryCell),
          cell(formation.unitsLabel, summaryCell),
          cell(formatNumber(formation.researchers), summaryCell),
          cell(formatNumber(performance?.research ?? 0), summaryCell),
        ]);
      }
      rows.push([
        cell("المجموع", totalCell),
        cell(grandUnitsLabel(report.formations), totalCell),
        cell(formatNumber(report.totalResearchers), totalCell),
        cell(formatNumber(report.totalResearch), totalCell),
      ]);
    }

    rows.push(pad(span));
    const detailTitleRow = rows.length;
    rows.push([banner("تفاصيل الأقسام والفروع", 12, NAVY), ...pad(span - 1)]);
    merges.push({ s: { r: detailTitleRow, c: 0 }, e: { r: detailTitleRow, c: span - 1 } });
    rows.push([
      cell("اسم التشكيل", detailHead),
      cell("القسم أو الفرع", detailHead),
      cell("النوع", detailHead),
      cell("عدد الباحثين", detailHead),
    ]);

    for (const formation of report.formations) {
      const formationRow = rows.length;
      rows.push([
        cell(
          `${formation.entity} · ${formation.unitsLabel} · ${formatNumber(formation.researchers)} باحث`,
          textStyle({ bold: true, fill: "E2E8F0", align: "right", color: NAVY })
        ),
        ...pad(span - 1),
      ]);
      merges.push({ s: { r: formationRow, c: 0 }, e: { r: formationRow, c: span - 1 } });

      const visibleUnits = formation.units.filter((unit) => unit.researchers > 0 || unit.kind !== "—");
      visibleUnits.forEach((unit, index) => {
        const fill = zebra(index);
        rows.push([
          cell(formation.entity, textStyle({ fill, align: "right", bold: true })),
          cell(unit.name, textStyle({ fill, align: "right", wrap: true })),
          cell(unit.kind, textStyle({ fill, align: "center" })),
          cell(formatNumber(unit.researchers), textStyle({ fill, align: "center", bold: true })),
        ]);
      });
    }

    appendSheet(
      workbook,
      "التسجيل",
      rows,
      [{ wch: 36 }, { wch: 28 }, { wch: 24 }, { wch: 18 }],
      merges,
      [{ hpt: 24 }, { hpt: 22 }]
    );
  }

  XLSX.writeFile(workbook, `${reportFileTitle(report.generatedAt)}.xlsx`);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderFacultyGeneralPdfHtml(
  report: FacultyGeneralReport,
  logoUrl: string
): string {
  const dateLabel = reportDateLabel(report.generatedAt);
  const title = reportFileTitle(report.generatedAt);

  const leaderCards =
    report.topResearchers.length === 0
      ? `<p class="empty-note">لم يُسجَّل إنجاز بحثي أو أكاديمي بعد.</p>`
      : `<div class="leaders">${report.topResearchers
          .map(
            (researcher) => `<article class="leader rank-${researcher.rank}">
              <span class="badge">${formatNumber(researcher.rank)}</span>
              <strong>${escapeHtml(researcher.displayName)}</strong>
              <p>${escapeHtml(researcher.entity)} · ${escapeHtml(researcher.department)}</p>
              <p class="nums">${formatNumber(researcher.score)} نقطة · ${formatNumber(researcher.research)} بحث · ${formatNumber(researcher.activities)} نشاط</p>
            </article>`
          )
          .join("")}</div>`;

  const formationRows =
    report.formationPerformance.length === 0
      ? `<tr><td class="empty" colspan="7">لا توجد بيانات إنجاز.</td></tr>`
      : `${[...report.formationPerformance]
          .sort((a, b) => b.research - a.research || b.activities - a.activities)
          .map(
            (formation) => `<tr>
              <td class="name">${escapeHtml(formation.entity)}</td>
              <td class="center" dir="ltr">${formatNumber(formation.researchers)}</td>
              <td class="center" dir="ltr">${formatNumber(formation.research)}</td>
              <td class="center" dir="ltr">${formatNumber(formation.activities)}</td>
              <td class="center" dir="ltr">${formatNumber(formation.score)}</td>
              <td>${escapeHtml(unitLeadLabel(formation.bestUnit))}</td>
              <td>${escapeHtml(researcherCell(formation.topResearcher))}</td>
            </tr>`
          )
          .join("")}
        <tr class="total">
          <td class="name">المجموع</td>
          <td class="center" dir="ltr">${formatNumber(report.totalResearchers)}</td>
          <td class="center" dir="ltr">${formatNumber(report.totalResearch)}</td>
          <td class="center" dir="ltr">${formatNumber(report.totalActivities)}</td>
          <td class="center" dir="ltr">${formatNumber(report.formationPerformance.reduce((sum, formation) => sum + formation.score, 0))}</td>
          <td></td>
          <td></td>
        </tr>`;

  const yearRows =
    report.researchByYear.length === 0
      ? `<tr><td class="empty" colspan="2">لا توجد أبحاث مضافة بعد.</td></tr>`
      : `${report.researchByYear
          .map(
            (row) => `<tr>
              <td class="center" dir="ltr">${formatNumber(row.year)}</td>
              <td class="center" dir="ltr">${formatNumber(row.count)}</td>
            </tr>`
          )
          .join("")}
        <tr class="total">
          <td class="name">كل السنوات</td>
          <td class="center" dir="ltr">${formatNumber(report.totalResearch)}</td>
        </tr>`;

  const yearByFormation =
    report.formationPerformance.length === 0
      ? `<p class="empty-note">لا توجد تشكيلات لعرض أبحاثها حسب السنة.</p>`
      : report.formationPerformance
          .map(
            (formation) => `<div class="year-block">
              <strong>${escapeHtml(formation.entity)}</strong>
              <span>${escapeHtml(yearLabel(formation.researchByYear))} · المجموع ${formatNumber(formation.research)}</span>
            </div>`
          )
          .join("");

  const activityRows = report.activitiesByType
    .map((activity) => {
      const share =
        report.totalActivities > 0
          ? `${formatNumber(Math.round((activity.count / report.totalActivities) * 1000) / 10)}%`
          : "0%";
      return `<tr>
        <td class="name">${escapeHtml(activity.label)}</td>
        <td class="center" dir="ltr">${formatNumber(activity.count)}</td>
        <td class="center" dir="ltr">${share}</td>
      </tr>`;
    })
    .join("");

  const formationLeaders = report.formationPerformance
    .map((formation) => {
      const topRows =
        formation.topResearchers.length === 0
          ? `<tr><td class="empty" colspan="5">لا يوجد باحث بإنجاز مسجّل في هذا التشكيل.</td></tr>`
          : formation.topResearchers
              .map(
                (researcher) => `<tr>
                  <td class="center" dir="ltr">${formatNumber(researcher.rank)}</td>
                  <td class="name">${escapeHtml(researcher.displayName)}</td>
                  <td>${escapeHtml(researcher.department)}</td>
                  <td class="center" dir="ltr">${formatNumber(researcher.score)}</td>
                  <td class="center" dir="ltr">${formatNumber(researcher.research)} / ${formatNumber(researcher.activities)}</td>
                </tr>`
              )
              .join("");
      return `<section class="block">
        <h3>${escapeHtml(formation.entity)}</h3>
        <p class="lead">الوحدة الأعلى: ${escapeHtml(unitLeadLabel(formation.bestUnit))}</p>
        <table>
          <thead>
            <tr>
              <th>الترتيب</th>
              <th>الباحث</th>
              <th>القسم أو الفرع</th>
              <th>النقاط</th>
              <th>أبحاث / نشاطات</th>
            </tr>
          </thead>
          <tbody>${topRows}</tbody>
        </table>
      </section>`;
    })
    .join("");

  const unitRows =
    report.formationPerformance.flatMap((formation) => formation.units).length === 0
      ? `<tr><td class="empty" colspan="8">لا توجد أقسام أو فروع مسجّلة.</td></tr>`
      : report.formationPerformance
          .map((formation) => {
            const rows = formation.units
              .map(
                (unit) => `<tr>
                  <td class="name">${escapeHtml(formation.entity)}</td>
                  <td>${escapeHtml(unit.name)}</td>
                  <td class="center">${escapeHtml(unit.kind)}</td>
                  <td class="center" dir="ltr">${formatNumber(unit.researchers)}</td>
                  <td class="center" dir="ltr">${formatNumber(unit.research)}</td>
                  <td class="center" dir="ltr">${formatNumber(unit.activities)}</td>
                  <td class="center" dir="ltr">${formatNumber(unit.score)}</td>
                  <td>${escapeHtml(researcherCell(unit.topResearcher))}</td>
                </tr>`
              )
              .join("");
            return `<tr class="group"><td colspan="8">${escapeHtml(formation.entity)} · ${formatNumber(formation.researchers)} باحث · ${formatNumber(formation.research)} بحث · ${formatNumber(formation.activities)} نشاط</td></tr>${rows}`;
          })
          .join("");

  const registrationRows =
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

  return `<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    @page { size: A4 landscape; margin: 10mm 10mm 12mm; }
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
    .meta { margin: 0 0 8px; text-align: center; color: #64748b; font-size: 11px; }
    .opening {
      margin: 0 0 10px;
      padding: 10px 12px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      line-height: 1.7;
      font-size: 13px;
    }
    .stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 0 0 12px; }
    .stat { border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 10px; background: #eff6ff; }
    .stat span { display: block; color: #64748b; font-size: 11px; }
    .stat strong { display: block; margin-top: 2px; color: #0f2744; font-size: 18px; direction: ltr; text-align: right; }
    h2 { margin: 14px 0 6px; font-size: 15px; color: #0f2744; }
    h3 { margin: 10px 0 4px; font-size: 13px; color: #0f2744; }
    .lead { margin: 0 0 6px; color: #334155; font-size: 12px; }
    .note { margin: 0 0 8px; color: #92400e; background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; padding: 6px 8px; font-size: 11px; }
    .leaders { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 8px; margin-bottom: 8px; }
    .leader { border: 1px solid #cbd5e1; border-radius: 10px; padding: 10px; background: #fff; }
    .leader.rank-1 { background: #fffbeb; border-color: #f59e0b; }
    .leader.rank-2 { background: #f8fafc; }
    .leader.rank-3 { background: #fff7ed; }
    .leader .badge {
      display: inline-flex;
      width: 22px;
      height: 22px;
      align-items: center;
      justify-content: center;
      border-radius: 999px;
      background: #0f2744;
      color: #fff;
      font-size: 11px;
      margin-bottom: 6px;
    }
    .leader strong { display: block; font-size: 13px; }
    .leader p { margin: 3px 0 0; color: #475569; font-size: 11px; }
    .leader .nums { color: #0f2744; font-weight: 700; }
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
    .empty-note { color: #64748b; font-size: 12px; }
    .year-block {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 6px 8px;
      margin-bottom: 4px;
      font-size: 12px;
    }
    .year-block span { color: #334155; }
    .block { break-inside: avoid; page-break-inside: avoid; margin-bottom: 8px; }
    .foot { margin-top: 10px; text-align: center; color: #94a3b8; font-size: 10px; }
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
  <p class="meta">${escapeHtml(dateLabel)}</p>
  <p class="opening">${escapeHtml(report.opening)}</p>
  <div class="stats">
    <div class="stat"><span>الباحثون المسجّلون</span><strong>${formatNumber(report.totalResearchers)}</strong></div>
    <div class="stat"><span>التشكيلات المسجّلة</span><strong>${formatNumber(report.registeredFormations)}</strong></div>
    <div class="stat"><span>الأبحاث المضافة لكل السنوات</span><strong>${formatNumber(report.totalResearch)}</strong></div>
    <div class="stat"><span>النشاطات الأكاديمية المضافة</span><strong>${formatNumber(report.totalActivities)}</strong></div>
  </div>

  <h2>1. أعلى 3 باحثين في الجامعة</h2>
  <p class="note">الترتيب يعتمد نقاط لوحة المقارنة في المنصة، ثم عدد الأبحاث، ثم عدد النشاطات.</p>
  ${leaderCards}

  <h2>2. ملخص التشكيلات</h2>
  <table class="summary">
    <colgroup>
      <col style="width:16%" /><col style="width:8%" /><col style="width:8%" /><col style="width:8%" /><col style="width:8%" /><col style="width:26%" /><col style="width:26%" />
    </colgroup>
    <thead>
      <tr>
        <th>التشكيل</th>
        <th>الباحثون</th>
        <th>الأبحاث</th>
        <th>النشاطات</th>
        <th>النقاط</th>
        <th>القسم أو الفرع الأعلى</th>
        <th>الباحث الأعلى</th>
      </tr>
    </thead>
    <tbody>${formationRows}</tbody>
  </table>

  <h2>3. الأبحاث في الجامعة حسب السنة</h2>
  <table class="summary" style="width:42%">
    <thead>
      <tr><th>السنة</th><th>عدد الأبحاث</th></tr>
    </thead>
    <tbody>${yearRows}</tbody>
  </table>
  <h3>الأبحاث لكل سنة ولكل تشكيل</h3>
  ${yearByFormation}

  <h2>4. النشاطات الأكاديمية المضافة</h2>
  <table class="summary" style="width:56%">
    <thead>
      <tr><th>نوع النشاط</th><th>العدد</th><th>النسبة</th></tr>
    </thead>
    <tbody>
      ${activityRows}
      <tr class="total">
        <td class="name">المجموع</td>
        <td class="center" dir="ltr">${formatNumber(report.totalActivities)}</td>
        <td class="center">${report.totalActivities > 0 ? "100%" : "0%"}</td>
      </tr>
    </tbody>
  </table>

  <h2>5. الأعلى إنجازاً في كل تشكيل</h2>
  ${formationLeaders || `<p class="empty-note">لا توجد تشكيلات لعرضها.</p>`}

  <h2>6. الباحث الأعلى من كل قسم وفرع</h2>
  <table>
    <colgroup>
      <col style="width:14%" /><col style="width:14%" /><col style="width:7%" /><col style="width:8%" /><col style="width:8%" /><col style="width:8%" /><col style="width:8%" /><col style="width:33%" />
    </colgroup>
    <thead>
      <tr>
        <th>التشكيل</th>
        <th>القسم أو الفرع</th>
        <th>النوع</th>
        <th>الباحثون</th>
        <th>الأبحاث</th>
        <th>النشاطات</th>
        <th>النقاط</th>
        <th>الباحث الأعلى</th>
      </tr>
    </thead>
    <tbody>${unitRows}</tbody>
  </table>

  <h2>7. التسجيل في التشكيلات</h2>
  <table class="summary">
    <colgroup><col style="width:46%" /><col style="width:27%" /><col style="width:27%" /></colgroup>
    <thead>
      <tr>
        <th>اسم التشكيل</th>
        <th>عدد الأقسام أو الفروع</th>
        <th>عدد الباحثين المسجلين</th>
      </tr>
    </thead>
    <tbody>${registrationRows}</tbody>
  </table>
  <p class="foot">جامعة البصرة · واحة الباحث · ${escapeHtml(title)}</p>
</body>
</html>`;
}

export function exportFacultyGeneralPdf(report: FacultyGeneralReport): boolean {
  const printWindow = window.open("", "_blank");
  if (!printWindow) return false;

  const logoUrl = `${window.location.origin}/logo.png`;
  printWindow.document.write(renderFacultyGeneralPdfHtml(report, logoUrl));
  printWindow.document.close();
  printWindow.focus();
  setTimeout(() => printWindow.print(), 400);
  return true;
}
