import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/middleware";
import {
  isResearchGateSourceEnabled,
  isSourceProfilesEnabled,
  syncIndependentSource,
  type IndependentSource,
} from "@/lib/research/sourceProfiles";

const SOURCES = new Set<IndependentSource>([
  "ORCID",
  "SCOPUS",
  "RESEARCHGATE",
  "GOOGLE_SCHOLAR",
  "WEB_OF_SCIENCE",
]);

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!user.roles.includes("RESEARCHER")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!isSourceProfilesEnabled()) {
    return NextResponse.json(
      { error: "Source profiles are disabled", code: "FEATURE_DISABLED" },
      { status: 404 }
    );
  }

  let body: { source?: string } = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const source = (body.source || "").toUpperCase() as IndependentSource;
  if (!SOURCES.has(source)) {
    return NextResponse.json(
      {
        error:
          "source must be ORCID | SCOPUS | RESEARCHGATE | GOOGLE_SCHOLAR | WEB_OF_SCIENCE",
      },
      { status: 400 }
    );
  }
  if (source === "RESEARCHGATE" && !isResearchGateSourceEnabled()) {
    return NextResponse.json(
      {
        error: "مصدر ResearchGate معطّل مؤقتاً بسبب حظر التحقق الآلي.",
        code: "RESEARCHGATE_DISABLED",
      },
      { status: 404 }
    );
  }

  const result = await syncIndependentSource({
    userId: user.id,
    source,
    trigger: "MANUAL",
  });

  if (result.reason === "manual_cooldown") {
    return NextResponse.json(
      {
        error: "تم طلب تحديث يدوياً مؤخراً لهذا المصدر. انتظر قليلاً ثم أعد المحاولة.",
        code: "manual_cooldown",
        source: result.view,
      },
      { status: 429 }
    );
  }
  if (result.reason === "sync_in_progress") {
    return NextResponse.json(
      {
        error: "تحديث هذا المصدر جارٍ بالفعل.",
        code: "sync_in_progress",
        source: result.view,
      },
      { status: 409 }
    );
  }

  return NextResponse.json({
    ok: result.ok,
    reason: result.reason ?? null,
    source: result.view,
  });
}
