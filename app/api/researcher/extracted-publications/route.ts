import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/middleware";
import { getExtractedPublicationsForPlatform } from "@/lib/research/intelligence/read/approvedExtracted";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!user.roles.includes("RESEARCHER")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Allowlisted intelligence accounts: stored confirmed works only (no live provider sync).
  // Other accounts keep LEGACY live extractor via getExtractedPublicationsForPlatform.
  const items = await getExtractedPublicationsForPlatform(user.id);
  return NextResponse.json({ items });
}
