import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/middleware";
import {
  deleteUniversityUnit,
  loadUniversityCatalog,
  updateUniversityUnit,
  type UniversityCatalogUnitKind,
} from "@/lib/universityCatalog";

function isUnitKind(value: unknown): value is UniversityCatalogUnitKind {
  return value === "department" || value === "branch";
}

async function requireAdmin() {
  const user = await getSessionUser();
  if (!user) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  if (!user.roles.includes("ADMIN")) {
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { user };
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;
  try {
    const { id } = await context.params;
    const body = (await request.json()) as { name?: string; kind?: string };
    if (!isUnitKind(body.kind)) {
      return NextResponse.json({ error: "نوع الوحدة غير صالح" }, { status: 400 });
    }
    await updateUniversityUnit(id, {
      name: String(body.name ?? ""),
      kind: body.kind,
    });
    const catalog = await loadUniversityCatalog();
    return NextResponse.json(catalog, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "تعذر تعديل القسم أو الفرع";
    const duplicate = message.includes("Unique constraint");
    return NextResponse.json(
      { error: duplicate ? "اسم القسم أو الفرع مستخدم مسبقاً في هذا التشكيل" : message },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;
  try {
    const { id } = await context.params;
    await deleteUniversityUnit(id);
    const catalog = await loadUniversityCatalog();
    return NextResponse.json(catalog, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "تعذر حذف القسم أو الفرع";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
