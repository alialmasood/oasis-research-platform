"use client";

import { useState } from "react";
import Link from "next/link";
import { Copy, Check, ExternalLink, Printer, Share2 } from "lucide-react";
import type { CvLocale } from "@/lib/cv/cvLocale";

type Props = {
  publicUrl: string;
  documentHref: string;
  locale: CvLocale;
  researcherName: string;
};

export function PublicProfileTools({
  publicUrl,
  documentHref,
  locale,
  researcherName,
}: Props) {
  const isEn = locale === "en";
  const [copied, setCopied] = useState(false);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore */
    }
  };

  const share = async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: researcherName,
          url: publicUrl,
        });
        return;
      }
    } catch {
      /* fall through */
    }
    await copyLink();
  };

  const btn =
    "inline-flex items-center gap-1.5 rounded-md border border-[#1e3a5f]/20 bg-white px-3 py-2 text-xs font-semibold text-[#1e3a5f] hover:bg-slate-50";

  return (
    <div className="flex flex-wrap gap-2">
      <Link href={documentHref} className={btn}>
        <ExternalLink className="h-3.5 w-3.5" />
        {isEn ? "View Academic CV" : "عرض السيرة الذاتية للباحث"}
      </Link>
      <button type="button" className={btn} onClick={() => window.print()}>
        <Printer className="h-3.5 w-3.5" />
        {isEn ? "Print profile" : "طباعة الملف"}
      </button>
      <button type="button" className={btn} onClick={() => void share()}>
        <Share2 className="h-3.5 w-3.5" />
        {isEn ? "Share" : "مشاركة"}
      </button>
      <button type="button" className={btn} onClick={() => void copyLink()}>
        {copied ? (
          <Check className="h-3.5 w-3.5 text-emerald-600" />
        ) : (
          <Copy className="h-3.5 w-3.5" />
        )}
        {copied
          ? isEn
            ? "Copied"
            : "تم النسخ"
          : isEn
            ? "Copy link"
            : "نسخ الرابط"}
      </button>
    </div>
  );
}
