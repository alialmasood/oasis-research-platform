import { timingSafeEqual } from "node:crypto";

export function assertInternalMetricsSyncAuth(
  headerValue: string | null
): { ok: true } | { ok: false; status: number; error: string } {
  const expected = process.env.INTERNAL_METRICS_SYNC_SECRET?.trim();
  if (!expected) {
    return {
      ok: false,
      status: 503,
      error: "INTERNAL_METRICS_SYNC_SECRET not configured",
    };
  }
  if (!headerValue?.trim()) {
    return { ok: false, status: 401, error: "Missing authorization" };
  }

  const provided = headerValue.replace(/^Bearer\s+/i, "").trim();
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return { ok: false, status: 401, error: "Invalid authorization" };
  }
  return { ok: true };
}
