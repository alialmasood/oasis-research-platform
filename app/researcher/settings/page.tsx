import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/middleware";
import { getVisibilitySettingsForCurrentUser } from "./actions";
import { SettingsClient } from "./SettingsClient";

export const dynamic = "force-dynamic";

export default async function ResearcherSettingsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const data = await getVisibilitySettingsForCurrentUser();
  if (!data) redirect("/login");

  return <SettingsClient initialData={data} />;
}
