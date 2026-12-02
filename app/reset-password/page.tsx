import type { Metadata } from "next";
import { Suspense } from "react";
import { OasisLoginShell } from "@/components/auth/OasisLoginShell";
import { ResetPasswordClient } from "@/components/auth/ResetPasswordClient";

export const metadata: Metadata = {
  title: "تعيين كلمة مرور جديدة | واحة الباحث",
  robots: {
    index: false,
    follow: false,
  },
  other: {
    referrer: "no-referrer",
  },
};

export default function ResetPasswordPage() {
  return (
    <OasisLoginShell skipIntro>
      <Suspense fallback={<div className="min-h-[240px]" aria-hidden="true" />}>
        <ResetPasswordClient />
      </Suspense>
    </OasisLoginShell>
  );
}
