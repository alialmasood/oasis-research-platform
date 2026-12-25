import { NextResponse } from "next/server";
import { loadUniversityCatalog } from "@/lib/universityCatalog";

export async function GET() {
  try {
    const catalog = await loadUniversityCatalog();
    return NextResponse.json(catalog, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "تعذر تحميل التشكيلات" }, { status: 500 });
  }
}
