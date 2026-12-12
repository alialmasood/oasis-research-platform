import type { MetadataRoute } from "next";
import { prisma } from "@/lib/db";
import { getSiteOrigin } from "@/lib/cv/siteUrl";
import { buildPublicCvLocalePath } from "@/lib/cv/publicAcademicProfile";
import { backfillMissingProfileSlugs } from "@/lib/cv/slug";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = getSiteOrigin();

  try {
    await backfillMissingProfileSlugs({ take: 50 });
  } catch {
    // الفهرس يبقى صالحاً حتى لو تعذّر إنشاء بعض الروابط الناقصة
  }

  const researchers = await prisma.user.findMany({
    where: {
      role: "RESEARCHER",
      isActive: true,
      cvPublicEnabled: true,
      profileSlug: { not: null },
    },
    select: {
      profileSlug: true,
      updatedAt: true,
    },
    orderBy: { updatedAt: "desc" },
    take: 4500,
  });

  const cvEntries: MetadataRoute.Sitemap = researchers.flatMap((r) => {
    if (!r.profileSlug) return [];
    const arPath = buildPublicCvLocalePath(r.profileSlug, "ar");
    const enPath = buildPublicCvLocalePath(r.profileSlug, "en");
    return [
      {
        url: `${origin}${arPath}`,
        lastModified: r.updatedAt,
        changeFrequency: "weekly" as const,
        priority: 0.8,
        alternates: {
          languages: {
            ar: `${origin}${arPath}`,
            en: `${origin}${enPath}`,
          },
        },
      },
      {
        url: `${origin}${enPath}`,
        lastModified: r.updatedAt,
        changeFrequency: "weekly" as const,
        priority: 0.75,
        alternates: {
          languages: {
            ar: `${origin}${arPath}`,
            en: `${origin}${enPath}`,
          },
        },
      },
    ];
  });

  return [
    {
      url: origin,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${origin}/researchers`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${origin}/about/creator`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.85,
    },
    ...cvEntries,
  ];
}
