import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/middleware";
import { getEntityUnitOverview } from "@/lib/admin/facultyRepo";

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!user.roles.includes("ADMIN")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const url = new URL(request.url);
  const entity = url.searchParams.get("entity")?.trim() ?? "";
  const unitName = url.searchParams.get("unit")?.trim() ?? "";
  const kindRaw = url.searchParams.get("kind")?.trim() ?? "department";
  const unitKind = kindRaw === "branch" ? "branch" : "department";

  if (!entity || !unitName) {
    return NextResponse.json(
      { error: "entity and unit are required" },
      { status: 400 }
    );
  }

  const overview = await getEntityUnitOverview({
    entity,
    unitName,
    unitKind,
  });

  return NextResponse.json(
    { overview },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
