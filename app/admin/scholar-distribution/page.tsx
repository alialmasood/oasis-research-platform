import { requireAdminPage } from "@/lib/auth/pageGuards";
import { getScholarScanStatus } from "@/lib/admin/scholarDistribution";
import { AdminPageHeader } from "../_components/AdminPageHeader";
import { ScholarDistributionClient } from "./_components/ScholarDistributionClient";

export default async function AdminScholarDistributionPage() {
  await requireAdminPage();
  const scan = await getScholarScanStatus();
  return (
    <div className="space-y-4 sm:space-y-6">
      <AdminPageHeader
        title="توزيع مؤشرات سكولار"
        description="فحص روابط سكولار في التطوير، ثم توزيع المؤشرات والبحوث على حسابات الباحثين."
      />
      <ScholarDistributionClient initialScan={scan} />
    </div>
  );
}
