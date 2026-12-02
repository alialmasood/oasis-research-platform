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
  const data = await getPublicAcademicProfileBySlug(slug, "en");
  const origin = getSiteOrigin();

  if (!data?.profileSlug) {
    return {
      title: "Academic profile unavailable",
      robots: { index: false, follow: false },
    };
  }

  return buildPublicCvMetadata({
    data,
    locale: "en",
    origin,
    slug: data.profileSlug,
  });
}

export default async function PublicCvEnglishPage({ params }: PageProps) {
  const { slug } = await params;
  const data = await getPublicAcademicProfileBySlug(slug, "en");
  if (!data?.profileSlug) notFound();

  return (
    <PublicCvPageView data={data} locale="en" slug={data.profileSlug} />
  );
}
