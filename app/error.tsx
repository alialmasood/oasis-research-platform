"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-[70dvh] flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-2xl font-bold text-navy">تعذر عرض الصفحة</h1>
      <p className="max-w-md text-sm leading-relaxed text-slate-600">
        حدث خطأ غير متوقع. حاول مرة أخرى، وإن تكرر الخطأ فأبلغ إدارة المنصة.
        {error.digest ? ` رمز الخطأ: ${error.digest}` : ""}
      </p>
      <div className="flex gap-2">
        <Button onClick={reset}>إعادة المحاولة</Button>
        <Button asChild variant="outline">
          <a href="/">الرئيسية</a>
        </Button>
      </div>
    </main>
  );
}
