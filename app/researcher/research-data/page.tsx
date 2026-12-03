import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/middleware";
import { canUseIntelligenceDashboard } from "@/lib/research/intelligence/flags";
import { isSourceProfilesEnabled } from "@/lib/research/sourceProfiles";
import { ResearchDataClient } from "./ResearchDataClient";
import { AnalyticsDashboardClient } from "./AnalyticsDashboardClient";
import { SourceProfilesClient } from "./SourceProfilesClient";

export default async function ResearcherResearchDataPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!user.roles.includes("RESEARCHER")) redirect("/login");

  // Simplified independent sources path (global flag; no per-user allowlist).
  if (isSourceProfilesEnabled()) {
    return <SourceProfilesClient />;
  }

  if (canUseIntelligenceDashboard(user.id)) {
    return <AnalyticsDashboardClient />;
  }

  return <ResearchDataClient />;
}
