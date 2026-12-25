"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import {
  activatePushNotifications,
  recheckPushActivation,
  syncPushRegistration,
} from "@/lib/push/client/activate";
import { logoutWithPushCleanup } from "@/lib/push/client/logoutCleanup";
import { detectPushSupport, type PushSupportKind } from "@/lib/push/client/support";
import { ForegroundPushListener } from "./ForegroundPushListener";
import { PushActivationScreen } from "./PushActivationScreen";

type GateState =
  | { phase: "checking" }
  | { phase: "open" }
  | {
      phase: "blocked";
      supportKind: PushSupportKind;
      permissionDenied: boolean;
      error: string | null;
    };

/**
 * Mandatory Web Push activation gate for researcher/admin/formation authenticated shells.
 * Inactive unless server reports gateActive (FIREBASE_PUSH_ENABLED+REQUIRED+configured).
 */
export function MandatoryPushGate({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<GateState>({ phase: "checking" });
  const [busy, setBusy] = useState(false);
  const mountedRef = useRef(true);
  const tokenSyncRef = useRef(false);

  const applyRecheck = useCallback(async () => {
    const support = detectPushSupport();
    try {
      const status = await recheckPushActivation();
      if (!mountedRef.current) return;

      if (status.misconfiguredRequired) {
        setState({
          phase: "blocked",
          supportKind: support.kind,
          permissionDenied: false,
          error:
            "إعداد إشعارات الدفع غير مكتمل على الخادم. تواصل مع إدارة المنصة أو أعد المحاولة لاحقًا.",
        });
        return;
      }

      if (!status.gateActive) {
        setState({ phase: "open" });
        return;
      }

      if (status.deviceRegistered && support.permission === "granted") {
        setState({ phase: "open" });
        if (!tokenSyncRef.current) {
          tokenSyncRef.current = true;
          void syncPushRegistration();
        }
        return;
      }

      // الإذن وحده لا يكفي. إن كان ممنوحاً نعيد تسجيل الجهاز بصمت قبل إظهار شاشة التفعيل.
      if (
        status.gateActive &&
        support.permission === "granted" &&
        !status.deviceRegistered
      ) {
        const registered = await syncPushRegistration();
        if (!mountedRef.current) return;
        if (registered) {
          tokenSyncRef.current = true;
          setState({ phase: "open" });
          return;
        }
      }

      setState({
        phase: "blocked",
        supportKind: support.kind,
        permissionDenied: support.permission === "denied",
        error: null,
      });
    } catch {
      if (!mountedRef.current) return;
      setState({
        phase: "blocked",
        supportKind: support.kind,
        permissionDenied: support.permission === "denied",
        error: "تعذر التحقق من حالة الإشعارات. أعد المحاولة.",
      });
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void applyRecheck();

    const onVisible = () => {
      if (document.visibilityState === "visible") void applyRecheck();
    };
    const onFocus = () => void applyRecheck();

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);

    let permissionStatus: PermissionStatus | null = null;
    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "notifications" as PermissionName })
        .then((status) => {
          permissionStatus = status;
          status.onchange = () => {
            void applyRecheck();
          };
        })
        .catch(() => undefined);
    }

    return () => {
      mountedRef.current = false;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
      if (permissionStatus) permissionStatus.onchange = null;
    };
  }, [applyRecheck]);

  const handleActivate = async () => {
    setBusy(true);
    try {
      const result = await activatePushNotifications();
      if (!mountedRef.current) return;
      if (result.ok) {
        setState({ phase: "open" });
        return;
      }
      const support = detectPushSupport();
      const mappedKind: PushSupportKind =
        result.reason === "ios_requires_pwa" ||
        result.reason === "ios_open_in_safari" ||
        result.reason === "ios_unsupported" ||
        result.reason === "unsupported"
          ? result.reason
          : support.kind;
      setState({
        phase: "blocked",
        supportKind: mappedKind,
        permissionDenied:
          result.reason === "permission_denied" ||
          result.reason === "permission_blocked",
        // Temporary Firebase/network failures stay as actionable errors — not "unsupported".
        error:
          result.reason === "token_failed" ||
          result.reason === "register_failed" ||
          result.reason === "verify_failed"
            ? result.message
            : result.reason === "ios_requires_pwa" ||
                result.reason === "ios_open_in_safari" ||
                result.reason === "ios_unsupported" ||
                result.reason === "unsupported"
              ? null
              : result.message,
      });
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  };

  const handleRecheck = async () => {
    setBusy(true);
    try {
      await applyRecheck();
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  };

  const handleLogout = async () => {
    setBusy(true);
    await logoutWithPushCleanup("/login");
  };

  if (state.phase === "checking") {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#F5F7FB] text-sm text-slate-600">
        جاري التحقق من تفعيل الإشعارات…
      </div>
    );
  }

  if (state.phase === "blocked") {
    return (
      <Suspense
        fallback={
          <div className="min-h-dvh flex items-center justify-center bg-[#F5F7FB] text-sm text-slate-600">
            جاري التحقق من تفعيل الإشعارات…
          </div>
        }
      >
        <PushActivationScreen
          busy={busy}
          error={state.error}
          supportKind={state.supportKind}
          permissionDenied={state.permissionDenied}
          onActivate={() => void handleActivate()}
          onRecheck={() => void handleRecheck()}
          onLogout={() => void handleLogout()}
        />
      </Suspense>
    );
  }

  return (
    <>
      <ForegroundPushListener />
      {children}
    </>
  );
}
