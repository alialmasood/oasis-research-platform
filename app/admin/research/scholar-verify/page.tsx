import { requireAdminPage } from "@/lib/auth/pageGuards";
import { getScholarVerifyStatus } from "@/lib/research/sourceProfiles/googleScholarVerify";
import { AdminPageHeader } from "../../_components/AdminPageHeader";
import { ScholarVerifyClient } from "./_components/ScholarVerifyClient";

export default async function AdminScholarVerifyPage() {
  await requireAdminPage();
  const initialStatus = await getScholarVerifyStatus();
  return (
    <div className="space-y-4 sm:space-y-6">
      <AdminPageHeader
        title="تحقق Google Scholar"
        description="أكمل تحقق Google مرة واحدة على متصفح الخادم حتى يعمل جلب سكولار للتدريسيين."
      />
      <ScholarVerifyClient initialStatus={initialStatus} />
    </div>
  );
}
