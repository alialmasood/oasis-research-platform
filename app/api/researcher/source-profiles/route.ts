import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/middleware";
import {
  isGoogleScholarSourceEnabled,
  isSourceProfilesEnabled,
  readIndependentSourceProfiles,
  refreshExpiredSources,
} from "@/lib/research/sourceProfiles";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!user.roles.includes("RESEARCHER")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!isSourceProfilesEnabled()) {
    return NextResponse.json(
      { error: "Source profiles are disabled", code: "FEATURE_DISABLED" },
      { status: 404 }
    );
  }

  const data = await readIndependentSourceProfiles(user.id);
  // Expired sources refresh in the background; last good values keep being served.
  const refreshing = await refreshExpiredSources(user.id);

  return NextResponse.json({
    researcherId: user.id,
    ...data,
    scholarEnabled: isGoogleScholarSourceEnabled(),
    sources: data.sources.map((s) =>
      refreshing.includes(s.source)
        ? { ...s, syncing: true, status: "SYNCING" as const }
        : s
    ),
  });
}
