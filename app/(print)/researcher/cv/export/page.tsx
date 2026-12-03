import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getSessionUser } from "@/lib/middleware";
import { getFullCvData } from "@/lib/cv/getFullCvData";
import { buildPublicCvAbsoluteUrl } from "@/lib/cv/slug";
import { CvExportClient } from "@/components/cv/CvExportClient";
import { getExtractedPublicationsForPlatform } from "@/lib/research/intelligence/read/approvedExtracted";
import { formatPublicationSources } from "@/lib/research/extractedPublicationsShared";
import "@/components/cv/cv-print.css";

export const metadata = {
  title: "تصدير السيرة الذاتية",
};

export default async function ResearcherCvExportPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!user.roles?.includes("RESEARCHER")) redirect("/login");

  const [dataAr, dataEn, extractedRaw] = await Promise.all([
    getFullCvData(user.id, "ar"),
    getFullCvData(user.id, "en"),
    getExtractedPublicationsForPlatform(user.id).catch(() => []),
  ]);
  if (!dataAr || !dataEn) redirect("/researcher/cv");

  const extractedAr = extractedRaw.map((item) => ({
    title: item.title,
    year: item.year,
    sources: formatPublicationSources(item.sources, "ar"),
    citedByCount: item.citedByCount,
    url: item.openAlexUrl || item.url || null,
    doi: item.doi,
    venue: item.venue ?? null,
  }));
  const extractedEn = extractedRaw.map((item) => ({
    title: item.title,
    year: item.year,
    sources: formatPublicationSources(item.sources, "en"),
    citedByCount: item.citedByCount,
    url: item.openAlexUrl || item.url || null,
    doi: item.doi,
    venue: item.venue ?? null,
  }));

  dataAr.extractedPublications = extractedAr;
  dataEn.extractedPublications = extractedEn;

  const h = await headers();
  const host = h.get("x-forwarded-host") || h.get("host") || "localhost:3000";
  const proto =
    h.get("x-forwarded-proto") ||
    (host.includes("localhost") ? "http" : "https");
  const origin = `${proto}://${host}`;

  const publicUrl =
    dataAr.cvPublicEnabled && dataAr.profileSlug
      ? buildPublicCvAbsoluteUrl(origin, dataAr.profileSlug)
      : null;

  return (
    <CvExportClient dataAr={dataAr} dataEn={dataEn} publicUrl={publicUrl} />
  );
}
