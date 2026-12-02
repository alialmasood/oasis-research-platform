import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getPublicAcademicProfileBySlug } from "@/lib/cv/publicAcademicProfile";
import { buildPublicCvLocaleAbsoluteUrl } from "@/lib/cv/publicAcademicProfile";
import { getSiteOrigin } from "@/lib/cv/siteUrl";
import { PublicCvDocumentPageView } from "@/components/cv/PublicCvDocumentPage";
import { formatCvDisplayName } from "@/lib/cv/cvNameHonorific";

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
      title: "السيرة غير متاحة",
      robots: { index: false, follow: false },
    };
  }

  const rawName =
    data.identity.fullNameAr || data.identity.fullNameEn || "باحث";
  const displayName = formatCvDisplayName(
    rawName,
    data.identity.nameHonorific,
    "ar"
  );
  const canonicalProfile = buildPublicCvLocaleAbsoluteUrl(
    origin,
    data.profileSlug,
    "ar"
  );

  return {
    title: `السيرة الذاتية — ${displayName}`,
    description: `سيرة ذاتية عامة للطباعة — ${displayName}`,
    robots: { index: false, follow: true },
    alternates: { canonical: canonicalProfile },
  };
}

export default async function PublicCvDocumentArabicPage({ params }: PageProps) {
  const { slug } = await params;
  const data = await getPublicAcademicProfileBySlug(slug, "ar");
  if (!data?.profileSlug) notFound();

  return (
    <PublicCvDocumentPageView
      data={data}
      locale="ar"
      slug={data.profileSlug}
    />
  );
}
