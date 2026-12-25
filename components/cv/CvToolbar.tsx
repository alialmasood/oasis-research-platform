"use client";

import { useCallback, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CvLocale } from "@/lib/cv/cvLocale";
import { useInAppBack } from "@/lib/useInAppBack";

type CvToolbarProps = {
  publicUrl: string | null;
  researcherName: string;
  /** default true when publicUrl is present */
  showShare?: boolean;
  locale?: CvLocale;
  onLocaleChange?: (locale: CvLocale) => void;
  showLocaleSwitch?: boolean;
  /** مسار الرجوع عند عدم وجود تاريخ داخلي */
  backHref?: string;
};

export function CvToolbar({
  publicUrl,
  researcherName,
  showShare,
  locale = "ar",
  onLocaleChange,
  showLocaleSwitch = false,
  backHref = "/researcher/dashboard",
}: CvToolbarProps) {
  const [copied, setCopied] = useState(false);
  const canShare = showShare ?? Boolean(publicUrl);
  const isRtl = locale === "ar";
  const goBack = useInAppBack(backHref);

  const shareText =
    locale === "en"
      ? `Curriculum Vitae — ${researcherName}`
      : `السيرة الذاتية — ${researcherName}`;

  const handlePrint = useCallback(() => {
    window.print();
  }, []);

  const handlePdf = useCallback(() => {
    const prev = document.title;
    const suffix = locale === "en" ? "EN" : "AR";
    document.title = `CV-${researcherName || "researcher"}-${suffix}`;
    window.print();
    setTimeout(() => {
      document.title = prev;
    }, 1000);
  }, [researcherName, locale]);

  const handleWhatsApp = useCallback(() => {
    if (!publicUrl) return;
    const text = encodeURIComponent(`${shareText}\n${publicUrl}`);
    window.open(`https://wa.me/?text=${text}`, "_blank", "noopener,noreferrer");
  }, [publicUrl, shareText]);

  const handleTelegram = useCallback(() => {
    if (!publicUrl) return;
    const url = encodeURIComponent(publicUrl);
    const text = encodeURIComponent(shareText);
    window.open(
      `https://t.me/share/url?url=${url}&text=${text}`,
      "_blank",
      "noopener,noreferrer"
    );
  }, [publicUrl, shareText]);

  const handleCopy = useCallback(async () => {
    if (!publicUrl) return;
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = publicUrl;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }, [publicUrl]);

  const localeSwitch =
    showLocaleSwitch && onLocaleChange ? (
      <div className="flex overflow-hidden rounded-lg border border-[#1e3a5f]/20">
        <button
          type="button"
          onClick={() => onLocaleChange("ar")}
          className={`px-3 py-1.5 text-xs font-semibold transition ${
            locale === "ar"
              ? "bg-[#1e3a5f] text-white"
              : "bg-white text-[#1e3a5f] hover:bg-slate-50"
          }`}
        >
          العربية
        </button>
        <button
          type="button"
          onClick={() => onLocaleChange("en")}
          className={`px-3 py-1.5 text-xs font-semibold transition ${
            locale === "en"
              ? "bg-[#1e3a5f] text-white"
              : "bg-white text-[#1e3a5f] hover:bg-slate-50"
          }`}
        >
          English
        </button>
      </div>
    ) : null;

  const mobileBtn =
    "inline-flex h-9 min-w-0 flex-1 items-center justify-center gap-0.5 px-1 text-[11px] font-semibold leading-tight";
  const BackIcon = locale === "en" ? ArrowLeft : ArrowRight;

  return (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      className="cv-no-print sticky top-0 z-40 border-b border-[#1e3a5f]/15 bg-white/95 backdrop-blur-sm print:hidden"
    >
      {/* هاتف فقط */}
      <div className="mx-auto flex max-w-[210mm] flex-col gap-2 px-3 py-2 sm:hidden">
        <div className="flex items-center gap-2">
          {localeSwitch}
          <div className="min-w-0 flex-1">
            {publicUrl ? (
              <a
                href={publicUrl}
                className="block truncate text-xs font-medium text-[#2563EB] underline"
                title={publicUrl}
              >
                <span className="text-slate-500 no-underline">
                  {locale === "en" ? "Public CV:" : "رابط السيرة:"}{" "}
                </span>
                {publicUrl.replace(/^https?:\/\//, "")}
              </a>
            ) : (
              <p className="truncate text-[11px] text-slate-500">
                {locale === "en"
                  ? "Public sharing is disabled."
                  : "المشاركة العامة غير مفعّلة."}
              </p>
            )}
          </div>
        </div>

        <div className="flex w-full items-stretch gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className={mobileBtn}
            onClick={goBack}
          >
            <BackIcon className="h-3 w-3 shrink-0" aria-hidden />
            {locale === "en" ? "Back" : "رجوع"}
          </Button>
          <Button
            type="button"
            size="sm"
            className={mobileBtn}
            onClick={handlePrint}
          >
            {locale === "en" ? "Print" : "طباعة"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className={mobileBtn}
            onClick={handlePdf}
          >
            {locale === "en" ? "PDF" : "حفظ PDF"}
          </Button>
          {canShare && publicUrl ? (
            <>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className={mobileBtn}
                onClick={handleWhatsApp}
              >
                {locale === "en" ? "WhatsApp" : "واتساب"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className={mobileBtn}
                onClick={handleTelegram}
              >
                {locale === "en" ? "Telegram" : "تيليجرام"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className={mobileBtn}
                onClick={handleCopy}
              >
                {copied
                  ? locale === "en"
                    ? "OK"
                    : "تم"
                  : locale === "en"
                    ? "Copy"
                    : "نسخ"}
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {/* حاسوب — كما كان */}
      <div className="mx-auto hidden max-w-[210mm] flex-wrap items-center gap-2 px-4 py-2 sm:flex">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={goBack}
          className="h-8 gap-1 px-3 text-xs font-semibold"
        >
          <BackIcon className="h-3.5 w-3.5 shrink-0" aria-hidden />
          {locale === "en" ? "Back" : "رجوع"}
        </Button>
        {localeSwitch ? <div className="me-1">{localeSwitch}</div> : null}

        <Button type="button" size="sm" className="h-8 px-3 text-xs font-semibold" onClick={handlePrint}>
          {locale === "en" ? "Print" : "طباعة"}
        </Button>
        <Button type="button" size="sm" variant="outline" className="h-8 px-3 text-xs font-semibold" onClick={handlePdf}>
          {locale === "en" ? "Save PDF" : "حفظ PDF"}
        </Button>

        {canShare && publicUrl ? (
          <>
            <span
              className="mx-1 h-5 w-px bg-[#1e3a5f]/20"
              aria-hidden
            />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="h-8 px-3 text-xs font-semibold"
              onClick={handleWhatsApp}
            >
              {locale === "en" ? "WhatsApp" : "واتساب"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="h-8 px-3 text-xs font-semibold"
              onClick={handleTelegram}
            >
              {locale === "en" ? "Telegram" : "تيليجرام"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 px-3 text-xs font-semibold"
              onClick={handleCopy}
            >
              {copied
                ? locale === "en"
                  ? "Copied"
                  : "تم النسخ"
                : locale === "en"
                  ? "Copy link"
                  : "نسخ الرابط"}
            </Button>
          </>
        ) : null}
      </div>
    </div>
  );
}
