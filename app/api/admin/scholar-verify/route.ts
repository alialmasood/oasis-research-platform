import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/middleware";
import {
  clickScholarVerify,
  getScholarVerifyStatus,
  pressScholarVerifyKey,
  startScholarVerifySession,
  stopScholarVerifySession,
  typeScholarVerify,
} from "@/lib/research/sourceProfiles/googleScholarVerify";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function requireAdmin() {
  const user = await getSessionUser();
  if (!user) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  if (!user.roles.includes("ADMIN")) {
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { user };
}

export async function GET() {
  const auth = await requireAdmin();
  if ("error" in auth && auth.error) return auth.error;
  const status = await getScholarVerifyStatus();
  return NextResponse.json(status);
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if ("error" in auth && auth.error) return auth.error;

  let body: {
    action?: string;
    userId?: string;
    x?: number;
    y?: number;
    text?: string;
    key?: string;
  } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    body = {};
  }

  const action = String(body.action || "").trim();
  if (action === "start") {
    return NextResponse.json(await startScholarVerifySession(body.userId));
  }
  if (action === "stop") {
    return NextResponse.json(await stopScholarVerifySession());
  }
  if (action === "click") {
    const x = Number(body.x);
    const y = Number(body.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      return NextResponse.json({ error: "invalid_click" }, { status: 400 });
    }
    return NextResponse.json(await clickScholarVerify(x, y));
  }
  if (action === "type") {
    return NextResponse.json(await typeScholarVerify(String(body.text || "")));
  }
  if (action === "key") {
    return NextResponse.json(await pressScholarVerifyKey(String(body.key || "Enter")));
  }
  return NextResponse.json({ error: "unknown_action" }, { status: 400 });
}
