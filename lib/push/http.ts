import { NextResponse } from "next/server";
import { isPushError } from "./errors";

export const PUSH_NO_STORE = { "Cache-Control": "no-store" } as const;

export function pushJson(data: unknown, init?: { status?: number }) {
  return NextResponse.json(data, {
    status: init?.status ?? 200,
    headers: PUSH_NO_STORE,
  });
}

export function pushErrorResponse(error: unknown) {
  if (isPushError(error)) {
    return pushJson(
      { error: error.message, code: error.code },
      { status: error.status }
    );
  }
  const name = error instanceof Error ? error.name : typeof error;
  const message = error instanceof Error ? error.message : "unknown";
  console.error(`[push] unexpected error: ${name}: ${message.slice(0, 180)}`);
  return pushJson(
    { error: "Internal Server Error", code: "INTERNAL" },
    { status: 500 }
  );
}
