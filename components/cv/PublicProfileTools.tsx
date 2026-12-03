"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Copy,
  Check,
  ExternalLink,
  Printer,
  Share2,
  Sparkles,
  ChevronDown,
} from "lucide-react";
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
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent | TouchEvent) => {
      const node = e.target as Node | null;
      if (node && !panelRef.current?.contains(node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("touchstart", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("touchstart", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const markCopied = () => {
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const copyLink = async () => {
    const text = publicUrl?.trim();
    if (!text) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        markCopied();
        return;
      }
    } catch {
      /* fall through */
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      markCopied();
    } catch {
      /* ignore */
    }
  };

  const share = async () => {
    const url = publicUrl?.trim();
    if (!url) return;
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({
          title: researcherName,
          text: researcherName,
          url,
        });
        return;
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
    }
    await copyLink();
  };

  const printProfile = () => {
    window.print();
  };

  const desktopBtn =
    "inline-flex items-center justify-center gap-1.5 rounded-md border border-[#1e3a5f]/20 bg-white px-3 py-2 text-xs font-semibold text-[#1e3a5f] hover:bg-slate-50";

  const mobileItem =
    "flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-semibold text-[#1e3a5f] transition hover:bg-slate-50 active:bg-slate-100";

  return (
    <>
      {/* هاتف: زر خدمات يفتح القائمة */}
      <div className="relative sm:hidden" ref={panelRef}>
        <button
          type="button"
          aria-expanded={open}
          aria-haspopup="menu"
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#1e3a5f]/20 bg-[#0f2744] px-4 py-3 text-sm font-bold text-white shadow-sm"
        >
          <Sparkles className="h-4 w-4 shrink-0 text-teal-300" aria-hidden />
          <span>{isEn ? "Profile tools" : "خدمات الملف"}</span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 transition ${open ? "rotate-180" : ""}`}
            aria-hidden
          />
        </button>

        {open ? (
          <div
            role="menu"
            className="mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg"
          >
            <Link
              href={documentHref}
              role="menuitem"
              className={mobileItem}
              onClick={() => setOpen(false)}
            >
              <ExternalLink className="h-4 w-4 shrink-0 text-[#2563EB]" />
              {isEn ? "View Academic CV" : "عرض السيرة الذاتية للباحث"}
            </Link>
            <button
              type="button"
              role="menuitem"
              className={`${mobileItem} w-full border-t border-slate-100 text-start`}
              onClick={() => {
                printProfile();
                setOpen(false);
              }}
            >
              <Printer className="h-4 w-4 shrink-0 text-[#0d9488]" />
              {isEn ? "Print profile" : "طباعة الملف"}
            </button>
            <button
              type="button"
              role="menuitem"
              className={`${mobileItem} w-full border-t border-slate-100 text-start`}
              onClick={() => {
                void share().finally(() => setOpen(false));
              }}
            >
              <Share2 className="h-4 w-4 shrink-0 text-[#0284c7]" />
              {isEn ? "Share" : "مشاركة"}
            </button>
            <button
              type="button"
              role="menuitem"
              className={`${mobileItem} w-full border-t border-slate-100 text-start`}
              onClick={() => {
                void copyLink();
              }}
            >
              {copied ? (
                <Check className="h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <Copy className="h-4 w-4 shrink-0 text-[#d97706]" />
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
        ) : null}
      </div>

      {/* حاسوب: الأزرار ظاهرة كما كانت */}
      <div className="hidden sm:flex sm:flex-wrap sm:gap-2">
        <Link href={documentHref} className={desktopBtn}>
          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">
            {isEn ? "View Academic CV" : "عرض السيرة الذاتية للباحث"}
          </span>
        </Link>
        <button type="button" className={desktopBtn} onClick={printProfile}>
          <Printer className="h-3.5 w-3.5 shrink-0" />
          {isEn ? "Print profile" : "طباعة الملف"}
        </button>
        <button
          type="button"
          className={desktopBtn}
          onClick={() => void share()}
        >
          <Share2 className="h-3.5 w-3.5 shrink-0" />
          {isEn ? "Share" : "مشاركة"}
        </button>
        <button
          type="button"
          className={desktopBtn}
          onClick={() => void copyLink()}
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
          ) : (
            <Copy className="h-3.5 w-3.5 shrink-0" />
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
    </>
  );
}
