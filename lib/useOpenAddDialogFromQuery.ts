"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/**
 * عند فتح صفحة نشاط بـ ?add=1 يُستدعى openAddDialog ثم يُزال المعامل من الرابط.
 * يُستخدم لربط أزرار الحالات الفارغة في لوحة التحكم بنفس فورم الإضافة في صفحات الأنشطة.
 */
export function useOpenAddDialogFromQuery(openAddDialog: () => void) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const openRef = useRef(openAddDialog);
  const handledRef = useRef(false);

  openRef.current = openAddDialog;

  useEffect(() => {
    if (handledRef.current) return;
    if (searchParams.get("add") !== "1") return;

    handledRef.current = true;
    openRef.current();

    const params = new URLSearchParams(searchParams.toString());
    params.delete("add");
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [searchParams, router, pathname]);
}
