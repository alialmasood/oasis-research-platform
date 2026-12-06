"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PushActivationScreen } from "@/components/push/PushActivationScreen";
import {
  detectPushSupport,
  type PushSupportKind,
} from "@/lib/push/client/support";

/**
 * Public Apple install / Safari handoff guide at /ios.
 * Non-Apple devices are sent to the normal platform entry.
 */
export function IosEntryClient() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [supportKind, setSupportKind] = useState<PushSupportKind>("ios_requires_pwa");

  const refresh = useCallback(() => {
    const support = detectPushSupport();
    if (!support.isAppleDevice) {
      router.replace("/");
      return;
    }
    if (support.isStandalone) {
      // Installed PWA: use normal entry (session redirect / login / gate).
      router.replace("/");
      return;
    }
    setSupportKind(
      support.kind === "ios_open_in_safari" ? "ios_open_in_safari" : "ios_requires_pwa"
    );
    setReady(true);
  }, [router]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handleRecheck = () => {
    setBusy(true);
    try {
      refresh();
    } finally {
      setBusy(false);
    }
  };

  if (!ready) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#F5F7FB] text-sm text-slate-600">
        جاري تجهيز إرشادات التثبيت…
      </div>
    );
  }

  return (
    <Suspense
      fallback={
        <div className="min-h-dvh flex items-center justify-center bg-[#F5F7FB] text-sm text-slate-600">
          جاري تجهيز إرشادات التثبيت…
        </div>
      }
    >
      <PushActivationScreen
        busy={busy}
        error={null}
        supportKind={supportKind}
        permissionDenied={false}
        hideLogout
        onActivate={handleRecheck}
        onRecheck={handleRecheck}
        onLogout={() => undefined}
      />
    </Suspense>
  );
}
