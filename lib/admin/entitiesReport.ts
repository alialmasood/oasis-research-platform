import { prisma } from "@/lib/db";
import { FACULTY_BASE_WHERE } from "@/lib/admin/facultyRepo";
import { assembleEntitiesReport, type EntitiesReport } from "@/lib/admin/entitiesReportModel";
import { loadUniversityCatalog } from "@/lib/universityCatalog";

export async function buildEntitiesReport(): Promise<EntitiesReport> {
  const users = await prisma.user.findMany({
    where: FACULTY_BASE_WHERE,
    select: {
      fullNameAr: true,
      fullNameEn: true,
      academicTitle: true,
      entity: true,
      department: true,
      isActive: true,
    },
  });

  const catalog = await loadUniversityCatalog();
  return assembleEntitiesReport(users, new Date(), catalog);
}
