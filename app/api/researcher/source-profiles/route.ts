import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/middleware";
import {
  isSourceProfilesEnabled,
  maybeRefreshExpiredScopusScreenshotOcr,
  readIndependentSourceProfiles,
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
  // Expired screenshot_ocr (10–15 days): refresh in background; keep serving last values.
  const ocrRefreshStarted = await maybeRefreshExpiredScopusScreenshotOcr({
    userId: user.id,
    sources: data.sources,
  });

  return NextResponse.json({
    researcherId: user.id,
    ...data,
    scopusOcrRefreshStarted: ocrRefreshStarted || undefined,
  });
}
