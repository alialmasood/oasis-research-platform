import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/middleware";
import { canUseIntelligenceDashboard } from "@/lib/research/intelligence/flags";
import { ResearchDataClient } from "./ResearchDataClient";
import { AnalyticsDashboardClient } from "./AnalyticsDashboardClient";

export default async function ResearcherResearchDataPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!user.roles.includes("RESEARCHER")) redirect("/login");

  if (canUseIntelligenceDashboard(user.id)) {
    return <AnalyticsDashboardClient />;
  }

  return <ResearchDataClient />;
}
