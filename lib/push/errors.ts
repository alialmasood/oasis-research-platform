export type PushErrorCode =
  | "VALIDATION"
  | "NOT_FOUND"
  | "FORBIDDEN"
  | "DISABLED"
  | "MISCONFIGURED"
  | "INTERNAL";

export class PushError extends Error {
  readonly code: PushErrorCode;
  readonly status: number;

  constructor(
    code: PushErrorCode,
    message: string,
    options?: { status?: number; cause?: unknown }
  ) {
    super(message, options?.cause ? { cause: options.cause } : undefined);
    this.name = "PushError";
    this.code = code;
    this.status =
      options?.status ??
      (code === "VALIDATION"
        ? 400
        : code === "NOT_FOUND"
          ? 404
          : code === "FORBIDDEN"
            ? 403
            : code === "DISABLED"
              ? 503
              : code === "MISCONFIGURED"
                ? 503
                : 500);
  }
}

export function isPushError(error: unknown): error is PushError {
  if (error instanceof PushError) return true;
  if (!error || typeof error !== "object") return false;
  const candidate = error as {
    name?: unknown;
    code?: unknown;
    status?: unknown;
    message?: unknown;
  };
  return (
    candidate.name === "PushError" &&
    typeof candidate.code === "string" &&
    typeof candidate.status === "number" &&
    typeof candidate.message === "string"
  );
}
