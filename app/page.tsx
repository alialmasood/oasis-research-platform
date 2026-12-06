import { redirect } from "next/navigation";
import { OasisLoginExperience } from "@/components/auth/OasisLoginExperience";
import { AppleEntryHandoff } from "@/components/push/AppleEntryHandoff";
import { resolvePostLoginPath } from "@/lib/auth/postLoginRedirect";
import { getSessionUser } from "@/lib/middleware";

/**
 * الجذر هو بوابة الدخول للـ PWA (start_url=/).
 * إن وُجدت جلسة صالحة نعيد التوجيه للوحة المناسبة — إغلاق المنصة ≠ تسجيل خروج.
 */
export default async function HomePage() {
  const user = await getSessionUser();
  if (user) {
    redirect(resolvePostLoginPath(user.roles));
  }

  return (
    <AppleEntryHandoff>
      <OasisLoginExperience />
    </AppleEntryHandoff>
  );
}
