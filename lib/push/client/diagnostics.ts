"use client";

/** Dev-only safe diagnostics — never logs tokens or private keys. */
export function pushDiag(stage: string, detail?: Record<string, unknown>) {
  if (process.env.NODE_ENV === "production") return;
  const safe = detail ? sanitizeDetail(detail) : undefined;
  if (safe) {
    console.info(`[push:diag] ${stage}`, safe);
  } else {
    console.info(`[push:diag] ${stage}`);
  }
}

export function describeUnknownError(error: unknown): {
  name: string;
  code: string | null;
  message: string;
} {
  if (!error || typeof error !== "object") {
    return {
      name: typeof error,
      code: null,
      message: String(error ?? "unknown"),
    };
  }
  const err = error as {
    name?: unknown;
    code?: unknown;
    message?: unknown;
  };
  return {
    name: typeof err.name === "string" ? err.name : "Error",
    code: typeof err.code === "string" ? err.code : null,
    message: sanitizeMessage(
      typeof err.message === "string" ? err.message : "unknown error"
    ),
  };
}

function sanitizeMessage(message: string): string {
  return message
    .replace(/Bearer\s+[A-Za-z0-9._\-]+/gi, "Bearer [redacted]")
    .replace(/ya29\.[A-Za-z0-9._\-]+/g, "[redacted]")
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, "[apiKey]")
    .replace(/B[A-Za-z0-9_\-]{80,}/g, "[vapidOrToken]")
    .slice(0, 300);
}

function sanitizeDetail(detail: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(detail)) {
    const lower = key.toLowerCase();
    if (
      lower.includes("token") ||
      lower.includes("key") ||
      lower.includes("secret") ||
      lower.includes("credential")
    ) {
      out[key] = "[redacted]";
      continue;
    }
    if (typeof value === "string") {
      out[key] = sanitizeMessage(value);
    } else {
      out[key] = value;
    }
  }
  return out;
}
