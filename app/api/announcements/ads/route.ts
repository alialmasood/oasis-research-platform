import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/middleware";
import { listDashboardAds } from "@/lib/announcements/repo";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const items = await listDashboardAds({ activeOnly: true });
  return NextResponse.json({ items });
}
