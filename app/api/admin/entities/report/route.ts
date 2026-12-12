import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/middleware";
import { buildEntitiesReport } from "@/lib/admin/entitiesReport";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!user.roles.includes("ADMIN")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const report = await buildEntitiesReport();
    return NextResponse.json(
      { report },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json({ error: "تعذر إعداد التقرير" }, { status: 500 });
  }
}
