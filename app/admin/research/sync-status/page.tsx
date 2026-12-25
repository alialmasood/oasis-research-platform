import { requireAdminPage } from "@/lib/auth/pageGuards";
import { AdminPageHeader } from "../../_components/AdminPageHeader";
import { getAdminResearchSyncStatusPageData } from "@/lib/admin/researchSyncStatus";
import { ResearchSyncStatusClient } from "./_components/ResearchSyncStatusClient";

export default async function AdminResearchSyncStatusPage() {
  await requireAdminPage();
  const data = await getAdminResearchSyncStatusPageData();

  return (
    <div className="space-y-4 sm:space-y-6">
      <AdminPageHeader
        title="حالة مزامنة التحليلات البحثية"
        description="عرض للقراءة فقط من البيانات المخزّنة. لا يستبدل H-Index المؤسسي أو استمارة 21 أو نظام النقاط."
      />
      <ResearchSyncStatusClient rows={data.rows} totals={data.totals} />
    </div>
  );
}
