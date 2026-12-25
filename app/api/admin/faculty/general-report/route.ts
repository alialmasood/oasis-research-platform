import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/middleware";
import { listFacultyRegistrationCounts } from "@/lib/admin/facultyRepo";
import { buildFacultyGeneralReport } from "@/lib/admin/facultyGeneralReport";
import { loadFacultyGeneralPerformance } from "@/lib/admin/facultyGeneralReportData";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!user.roles.includes("ADMIN")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const [rows, members] = await Promise.all([
      listFacultyRegistrationCounts(),
      loadFacultyGeneralPerformance(),
    ]);
    const report = buildFacultyGeneralReport(rows, new Date().toISOString(), members);
    return NextResponse.json(report, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "تعذر إعداد التقرير العام" }, { status: 500 });
  }
}
