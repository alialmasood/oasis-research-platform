import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/middleware";
import { listFacultyRegistrationCounts } from "@/lib/admin/facultyRepo";
import { buildFacultyGeneralReport } from "@/lib/admin/facultyGeneralReport";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!user.roles.includes("ADMIN")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const rows = await listFacultyRegistrationCounts();
    const report = buildFacultyGeneralReport(rows, new Date().toISOString());
    return NextResponse.json(report, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "تعذر إعداد التقرير العام" }, { status: 500 });
  }
}
