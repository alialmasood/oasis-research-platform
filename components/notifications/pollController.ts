import {
  NOTIFICATION_FOCUS_COOLDOWN_MS,
  NOTIFICATION_REFRESH_EVENT,
} from "./pollingConfig";

export type PollControllerOptions = {
  intervalMs: number;
  onTick: () => void | Promise<void>;
  refreshOnVisible?: boolean;
  refreshOnFocus?: boolean;
  refreshOnCustomEvent?: boolean;
  focusCooldownMs?: number;
  /** Injected for tests */
  setIntervalFn?: (handler: () => void, ms: number) => number;
  clearIntervalFn?: (id: number) => void;
  getVisibilityState?: () => DocumentVisibilityState;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
  addDocumentListener?: (type: string, listener: () => void) => void;
  removeDocumentListener?: (type: string, listener: () => void) => void;
};

export type PollController = {
  stop: () => void;
  /** Test helper: how many tick attempts started (including skipped). */
  getAttemptCount: () => number;
  /** Test helper: how many ticks actually entered onTick. */
  getRunCount: () => number;
};

/**
 * Framework-free polling controller used by useNotificationPolling.
 * Keeps React hook thin and makes fake-timer tests reliable.
 */
export function startNotificationPollController(
  options: PollControllerOptions
): PollController {
  const intervalMs = options.intervalMs;
  const refreshOnVisible = options.refreshOnVisible !== false;
  const refreshOnFocus = options.refreshOnFocus !== false;
  const refreshOnCustomEvent = options.refreshOnCustomEvent !== false;
  const focusCooldownMs = options.focusCooldownMs ?? NOTIFICATION_FOCUS_COOLDOWN_MS;

  const setIntervalFn =
    options.setIntervalFn ??
    ((handler: () => void, ms: number) =>
      window.setInterval(handler, ms) as unknown as number);
  const clearIntervalFn =
    options.clearIntervalFn ??
    ((id: number) => {
      window.clearInterval(id);
    });
  const getVisibilityState =
    options.getVisibilityState ??
    (() =>
      typeof document !== "undefined" ? document.visibilityState : "visible");
  const addWindowListener =
    options.addEventListener ??
    ((type: string, listener: () => void) => {
      window.addEventListener(type, listener);
    });
  const removeWindowListener =
    options.removeEventListener ??
    ((type: string, listener: () => void) => {
      window.removeEventListener(type, listener);
    });
  const addDocumentListener =
    options.addDocumentListener ??
    ((type: string, listener: () => void) => {
      document.addEventListener(type, listener);
    });
  const removeDocumentListener =
    options.removeDocumentListener ??
    ((type: string, listener: () => void) => {
      document.removeEventListener(type, listener);
    });

  let inFlight = false;
  let lastExternalRefreshAt = 0;
  let attemptCount = 0;
  let runCount = 0;
  let stopped = false;

  const run = async (source: "interval" | "external") => {
    attemptCount += 1;
    if (stopped) return;
    if (getVisibilityState() === "hidden") return;
    if (inFlight) return;

    if (source === "external") {
      const now = Date.now();
      if (now - lastExternalRefreshAt < focusCooldownMs) return;
      lastExternalRefreshAt = now;
    }

    inFlight = true;
    runCount += 1;
    try {
      await options.onTick();
    } catch {
      // swallow — caller owns UI
    } finally {
      inFlight = false;
    }
  };

  const intervalId = setIntervalFn(() => {
    void run("interval");
  }, intervalMs);

  const onVisibility = () => {
    if (!refreshOnVisible) return;
    if (getVisibilityState() === "visible") void run("external");
  };
  const onFocus = () => {
    if (!refreshOnFocus) return;
    void run("external");
  };
  const onCustom = () => {
    if (!refreshOnCustomEvent) return;
    void run("external");
  };

  if (refreshOnVisible) {
    addDocumentListener("visibilitychange", onVisibility);
  }
  if (refreshOnFocus) {
    addWindowListener("focus", onFocus);
    addWindowListener("pageshow", onFocus);
  }
  if (refreshOnCustomEvent) {
    addWindowListener(NOTIFICATION_REFRESH_EVENT, onCustom);
  }

  return {
    stop() {
      stopped = true;
      clearIntervalFn(intervalId);
      if (refreshOnVisible) {
        removeDocumentListener("visibilitychange", onVisibility);
      }
      if (refreshOnFocus) {
        removeWindowListener("focus", onFocus);
        removeWindowListener("pageshow", onFocus);
      }
      if (refreshOnCustomEvent) {
        removeWindowListener(NOTIFICATION_REFRESH_EVENT, onCustom);
      }
    },
    getAttemptCount: () => attemptCount,
    getRunCount: () => runCount,
  };
}
