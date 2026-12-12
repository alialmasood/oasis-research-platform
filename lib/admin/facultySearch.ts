import { DEGREE_LABELS, type FacultyDegreeType, type FacultyMember } from "./facultyTypes";

const DEGREE_ORDER = Object.keys(DEGREE_LABELS) as FacultyDegreeType[];

/** أعلى الشهادات الظاهرة فعليًا، بترتيب قائمة الشهادات */
export function presentDegreeTypes(
  types: Array<FacultyDegreeType | null | undefined>
): FacultyDegreeType[] {
  const present = new Set(types.filter((type): type is FacultyDegreeType => !!type));
  return DEGREE_ORDER.filter((type) => present.has(type));
}

function completionSearchText(percent: number): string {
  if (percent === 100) return "مكتمل 100%";
  return `${percent}%`;
}

/** نص أعمدة الجدول الظاهرة، بالإضافة لحقول البحث السابقة غير المعروضة */
export function facultyMemberSearchText(member: FacultyMember): string {
  return [
    member.displayName,
    member.fullNameAr,
    member.fullNameEn,
    member.academicTitle,
    member.email,
    member.phone,
    member.entity,
    member.department,
    member.generalSpecialization,
    member.specificSpecialization,
    member.highestDegree,
    String(member.degreesCount),
    member.appointmentYear != null ? String(member.appointmentYear) : "",
    member.gender,
    completionSearchText(member.profileCompletePercent),
    member.employeeNumber,
  ]
    .filter((part) => part != null && String(part).trim() !== "")
    .join(" ")
    .toLowerCase();
}

export function facultyMemberMatchesSearch(member: FacultyMember, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (q === "غير مكتمل" || q === "ناقص") return member.profileCompletePercent < 100;
  return facultyMemberSearchText(member).includes(q);
}

export function applyFacultyMemoryFilters(
  members: FacultyMember[],
  filters: { search: string; completion: string }
): FacultyMember[] {
  let rows = members;
  const query = filters.search.trim();
  if (query) rows = rows.filter((member) => facultyMemberMatchesSearch(member, query));
  if (filters.completion === "complete") {
    rows = rows.filter((member) => member.profileCompletePercent === 100);
  } else if (filters.completion === "incomplete") {
    rows = rows.filter((member) => member.profileCompletePercent < 100);
  }
  return rows;
}
