"use client";

import { unregisterCurrentPushDevice } from "./activate";

/** Best-effort device cleanup before ending the session. */
export async function logoutWithPushCleanup(redirectTo = "/login") {
  try {
    await unregisterCurrentPushDevice();
  } catch {
    // ignore cleanup failures
  }
  try {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "include",
    });
  } catch {
    // still redirect
  }
  window.location.href = redirectTo;
}
