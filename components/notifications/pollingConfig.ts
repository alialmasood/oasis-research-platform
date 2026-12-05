/** Central knobs for in-app notification polling (Phase 1C.2). */

/** Unread-count polling while the document is visible. */
export const NOTIFICATION_COUNT_POLL_MS = 30_000;

/** Latest-list polling while the dropdown is open. */
export const NOTIFICATION_LIST_POLL_MS = 30_000;

/**
 * Minimum gap between focus/visibility-triggered refreshes to avoid
 * duplicate bursts when several events fire together.
 */
export const NOTIFICATION_FOCUS_COOLDOWN_MS = 1_500;

/**
 * Custom event name for future Firebase foreground messages (and other
 * external triggers) to ask the bell to refresh without wiring Push yet.
 * Dispatch: `window.dispatchEvent(new Event(NOTIFICATION_REFRESH_EVENT))`
 */
export const NOTIFICATION_REFRESH_EVENT = "oasis:notifications-refresh";

export function requestNotificationRefresh(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(NOTIFICATION_REFRESH_EVENT));
}
