import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/middleware";
import {
  createEntityAccount,
  createEntityAccountsBatch,
  listEntityAccounts,
} from "@/lib/admin/entityAccounts";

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
  if ("error" in auth && auth.error) return auth.error;
  const rows = await listEntityAccounts();
  return NextResponse.json({ rows });
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if ("error" in auth && auth.error) return auth.error;

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "بيانات غير صالحة" }, { status: 400 });
  }

  try {
    if ((body as { batch?: boolean }).batch) {
      const created = await createEntityAccountsBatch();
      return NextResponse.json({ created });
    }

    const created = await createEntityAccount({
      entity: String((body as { entity?: string }).entity ?? ""),
      username: String((body as { username?: string }).username ?? ""),
      password: String((body as { password?: string }).password ?? ""),
    });
    return NextResponse.json({ created });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "تعذر إنشاء الحساب" },
      { status: 400 }
    );
  }
}
