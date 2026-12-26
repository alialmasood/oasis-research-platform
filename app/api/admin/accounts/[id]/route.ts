import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/middleware";
import {
  deleteEntityAccount,
  setEntityAccountActive,
  setEntityAccountPassword,
} from "@/lib/admin/entityAccounts";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!user.roles.includes("ADMIN")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "بيانات غير صالحة" }, { status: 400 });
  }

  try {
    if (typeof (body as { password?: unknown }).password === "string") {
      await setEntityAccountPassword(id, (body as { password: string }).password);
    }
    if (typeof (body as { isActive?: unknown }).isActive === "boolean") {
      await setEntityAccountActive(id, (body as { isActive: boolean }).isActive);
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "تعذر تحديث الحساب" },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!user.roles.includes("ADMIN")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;
  try {
    await deleteEntityAccount(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "تعذر حذف الحساب" },
      { status: 400 }
    );
  }
}
