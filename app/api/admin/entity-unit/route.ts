import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/middleware";
import { getEntityUnitOverview } from "@/lib/admin/facultyRepo";
import { loadEntityManagerSession } from "@/lib/auth/entityManager";

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  let entity = url.searchParams.get("entity")?.trim() ?? "";
  const unitName = url.searchParams.get("unit")?.trim() ?? "";
  const kindRaw = url.searchParams.get("kind")?.trim() ?? "department";
  const unitKind = kindRaw === "branch" ? "branch" : "department";

  if (user.roles.includes("ADMIN")) {
    // الإدارة ترى أي تشكيل
  } else if (user.roles.includes("ENTITY_MANAGER")) {
    const manager = await loadEntityManagerSession(user.id);
    if (!manager) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    entity = manager.entity;
  } else {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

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
