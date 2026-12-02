import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getPublicAcademicProfileBySlug } from "@/lib/cv/publicAcademicProfile";
import { buildPublicCvMetadata } from "@/lib/cv/publicCvSeo";
import { getSiteOrigin } from "@/lib/cv/siteUrl";
import { PublicCvPageView } from "@/components/cv/PublicCvPage";

/** دائماً حيّ: تعطيل النشر العام يظهر فوراً دون Cache قديم */
export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const data = await getPublicAcademicProfileBySlug(slug, "ar");
  const origin = getSiteOrigin();

  if (!data?.profileSlug) {
    return {
      title: "السيرة الذاتية غير متاحة",
      robots: { index: false, follow: false },
    };
  }

  return buildPublicCvMetadata({
    data,
    locale: "ar",
    origin,
    slug: data.profileSlug,
  });
}

export default async function PublicCvArabicPage({ params }: PageProps) {
  const { slug } = await params;
  const data = await getPublicAcademicProfileBySlug(slug, "ar");
  if (!data?.profileSlug) notFound();

  return (
    <PublicCvPageView data={data} locale="ar" slug={data.profileSlug} />
  );
}
