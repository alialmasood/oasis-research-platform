export type NotificationErrorCode =
  | "VALIDATION"
  | "NOT_FOUND"
  | "FORBIDDEN"
  | "CONFLICT"
  | "INTERNAL";

export class NotificationError extends Error {
  readonly code: NotificationErrorCode;
  readonly status: number;
  readonly details?: unknown;

  constructor(
    code: NotificationErrorCode,
    message: string,
    options?: { status?: number; details?: unknown; cause?: unknown }
  ) {
    super(message, options?.cause ? { cause: options.cause } : undefined);
    this.name = "NotificationError";
    this.code = code;
    this.status =
      options?.status ??
      (code === "VALIDATION"
        ? 400
        : code === "NOT_FOUND"
          ? 404
          : code === "FORBIDDEN"
            ? 403
            : code === "CONFLICT"
              ? 409
              : 500);
    this.details = options?.details;
  }
}

export function isNotificationError(error: unknown): error is NotificationError {
  if (error instanceof NotificationError) return true;
  // Duck-type across Next.js module boundaries / hot reload duplicates.
  if (!error || typeof error !== "object") return false;
  const candidate = error as {
    name?: unknown;
    code?: unknown;
    status?: unknown;
    message?: unknown;
  };
  return (
    candidate.name === "NotificationError" &&
    typeof candidate.code === "string" &&
    typeof candidate.status === "number" &&
    typeof candidate.message === "string"
  );
}
