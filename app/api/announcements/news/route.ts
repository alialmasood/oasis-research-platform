import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/middleware";
import { listNewsTickerItems } from "@/lib/announcements/repo";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const items = await listNewsTickerItems({ activeOnly: true });
  return NextResponse.json({
    items: items.map((i) => ({
      id: i.id,
      title: i.title,
      linkUrl: i.linkUrl,
      priority: i.priority,
    })),
  });
}
