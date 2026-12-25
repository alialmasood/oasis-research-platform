import { requireAdminPage } from "@/lib/auth/pageGuards";
import { AdminPageHeader } from "../_components/AdminPageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Presentation } from "lucide-react";

export default async function AdminConferencesPage() {
  await requireAdminPage();
  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="المؤتمرات"
        description="إدارة المؤتمرات والفعاليات العلمية"
      />

      <Card className="border-slate-100 bg-white shadow-sm">
        <CardContent className="flex flex-col items-center justify-center py-16 text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
            <Presentation className="h-7 w-7 text-primary" />
          </div>
          <p className="text-slate-600 text-sm">سيتم بناء محتوى هذه الصفحة قريباً</p>
        </CardContent>
      </Card>
    </div>
  );
}
