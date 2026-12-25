import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export const metadata = { title: "الصفحة غير موجودة | واحة الباحث" };

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-slate-50 px-6 text-center">
      <Image src="/uob-logo.png" alt="شعار جامعة البصرة" width={88} height={88} priority />
      <p className="text-sm font-semibold text-slate-600">خطأ 404</p>
      <h1 className="text-2xl font-bold text-navy">الصفحة غير موجودة</h1>
      <p className="max-w-md text-sm leading-relaxed text-slate-600">
        الرابط غير صحيح أو أن الصفحة نُقلت. تأكد من العنوان أو عد إلى الصفحة الرئيسية.
      </p>
      <Button asChild>
        <Link href="/">العودة إلى الرئيسية</Link>
      </Button>
    </main>
  );
}
