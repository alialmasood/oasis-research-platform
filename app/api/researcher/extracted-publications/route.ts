import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/middleware";
import { getExtractedPublicationsForUser } from "@/lib/research/extractedPublications";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!user.roles.includes("RESEARCHER")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const items = await getExtractedPublicationsForUser(user.id);
  return NextResponse.json({ items });
}
