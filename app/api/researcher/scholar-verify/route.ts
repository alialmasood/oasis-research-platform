import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/middleware";
import {
  clickScholarVerify,
  pressScholarVerifyKey,
  typeScholarVerify,
} from "@/lib/research/sourceProfiles/googleScholarVerify";
import {
  finishResearcherScholarVerify,
  researcherScholarVerifyStatus,
} from "@/lib/research/sourceProfiles/researcherScholarVerify";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function requireResearcher() {
  const user = await getSessionUser();
  if (!user) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  if (!user.roles.includes("RESEARCHER")) {
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { user };
}

export async function GET() {
  const auth = await requireResearcher();
  if ("error" in auth && auth.error) return auth.error;
  return NextResponse.json(await researcherScholarVerifyStatus(auth.user.id));
}

export async function POST(request: Request) {
  const auth = await requireResearcher();
  if ("error" in auth && auth.error) return auth.error;

  let body: {
    action?: string;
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

  const status = await researcherScholarVerifyStatus(auth.user.id);
  if (!status.mine) {
    return NextResponse.json(status, { status: 409 });
  }

  const action = String(body.action || "").trim();
  if (action === "click") {
    const x = Number(body.x);
    const y = Number(body.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      return NextResponse.json({ error: "invalid_click" }, { status: 400 });
    }
    await clickScholarVerify(x, y);
    return NextResponse.json(await researcherScholarVerifyStatus(auth.user.id));
  }
  if (action === "type") {
    await typeScholarVerify(String(body.text || ""));
    return NextResponse.json(await researcherScholarVerifyStatus(auth.user.id));
  }
  if (action === "key") {
    await pressScholarVerifyKey(String(body.key || "Enter"));
    return NextResponse.json(await researcherScholarVerifyStatus(auth.user.id));
  }
  if (action === "complete") {
    const result = await finishResearcherScholarVerify(auth.user.id);
    return NextResponse.json(result, { status: result.ok ? 200 : 409 });
  }
  return NextResponse.json({ error: "unknown_action" }, { status: 400 });
}
