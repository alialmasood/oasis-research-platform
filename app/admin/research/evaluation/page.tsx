import { requireAdminPage } from "@/lib/auth/pageGuards";
import { getAdminResearchEvaluationPageData } from "@/lib/admin/researchEvaluation";
import { ResearchEvaluationPageClient } from "../_components/ResearchEvaluationPageClient";

export default async function AdminResearchEvaluationPage() {
  await requireAdminPage();
  const data = await getAdminResearchEvaluationPageData();

  return <ResearchEvaluationPageClient data={data} />;
}
