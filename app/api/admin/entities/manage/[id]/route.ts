import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/middleware";
import {
  createUniversityUnit,
  deleteUniversityEntity,
  loadUniversityCatalog,
  updateUniversityEntity,
  type UniversityCatalogKind,
  type UniversityCatalogUnitKind,
} from "@/lib/universityCatalog";

function isKind(value: unknown): value is UniversityCatalogKind {
  return value === "college" || value === "center" || value === "other";
}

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
    const body = (await request.json()) as {
      name?: string;
      kind?: string;
      branchOnly?: boolean;
    };
    if (!isKind(body.kind)) {
      return NextResponse.json({ error: "نوع التشكيل غير صالح" }, { status: 400 });
    }
    await updateUniversityEntity(id, {
      name: String(body.name ?? ""),
      kind: body.kind,
      branchOnly: Boolean(body.branchOnly),
    });
    const catalog = await loadUniversityCatalog();
    return NextResponse.json(catalog, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "تعذر تعديل التشكيل";
    const duplicate = message.includes("Unique constraint");
    return NextResponse.json(
      { error: duplicate ? "اسم التشكيل مستخدم مسبقاً" : message },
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
    await deleteUniversityEntity(id);
    const catalog = await loadUniversityCatalog();
    return NextResponse.json(catalog, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "تعذر حذف التشكيل";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function POST(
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
    await createUniversityUnit({
      entityId: id,
      name: String(body.name ?? ""),
      kind: body.kind,
    });
    const catalog = await loadUniversityCatalog();
    return NextResponse.json(catalog, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "تعذر إضافة القسم أو الفرع";
    const duplicate = message.includes("Unique constraint");
    return NextResponse.json(
      { error: duplicate ? "اسم القسم أو الفرع مستخدم مسبقاً في هذا التشكيل" : message },
      { status: 400 }
    );
  }
}
