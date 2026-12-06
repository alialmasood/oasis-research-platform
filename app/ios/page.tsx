import type { Metadata } from "next";
import { IosEntryClient } from "./IosEntryClient";

export const metadata: Metadata = {
  title: "تثبيت المنصة على iPhone وiPad | واحة الباحث",
  description:
    "إرشادات إضافة منصة واحة الباحث إلى الشاشة الرئيسية على أجهزة Apple لتفعيل الإشعارات الجامعية.",
  robots: { index: true, follow: true },
};

export default function IosGuidePage() {
  return <IosEntryClient />;
}
