import { NextResponse } from "next/server";
import { assertInternalMetricsSyncAuth } from "@/lib/research/intelligence/sync/internalAuth";
import { runMetricsSyncWorkerTick } from "@/lib/research/intelligence/sync/engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Internal worker tick — protected by INTERNAL_METRICS_SYNC_SECRET.
 * Not for public use. Future: systemd timer / cron after deploy approval.
 */
export async function POST(req: Request) {
  const auth = assertInternalMetricsSyncAuth(req.headers.get("authorization"));
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const result = await runMetricsSyncWorkerTick();
  return NextResponse.json({
    ok: true,
    ...result,
    at: new Date().toISOString(),
  });
}
