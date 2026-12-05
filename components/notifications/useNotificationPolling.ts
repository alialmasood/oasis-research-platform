"use client";

import { useEffect, useRef } from "react";
import { startNotificationPollController } from "./pollController";

type Options = {
  enabled: boolean;
  intervalMs: number;
  onTick: () => void | Promise<void>;
  refreshOnVisible?: boolean;
  refreshOnFocus?: boolean;
  refreshOnCustomEvent?: boolean;
};

/**
 * Visible-tab polling + focus/visibility refresh for notification badge/list.
 */
export function useNotificationPolling({
  enabled,
  intervalMs,
  onTick,
  refreshOnVisible = true,
  refreshOnFocus = true,
  refreshOnCustomEvent = true,
}: Options): void {
  const onTickRef = useRef(onTick);
  onTickRef.current = onTick;

  useEffect(() => {
    if (!enabled || intervalMs <= 0) return;

    const controller = startNotificationPollController({
      intervalMs,
      refreshOnVisible,
      refreshOnFocus,
      refreshOnCustomEvent,
      onTick: () => onTickRef.current(),
    });

    return () => {
      controller.stop();
    };
  }, [
    enabled,
    intervalMs,
    refreshOnVisible,
    refreshOnFocus,
    refreshOnCustomEvent,
  ]);
}
