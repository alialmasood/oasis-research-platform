"use client";

import { Suspense, useEffect, useState, type ReactNode } from "react";
import { detectPushSupport } from "@/lib/push/client/support";
import { PushActivationScreen } from "./PushActivationScreen";

/**
 * Public entry wrapper: only intercepts Apple in-app / non-Safari browsers
 * so users arriving from WhatsApp/Telegram can open Safari before login.
 * Safari and non-Apple devices pass through unchanged.
 */
export function AppleEntryHandoff({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<"checking" | "pass" | "handoff">("checking");

  const recheck = () => {
    const support = detectPushSupport();
    if (
      support.isAppleDevice &&
      !support.isStandalone &&
      support.kind === "ios_open_in_safari"
    ) {
      setMode("handoff");
      return;
    }
    setMode("pass");
  };

  useEffect(() => {
    recheck();
  }, []);

  if (mode === "checking") {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#0B1F36] text-sm text-white/80">
        جاري التحقق من الجهاز…
      </div>
    );
  }

  if (mode === "handoff") {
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
          supportKind="ios_open_in_safari"
          permissionDenied={false}
          hideLogout
          onActivate={recheck}
          onRecheck={recheck}
          onLogout={() => undefined}
        />
      </Suspense>
    );
  }

  return <>{children}</>;
}
