"use client";

import { useMemo, useState } from "react";
import type { FullCvData } from "@/lib/cv/getFullCvData";
import type { CvLocale } from "@/lib/cv/cvLocale";
import { formatCvDisplayName } from "@/lib/cv/cvNameHonorific";
import { CvDocument } from "@/components/cv/CvDocument";
import { HtmlLocale } from "@/components/cv/HtmlLocale";
import { CvToolbar } from "@/components/cv/CvToolbar";

type CvExportClientProps = {
  dataAr: FullCvData;
  dataEn: FullCvData;
  publicUrl: string | null;
};

export function CvExportClient({ dataAr, dataEn, publicUrl }: CvExportClientProps) {
  const [locale, setLocale] = useState<CvLocale>("ar");

  const data = locale === "en" ? dataEn : dataAr;
  const displayName = useMemo(() => {
    const raw =
      locale === "en"
        ? data.identity.fullNameEn || "Researcher"
        : data.identity.fullNameAr || data.identity.fullNameEn || "الباحث";
    return formatCvDisplayName(raw, data.identity.nameHonorific, locale);
  }, [data, locale]);

  return (
    <div className="min-h-screen bg-slate-100 text-start print:bg-white" dir={locale === "ar" ? "rtl" : "ltr"}>
      <HtmlLocale locale={locale} />
      <CvToolbar
        publicUrl={publicUrl}
        researcherName={displayName}
        showShare={Boolean(publicUrl)}
        locale={locale}
        onLocaleChange={setLocale}
        showLocaleSwitch
      />

      {/* الحاسوب فقط — على الهاتف الرابط يظهر مع زر اللغة في الشريط */}
      <div className="cv-no-print mx-auto hidden max-w-[210mm] px-3 py-3 text-[13px] text-slate-600 sm:block">
        {publicUrl ? (
          <p>
            {locale === "en" ? "Public CV link:" : "رابط السيرة العامة:"}{" "}
            <a
              href={publicUrl}
              className="break-all font-medium text-[#2563EB] underline"
              target="_blank"
              rel="noopener noreferrer"
            >
              {publicUrl}
            </a>
          </p>
        ) : (
          <p>
            {locale === "en"
              ? "Public sharing is currently disabled for this CV."
              : "المشاركة العامة غير مفعّلة حالياً لهذه السيرة."}
          </p>
        )}
      </div>

      <div className="px-2 py-4 sm:px-4 print:p-0">
        <CvDocument
          key={locale}
          data={data}
          avatarSrc={data.identity.avatarSrc}
          mode="export"
          locale={locale}
        />
      </div>
    </div>
  );
}
