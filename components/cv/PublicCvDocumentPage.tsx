import Link from "next/link";
import type { FullCvData } from "@/lib/cv/getFullCvData";
import type { CvLocale } from "@/lib/cv/cvLocale";
import { formatCvDisplayName } from "@/lib/cv/cvNameHonorific";
import {
  buildPublicCvDocumentPath,
  buildPublicCvLocaleAbsoluteUrl,
  buildPublicCvLocalePath,
} from "@/lib/cv/publicAcademicProfile";
import { getSiteOrigin } from "@/lib/cv/siteUrl";
import { CvDocument } from "@/components/cv/CvDocument";
import { HtmlLocale } from "@/components/cv/HtmlLocale";
import { CvToolbar } from "@/components/cv/CvToolbar";
import "@/components/cv/cv-print.css";

type Props = {
  data: FullCvData;
  locale: CvLocale;
  slug: string;
};

/** السيرة العامة للطباعة — noindex عبر metadata في الصفحة */
export function PublicCvDocumentPageView({ data, locale, slug }: Props) {
  const origin = getSiteOrigin();
  const isRtl = locale === "ar";
  const publicUrl = buildPublicCvLocaleAbsoluteUrl(origin, slug, locale);
  const profileHref = buildPublicCvLocalePath(slug, locale);
  const otherLocale: CvLocale = locale === "ar" ? "en" : "ar";
  const otherDocHref = buildPublicCvDocumentPath(slug, otherLocale);

  const rawName =
    locale === "en"
      ? data.identity.fullNameEn || data.identity.fullNameAr || "Researcher"
      : data.identity.fullNameAr || data.identity.fullNameEn || "الباحث";
  const displayName = formatCvDisplayName(
    rawName,
    data.identity.nameHonorific,
    locale
  );

  return (
    <div
      className="min-h-screen bg-slate-100 text-start print:bg-white"
      dir={isRtl ? "rtl" : "ltr"}
      lang={locale}
    >
      <HtmlLocale locale={locale} />
      <CvToolbar
        publicUrl={publicUrl}
        researcherName={displayName}
        showShare
        locale={locale}
        backHref={profileHref}
      />

      <div className="cv-no-print mx-auto flex max-w-[210mm] flex-wrap items-center justify-between gap-2 px-3 pt-3 text-[13px] text-slate-600">
        <p>
          {locale === "en"
            ? "Printable version of the"
            : "نسخة للطباعة من"}{" "}
          <Link
            href={profileHref}
            className="font-semibold text-[#1e3a5f] underline"
          >
            {locale === "en" ? "official academic profile" : "الملف الأكاديمي الرسمي"}
          </Link>
        </p>
        <Link
          href={otherDocHref}
          className="rounded-md border border-[#1e3a5f]/20 bg-white px-2.5 py-1 text-[13px] font-semibold text-[#1e3a5f] hover:bg-slate-50"
          hrefLang={otherLocale}
        >
          {otherLocale === "en" ? "English CV" : "السيرة بالعربية"}
        </Link>
      </div>

      <div className="px-2 py-4 sm:px-4 print:p-0">
        <CvDocument
          data={data}
          avatarSrc={data.identity.avatarSrc}
          mode="public"
          locale={locale}
        />
      </div>
    </div>
  );
}
