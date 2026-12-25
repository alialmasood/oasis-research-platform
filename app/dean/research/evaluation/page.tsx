import { requireDeanPage } from "@/lib/auth/pageGuards";
import { getAdminResearchEvaluationPageData } from "@/lib/admin/researchEvaluation";
import { ResearchEvaluationPageClient } from "@/app/admin/research/_components/ResearchEvaluationPageClient";

export default async function DeanResearchEvaluationPage() {
  const manager = await requireDeanPage();
  const data = await getAdminResearchEvaluationPageData(manager.entity);

  return (
    <ResearchEvaluationPageClient
      data={data}
      portalBase="/dean"
      lockEntity
    />
  );
}
