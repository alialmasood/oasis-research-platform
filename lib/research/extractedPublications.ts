import { prisma } from "@/lib/db";
import { resolveExternalProfileMetrics } from "@/lib/research/externalProfileMetrics";
import {
  filterExtractedOnly,
  formatPublicationSources,
  type ExtractedPublication,
} from "@/lib/research/extractedPublicationsShared";

export type { ExtractedPublication };
export { filterExtractedOnly, formatPublicationSources };

export async function getExtractedPublicationsForUser(
  userId: string
): Promise<ExtractedPublication[]> {
  const [links, profile, localResearch] = await Promise.all([
    prisma.researcherLinks.findUnique({ where: { userId } }),
    prisma.user.findUnique({
      where: { id: userId },
      select: { fullNameAr: true, fullNameEn: true, email: true },
    }),
    prisma.research.findMany({
      where: { researcherId: userId },
      select: {
        title: true,
        year: true,
        doi: true,
        researchUrl: true,
        downloadUrl: true,
        categories: true,
      },
      orderBy: [{ year: "desc" }, { updatedAt: "desc" }],
    }),
  ]);

  const preferredName =
    profile?.fullNameEn?.trim() || profile?.fullNameAr?.trim() || null;

  try {
    const metrics = await resolveExternalProfileMetrics({
      links,
      officialEmail: profile?.email ?? null,
      preferredName,
      nameCandidates: [profile?.fullNameEn, profile?.fullNameAr],
      localPublications: localResearch.map((row) => ({
        title: row.title,
        year: row.year,
        doi: row.doi,
        researchUrl: row.researchUrl,
        downloadUrl: row.downloadUrl,
        categories: row.categories,
      })),
    });

    const extracted = filterExtractedOnly(metrics.recentWorks ?? []);
    await cacheExtractedCount(userId, extracted.length);
    return extracted;
  } catch (error) {
    console.error("getExtractedPublicationsForUser failed:", error);
    return [];
  }
}

/** حفظ عدد المستخرجة لعرضه في الشريط الجانبي وبطاقات الإحصاء */
export async function cacheExtractedCount(
  userId: string,
  count: number
): Promise<void> {
  try {
    await prisma.researcherLinks.upsert({
      where: { userId },
      create: {
        userId,
        extractedCount: count,
        extractedCountedAt: new Date(),
      },
      update: {
        extractedCount: count,
        extractedCountedAt: new Date(),
      },
    });
  } catch (error) {
    console.error("cacheExtractedCount failed:", error);
  }
}
