import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/middleware";
import {
  createUniversityEntity,
  loadUniversityCatalog,
  type UniversityCatalogKind,
} from "@/lib/universityCatalog";

function isKind(value: unknown): value is UniversityCatalogKind {
  return value === "college" || value === "center" || value === "other";
}

async function requireAdmin() {
  const user = await getSessionUser();
  if (!user) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  if (!user.roles.includes("ADMIN")) {
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { user };
}

export async function GET() {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;
  try {
    const catalog = await loadUniversityCatalog();
    return NextResponse.json(catalog, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "تعذر تحميل التشكيلات" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;
  try {
    const body = (await request.json()) as {
      name?: string;
      kind?: string;
      branchOnly?: boolean;
    };
    if (!isKind(body.kind)) {
      return NextResponse.json({ error: "نوع التشكيل غير صالح" }, { status: 400 });
    }
    await createUniversityEntity({
      name: String(body.name ?? ""),
      kind: body.kind,
      branchOnly: Boolean(body.branchOnly),
    });
    const catalog = await loadUniversityCatalog();
    return NextResponse.json(catalog, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "تعذر إضافة التشكيل";
    const duplicate = message.includes("Unique constraint");
    return NextResponse.json(
      { error: duplicate ? "اسم التشكيل مستخدم مسبقاً" : message },
      { status: 400 }
    );
  }
}
