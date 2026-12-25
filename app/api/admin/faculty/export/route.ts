import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/middleware";
import { listFacultyForExport } from "@/lib/admin/facultyRepo";
import { loadUniversityCatalog } from "@/lib/universityCatalog";
import { parseFacultyListFilters } from "@/lib/admin/facultyListUrl";
import type { FacultyListFilters } from "@/lib/admin/facultyTypes";

const EMPTY_FILTERS: FacultyListFilters = {
  page: 1,
  pageSize: 50,
  search: "",
  entity: "",
  department: "",
  degree: "",
  completion: "all",
};

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!user.roles.includes("ADMIN")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const url = new URL(request.url);
  const scope = url.searchParams.get("scope") === "all" ? "all" : "filtered";
  const filters =
    scope === "all"
      ? EMPTY_FILTERS
      : parseFacultyListFilters({
          q: url.searchParams.get("q") ?? "",
          entity: url.searchParams.get("entity") ?? "",
          department: url.searchParams.get("department") ?? "",
          degree: url.searchParams.get("degree") ?? "",
          completion: url.searchParams.get("completion") ?? "",
        });

  try {
    const [rows, catalog] = await Promise.all([
      listFacultyForExport(filters),
      loadUniversityCatalog(),
    ]);
    return NextResponse.json(
      {
        rows,
        scope,
        filters,
        generatedAt: new Date().toISOString(),
        departmentsByEntity: catalog.departmentsByEntity,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json({ error: "تعذر إعداد التصدير" }, { status: 500 });
  }
}
