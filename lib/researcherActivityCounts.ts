import { prisma } from "@/lib/db";

export type ResearcherActivityCounts = {
  research: number;
  /** منشورات مستخرجة من المصادر الخارجية (غير مكررة مع اليدوي) */
  extractedResearch: number;
  conferences: number;
  positions: number;
  seminars: number;
  courses: number;
  workshops: number;
  assignments: number;
  thanks: number;
  committees: number;
  certificates: number;
  journals: number;
  supervision: number;
  reviewing: number;
  volunteering: number;
  fieldVisits: number;
};

/** قيم ابتدائية خفيفة للواجهة — تُحدَّث من العميل دون حجب التنقل */
export const EMPTY_RESEARCHER_ACTIVITY_COUNTS: ResearcherActivityCounts = {
  research: 0,
  extractedResearch: 0,
  conferences: 0,
  positions: 0,
  seminars: 0,
  courses: 0,
  workshops: 0,
  assignments: 0,
  thanks: 0,
  committees: 0,
  certificates: 0,
  journals: 0,
  supervision: 0,
  reviewing: 0,
  volunteering: 0,
  fieldVisits: 0,
};

export async function getResearcherActivityCounts(
  researcherId: string
): Promise<ResearcherActivityCounts> {
  const [
    research,
    links,
    conferences,
    positions,
    seminars,
    courses,
    workshops,
    assignments,
    thanks,
    committees,
    certificates,
    journals,
    supervision,
    reviewing,
    volunteering,
    fieldVisits,
  ] = await Promise.all([
    prisma.research.count({ where: { researcherId } }),
    prisma.researcherLinks.findUnique({
      where: { userId: researcherId },
      select: { extractedCount: true },
    }),
    prisma.researcherConference.count({ where: { researcherId } }),
    prisma.position.count({ where: { researcherId } }),
    prisma.seminar.count({ where: { researcherId } }),
    prisma.course.count({ where: { researcherId } }),
    prisma.workshop.count({ where: { researcherId } }),
    prisma.assignment.count({ where: { researcherId } }),
    prisma.thankYouLetter.count({ where: { researcherId } }),
    prisma.committee.count({ where: { researcherId } }),
    prisma.certificate.count({ where: { researcherId } }),
    prisma.journal.count({ where: { researcherId } }),
    prisma.supervision.count({ where: { researcherId } }),
    prisma.reviewing.count({ where: { researcherId } }),
    prisma.volunteering.count({ where: { researcherId } }),
    prisma.fieldVisit.count({ where: { researcherId } }),
  ]);

  return {
    research,
    extractedResearch: links?.extractedCount ?? 0,
    conferences,
    positions,
    seminars,
    courses,
    workshops,
    assignments,
    thanks,
    committees,
    certificates,
    journals,
    supervision,
    reviewing,
    volunteering,
    fieldVisits,
  };
}
