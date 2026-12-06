import { redirect } from "next/navigation";
import { OasisLoginExperience } from "@/components/auth/OasisLoginExperience";
import { AppleEntryHandoff } from "@/components/push/AppleEntryHandoff";
import { resolvePostLoginPath } from "@/lib/auth/postLoginRedirect";
import { getSessionUser } from "@/lib/middleware";

/**
 * صفحة الدخول: إن كانت الجلسة لا تزال صالحة لا نعرض النموذج من جديد.
 */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const user = await getSessionUser();
  if (user) {
    redirect(resolvePostLoginPath(user.roles, params.next));
  }

  return (
    <AppleEntryHandoff>
      <OasisLoginExperience />
    </AppleEntryHandoff>
  );
}
