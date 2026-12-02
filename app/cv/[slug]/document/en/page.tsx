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
  const data = await getPublicAcademicProfileBySlug(slug, "en");
  const origin = getSiteOrigin();

  if (!data?.profileSlug) {
    return {
      title: "CV unavailable",
      robots: { index: false, follow: false },
    };
  }

  const rawName =
    data.identity.fullNameEn || data.identity.fullNameAr || "Researcher";
  const displayName = formatCvDisplayName(
    rawName,
    data.identity.nameHonorific,
    "en"
  );
  const canonicalProfile = buildPublicCvLocaleAbsoluteUrl(
    origin,
    data.profileSlug,
    "en"
  );

  return {
    title: `Academic CV — ${displayName}`,
    description: `Printable public academic CV — ${displayName}`,
    robots: { index: false, follow: true },
    alternates: { canonical: canonicalProfile },
  };
}

export default async function PublicCvDocumentEnglishPage({
  params,
}: PageProps) {
  const { slug } = await params;
  const data = await getPublicAcademicProfileBySlug(slug, "en");
  if (!data?.profileSlug) notFound();

  return (
    <PublicCvDocumentPageView
      data={data}
      locale="en"
      slug={data.profileSlug}
    />
  );
}