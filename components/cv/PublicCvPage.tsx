import type { FullCvData } from "@/lib/cv/getFullCvData";
import type { CvLocale } from "@/lib/cv/cvLocale";
import { OfficialAcademicProfile } from "@/components/cv/OfficialAcademicProfile";

type PublicCvPageProps = {
  data: FullCvData;
  locale: CvLocale;
  slug: string;
};

/** الملف الأكاديمي الرسمي العام (مفهرس) */
export function PublicCvPageView({ data, locale, slug }: PublicCvPageProps) {
  return <OfficialAcademicProfile data={data} locale={locale} slug={slug} />;
}
