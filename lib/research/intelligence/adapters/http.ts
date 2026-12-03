export type HttpErrorCode =
  | "TIMEOUT"
  | "RATE_LIMITED"
  | "HTTP_ERROR"
  | "NETWORK"
  | "PARSE"
  | "UNAUTHORIZED"
  | "NOT_FOUND";

export class AdapterHttpError extends Error {
  readonly code: HttpErrorCode;
  readonly status: number | null;
  readonly retryAfterMs: number | null;

  constructor(
    code: HttpErrorCode,
    message: string,
    opts?: { status?: number | null; retryAfterMs?: number | null }
  ) {
    super(message);
    this.code = code;
    this.status = opts?.status ?? null;
    this.retryAfterMs = opts?.retryAfterMs ?? null;
  }
}

function parseRetryAfter(header: string | null): number | null {
  if (!header?.trim()) return null;
  const asInt = Number.parseInt(header, 10);
  if (Number.isFinite(asInt)) return asInt * 1000;
  const date = Date.parse(header);
  if (Number.isFinite(date)) return Math.max(0, date - Date.now());
  return null;
}

export async function adapterFetchJson<T>(
  url: string,
  opts?: {
    headers?: Record<string, string>;
    timeoutMs?: number;
    method?: string;
  }
): Promise<T> {
  const timeoutMs = opts?.timeoutMs ?? 20_000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method: opts?.method ?? "GET",
      headers: {
        Accept: "application/json",
        ...(opts?.headers ?? {}),
      },
      cache: "no-store",
      signal: controller.signal,
    });

    const retryAfterMs = parseRetryAfter(res.headers.get("retry-after"));

    if (res.status === 429) {
      throw new AdapterHttpError("RATE_LIMITED", `rate limited: ${url}`, {
        status: 429,
        retryAfterMs: retryAfterMs ?? 60_000,
      });
    }
    if (res.status === 401 || res.status === 403) {
      throw new AdapterHttpError("UNAUTHORIZED", `unauthorized: ${url}`, {
        status: res.status,
        retryAfterMs,
      });
    }
    if (res.status === 404) {
      throw new AdapterHttpError("NOT_FOUND", `not found: ${url}`, {
        status: 404,
      });
    }
    if (!res.ok) {
      throw new AdapterHttpError("HTTP_ERROR", `http ${res.status}: ${url}`, {
        status: res.status,
        retryAfterMs,
      });
    }

    try {
      return (await res.json()) as T;
    } catch {
      throw new AdapterHttpError("PARSE", `invalid json: ${url}`, {
        status: res.status,
      });
    }
  } catch (err) {
    if (err instanceof AdapterHttpError) throw err;
    if ((err as Error)?.name === "AbortError") {
      throw new AdapterHttpError("TIMEOUT", `timeout: ${url}`);
    }
    throw new AdapterHttpError(
      "NETWORK",
      err instanceof Error ? err.message : "network error"
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function withRetries<T>(
  fn: () => Promise<T>,
  opts?: {
    maxAttempts?: number;
    baseDelayMs?: number;
    /**
     * Max inline sleep inside the worker tick. Longer Retry-After must be
     * handled by durable park/reschedule, not blocking the worker budget.
     */
    maxInlineDelayMs?: number;
    onRetry?: (err: AdapterHttpError, attempt: number, delayMs: number) => void;
  }
): Promise<T> {
  const maxAttempts = opts?.maxAttempts ?? 3;
  const baseDelayMs = opts?.baseDelayMs ?? 500;
  const maxInlineDelayMs = opts?.maxInlineDelayMs ?? 2_000;
  let lastErr: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const httpErr =
        err instanceof AdapterHttpError
          ? err
          : new AdapterHttpError("NETWORK", String(err));
      const retryable =
        httpErr.code === "TIMEOUT" ||
        httpErr.code === "RATE_LIMITED" ||
        httpErr.code === "NETWORK" ||
        (httpErr.status != null && httpErr.status >= 500);

      if (!retryable || attempt >= maxAttempts) throw httpErr;

      const jitter = Math.floor(Math.random() * 200);
      const delay =
        httpErr.retryAfterMs ??
        Math.min(30_000, baseDelayMs * 2 ** (attempt - 1) + jitter);

      // Do not burn the worker 50s budget waiting on long Retry-After
      if (delay > maxInlineDelayMs) {
        throw new AdapterHttpError(
          httpErr.code === "RATE_LIMITED" ? "RATE_LIMITED" : httpErr.code,
          `defer_retry_after_${delay}ms`,
          {
            status: httpErr.status,
            retryAfterMs: delay,
          }
        );
      }

      opts?.onRetry?.(httpErr, attempt, delay);
      await new Promise((r) => setTimeout(r, delay));
    }
  }

  throw lastErr;
}
