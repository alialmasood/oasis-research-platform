"use client";

import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import type { CvLocale } from "@/lib/cv/cvLocale";

type CvToolbarProps = {
  publicUrl: string | null;
  researcherName: string;
  /** default true when publicUrl is present */
  showShare?: boolean;
  locale?: CvLocale;
  onLocaleChange?: (locale: CvLocale) => void;
  showLocaleSwitch?: boolean;
};

export function CvToolbar({
  publicUrl,
  researcherName,
  showShare,
  locale = "ar",
  onLocaleChange,
  showLocaleSwitch = false,
}: CvToolbarProps) {
  const [copied, setCopied] = useState(false);
  const canShare = showShare ?? Boolean(publicUrl);
  const isRtl = locale === "ar";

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

  return (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      className="cv-no-print sticky top-0 z-40 border-b border-[#1e3a5f]/15 bg-white/95 backdrop-blur-sm print:hidden"
    >
      <div className="mx-auto flex max-w-[210mm] flex-wrap items-center gap-2 px-3 py-2 sm:px-4">
        {showLocaleSwitch && onLocaleChange ? (
          <div className="ml-auto flex overflow-hidden rounded-lg border border-[#1e3a5f]/20 sm:ml-0 sm:mr-1">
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
        ) : null}

        <Button type="button" size="sm" onClick={handlePrint}>
          {locale === "en" ? "Print" : "طباعة"}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={handlePdf}>
          {locale === "en" ? "Save PDF" : "حفظ PDF"}
        </Button>

        {canShare && publicUrl ? (
          <>
            <span
              className="mx-1 hidden h-5 w-px bg-[#1e3a5f]/20 sm:inline-block"
              aria-hidden
            />
            <Button type="button" size="sm" variant="secondary" onClick={handleWhatsApp}>
              {locale === "en" ? "WhatsApp" : "واتساب"}
            </Button>
            <Button type="button" size="sm" variant="secondary" onClick={handleTelegram}>
              {locale === "en" ? "Telegram" : "تيليجرام"}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={handleCopy}>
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
