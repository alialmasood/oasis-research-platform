"use client";

import { Suspense, useCallback, useEffect, useState, type ReactNode } from "react";
import { detectPushSupport } from "@/lib/push/client/support";
import { PushActivationScreen } from "./PushActivationScreen";

type Mode = "checking" | "pass" | "handoff" | "install";

async function fetchGateActive(): Promise<boolean> {
  try {
    const res = await fetch("/api/push/public-config", {
      credentials: "omit",
      cache: "no-store",
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { gateActive?: boolean };
    return Boolean(data.gateActive);
  } catch {
    return false;
  }
}

/**
 * Public entry wrapper for Apple devices:
 * 1) In-App / non-Safari → Safari handoff (before login)
 * 2) Safari + mandatory push → install guide (before login)
 * 3) Standalone / non-Apple / gate off → pass through
 *
 * Does not wrap password-reset routes (those pages are separate).
 */
export function AppleEntryHandoff({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<Mode>("checking");

  const recheck = useCallback(async () => {
    const support = detectPushSupport();

    if (!support.isAppleDevice || support.isStandalone) {
      setMode("pass");
      return;
    }

    if (support.kind === "ios_open_in_safari") {
      setMode("handoff");
      return;
    }

    if (support.kind === "ios_requires_pwa") {
      const gateActive = await fetchGateActive();
      setMode(gateActive ? "install" : "pass");
      return;
    }

    setMode("pass");
  }, []);

  useEffect(() => {
    void recheck();
  }, [recheck]);

  if (mode === "checking") {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#0B1F36] text-sm text-white/80">
        جاري التحقق من الجهاز…
      </div>
    );
  }

  if (mode === "handoff" || mode === "install") {
    return (
      <Suspense
        fallback={
          <div className="min-h-dvh flex items-center justify-center bg-[#0B1F36] text-sm text-white/80">
            جاري التحقق من الجهاز…
          </div>
        }
      >
        <PushActivationScreen
          busy={false}
          error={null}
          supportKind={
            mode === "handoff" ? "ios_open_in_safari" : "ios_requires_pwa"
          }
          permissionDenied={false}
          hideLogout
          onActivate={() => void recheck()}
          onRecheck={() => void recheck()}
          onLogout={() => undefined}
        />
      </Suspense>
    );
  }

  return <>{children}</>;
}
