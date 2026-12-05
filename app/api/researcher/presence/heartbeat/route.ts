import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/middleware";
import { touchPresence } from "@/lib/presence/online";

export async function POST() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!user.roles.includes("RESEARCHER")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    await touchPresence(user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[presence/heartbeat]", error);
    return NextResponse.json(
      { error: "Failed to update presence" },
      { status: 500 }
    );
  }
}
