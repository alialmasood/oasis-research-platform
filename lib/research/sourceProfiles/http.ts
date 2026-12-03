export class SourceHttpError extends Error {
  status: number;
  code: string;
  retryAfterMs: number | null;

  constructor(args: {
    status: number;
    code: string;
    message: string;
    retryAfterMs?: number | null;
  }) {
    super(args.message);
    this.name = "SourceHttpError";
    this.status = args.status;
    this.code = args.code;
    this.retryAfterMs = args.retryAfterMs ?? null;
  }
}

export async function fetchJson<T>(
  url: string,
  init?: RequestInit & { timeoutMs?: number }
): Promise<T> {
  const timeoutMs = init?.timeoutMs ?? 25_000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        ...(init?.headers ?? {}),
      },
    });
    if (!res.ok) {
      const retryAfter = res.headers.get("retry-after");
      const retryAfterMs = retryAfter
        ? Number(retryAfter) * 1000 || 60_000
        : res.status === 429
          ? 60_000
          : null;
      throw new SourceHttpError({
        status: res.status,
        code:
          res.status === 401 || res.status === 403
            ? "UNAUTHORIZED"
            : res.status === 404
              ? "NOT_FOUND"
              : res.status === 429
                ? "RATE_LIMITED"
                : "HTTP_ERROR",
        message: `HTTP ${res.status}`,
        retryAfterMs,
      });
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export function metric(
  value: number | null | undefined,
  reasonIfMissing: string
): { value: number | null; available: boolean; reason: string | null } {
  if (typeof value === "number" && Number.isFinite(value)) {
    return { value, available: true, reason: null };
  }
  return { value: null, available: false, reason: reasonIfMissing };
}

export function toFiniteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}
