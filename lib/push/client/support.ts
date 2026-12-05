export type PushSupportKind =
  | "supported"
  | "ios_requires_pwa"
  | "unsupported";

export type PushSupportResult = {
  kind: PushSupportKind;
  platform: "desktop" | "android" | "ios" | "ipados" | "unknown";
  permission: NotificationPermission | "unsupported";
  isStandalone: boolean;
  hasNotificationApi: boolean;
  hasServiceWorker: boolean;
  hasPushManager: boolean;
};

function isIosLike(): boolean {
  const ua = navigator.userAgent || "";
  const iOS = /iPhone|iPad|iPod/i.test(ua);
  const iPadOs = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  return iOS || iPadOs;
}

function isIpad(): boolean {
  const ua = navigator.userAgent || "";
  if (/iPad/i.test(ua)) return true;
  return navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
}

function isAndroid(): boolean {
  return /Android/i.test(navigator.userAgent || "") && !/Windows Phone/i.test(navigator.userAgent || "");
}

export function isStandaloneDisplay(): boolean {
  const mq = window.matchMedia?.(
    "(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)"
  );
  if (mq?.matches) return true;
  const nav = navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) return true;
  if (document.referrer.startsWith("android-app://")) return true;
  return false;
}

export function detectPushSupport(): PushSupportResult {
  const hasNotificationApi = typeof Notification !== "undefined";
  const hasServiceWorker = "serviceWorker" in navigator;
  const hasPushManager = "PushManager" in window;
  const standalone = isStandaloneDisplay();
  const ios = isIosLike();
  const android = isAndroid();

  let platform: PushSupportResult["platform"] = "unknown";
  if (ios && isIpad()) platform = "ipados";
  else if (ios) platform = "ios";
  else if (android) platform = "android";
  else if (!ios && !android) platform = "desktop";

  const permission: PushSupportResult["permission"] = hasNotificationApi
    ? Notification.permission
    : "unsupported";

  if (!hasNotificationApi || !hasServiceWorker || !hasPushManager) {
    return {
      kind: "unsupported",
      platform,
      permission,
      isStandalone: standalone,
      hasNotificationApi,
      hasServiceWorker,
      hasPushManager,
    };
  }

  // Apple Web Push requires installed PWA (Home Screen) on supported iOS/iPadOS.
  if (ios && !standalone) {
    return {
      kind: "ios_requires_pwa",
      platform,
      permission,
      isStandalone: standalone,
      hasNotificationApi,
      hasServiceWorker,
      hasPushManager,
    };
  }

  return {
    kind: "supported",
    platform,
    permission,
    isStandalone: standalone,
    hasNotificationApi,
    hasServiceWorker,
    hasPushManager,
  };
}
