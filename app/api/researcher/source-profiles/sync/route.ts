import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/middleware";
import {
  isResearchGateSourceEnabled,
  isSourceProfilesEnabled,
  startManualScholarRefresh,
  syncIndependentSource,
  type IndependentSource,
} from "@/lib/research/sourceProfiles";

export const maxDuration = 300;

const SOURCES = new Set<IndependentSource>([
  "ORCID",
  "SCOPUS",
  "RESEARCHGATE",
  "GOOGLE_SCHOLAR",
  "OPENALEX",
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
      { error: "source must be ORCID | SCOPUS | RESEARCHGATE | GOOGLE_SCHOLAR | OPENALEX" },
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

  const result =
    source === "GOOGLE_SCHOLAR"
      ? await startManualScholarRefresh(user.id)
      : await syncIndependentSource({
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
  if (result.reason === "live_fetch_paused") {
    return NextResponse.json(
      {
        error:
          result.view.errorMessage ||
          "تحديث Google Scholar من صفحة الباحث متوقف حالياً. تظهر البيانات بعد توزيعها من الإدارة.",
        code: "live_fetch_paused",
        source: result.view,
      },
      { status: 409 }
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
