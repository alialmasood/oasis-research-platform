import { prisma } from "@/lib/db";
import { FACULTY_BASE_WHERE } from "@/lib/admin/facultyRepo";

export const ACTIVITY_TYPE_LABELS = {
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

export type ActivityTypeKey = keyof typeof ACTIVITY_TYPE_LABELS;

export type FacultyActivityCounts = Record<ActivityTypeKey, number> & {
  research: number;
};

export type FacultyPerformanceMember = {
  id: string;
  name: string;
  academicTitle: string;
  entity: string | null;
  department: string | null;
  research: number;
  activities: number;
  score: number;
  counts: FacultyActivityCounts;
  researchByYear: Record<number, number>;
};

function displayName(fullNameAr: string | null, fullNameEn: string | null): string {
  return fullNameAr?.trim() || fullNameEn?.trim() || "باحث";
}

function mapCounts(rows: Array<{ researcherId: string; _count: { _all: number } }>) {
  return Object.fromEntries(rows.map((row) => [row.researcherId, row._count._all]));
}

/** نفس أوزان لوحة المقارنة حتى يتوافق الأعلى إنجازاً مع ترتيب المنصة */
export function comparisonScore(counts: FacultyActivityCounts): number {
  return (
    counts.research * 5 +
    counts.journals * 3 +
    counts.reviewing * 2 +
    counts.supervision * 4 +
    counts.courses * 2 +
    counts.seminars * 2 +
    counts.workshops * 2 +
    counts.conferences * 2 +
    counts.committees * 2 +
    counts.volunteering * 2 +
    counts.fieldVisits * 2 +
    counts.assignments * 1 +
    counts.certificates * 1 +
    counts.thanks * 1 +
    counts.positions * 1
  );
}

function sumActivities(counts: FacultyActivityCounts): number {
  return (Object.keys(ACTIVITY_TYPE_LABELS) as ActivityTypeKey[]).reduce(
    (sum, key) => sum + counts[key],
    0
  );
}

export async function loadFacultyGeneralPerformance(): Promise<FacultyPerformanceMember[]> {
  const faculty = await prisma.user.findMany({
    where: FACULTY_BASE_WHERE,
    select: {
      id: true,
      fullNameAr: true,
      fullNameEn: true,
      academicTitle: true,
      entity: true,
      department: true,
    },
  });

  const ids = faculty.map((member) => member.id);
  if (ids.length === 0) return [];

  const inFaculty = { researcherId: { in: ids } };

  const [
    researchRows,
    researchYearRows,
    conferenceRows,
    seminarRows,
    workshopRows,
    courseRows,
    positionRows,
    assignmentRows,
    thankRows,
    committeeRows,
    certificateRows,
    journalRows,
    supervisionRows,
    reviewingRows,
    volunteeringRows,
    fieldVisitRows,
  ] = await Promise.all([
    prisma.research.groupBy({ by: ["researcherId"], _count: { _all: true }, where: inFaculty }),
    prisma.research.groupBy({
      by: ["researcherId", "year"],
      _count: { _all: true },
      where: inFaculty,
    }),
    prisma.researcherConference.groupBy({
      by: ["researcherId"],
      _count: { _all: true },
      where: inFaculty,
    }),
    prisma.seminar.groupBy({ by: ["researcherId"], _count: { _all: true }, where: inFaculty }),
    prisma.workshop.groupBy({ by: ["researcherId"], _count: { _all: true }, where: inFaculty }),
    prisma.course.groupBy({ by: ["researcherId"], _count: { _all: true }, where: inFaculty }),
    prisma.position.groupBy({ by: ["researcherId"], _count: { _all: true }, where: inFaculty }),
    prisma.assignment.groupBy({ by: ["researcherId"], _count: { _all: true }, where: inFaculty }),
    prisma.thankYouLetter.groupBy({ by: ["researcherId"], _count: { _all: true }, where: inFaculty }),
    prisma.committee.groupBy({ by: ["researcherId"], _count: { _all: true }, where: inFaculty }),
    prisma.certificate.groupBy({ by: ["researcherId"], _count: { _all: true }, where: inFaculty }),
    prisma.journal.groupBy({ by: ["researcherId"], _count: { _all: true }, where: inFaculty }),
    prisma.supervision.groupBy({ by: ["researcherId"], _count: { _all: true }, where: inFaculty }),
    prisma.reviewing.groupBy({ by: ["researcherId"], _count: { _all: true }, where: inFaculty }),
    prisma.volunteering.groupBy({ by: ["researcherId"], _count: { _all: true }, where: inFaculty }),
    prisma.fieldVisit.groupBy({ by: ["researcherId"], _count: { _all: true }, where: inFaculty }),
  ]);

  const research = mapCounts(researchRows);
  const conferences = mapCounts(conferenceRows);
  const seminars = mapCounts(seminarRows);
  const workshops = mapCounts(workshopRows);
  const courses = mapCounts(courseRows);
  const positions = mapCounts(positionRows);
  const assignments = mapCounts(assignmentRows);
  const thanks = mapCounts(thankRows);
  const committees = mapCounts(committeeRows);
  const certificates = mapCounts(certificateRows);
  const journals = mapCounts(journalRows);
  const supervision = mapCounts(supervisionRows);
  const reviewing = mapCounts(reviewingRows);
  const volunteering = mapCounts(volunteeringRows);
  const fieldVisits = mapCounts(fieldVisitRows);

  const yearsByUser = new Map<string, Record<number, number>>();
  for (const row of researchYearRows) {
    const current = yearsByUser.get(row.researcherId) ?? {};
    current[row.year] = (current[row.year] ?? 0) + row._count._all;
    yearsByUser.set(row.researcherId, current);
  }

  return faculty.map((member) => {
    const counts: FacultyActivityCounts = {
      research: research[member.id] ?? 0,
      conferences: conferences[member.id] ?? 0,
      seminars: seminars[member.id] ?? 0,
      workshops: workshops[member.id] ?? 0,
      courses: courses[member.id] ?? 0,
      positions: positions[member.id] ?? 0,
      assignments: assignments[member.id] ?? 0,
      thanks: thanks[member.id] ?? 0,
      committees: committees[member.id] ?? 0,
      certificates: certificates[member.id] ?? 0,
      journals: journals[member.id] ?? 0,
      supervision: supervision[member.id] ?? 0,
      reviewing: reviewing[member.id] ?? 0,
      volunteering: volunteering[member.id] ?? 0,
      fieldVisits: fieldVisits[member.id] ?? 0,
    };

    return {
      id: member.id,
      name: displayName(member.fullNameAr, member.fullNameEn),
      academicTitle: member.academicTitle?.trim() || "",
      entity: member.entity,
      department: member.department,
      research: counts.research,
      activities: sumActivities(counts),
      score: comparisonScore(counts),
      counts,
      researchByYear: yearsByUser.get(member.id) ?? {},
    };
  });
}
