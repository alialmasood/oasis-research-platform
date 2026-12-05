import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/middleware";
import { listOnlineResearchers } from "@/lib/presence/online";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!user.roles.includes("RESEARCHER")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const users = await listOnlineResearchers({ excludeUserId: user.id });
    return NextResponse.json({
      count: users.length,
      users,
    });
  } catch (error) {
    console.error("[presence/online]", error);
    return NextResponse.json(
      { error: "Failed to load online researchers" },
      { status: 500 }
    );
  }
}
