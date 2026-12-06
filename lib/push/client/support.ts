export type PushSupportKind =
  | "supported"
  | "ios_requires_pwa"
  | "ios_open_in_safari"
  | "ios_unsupported"
  | "unsupported";

export type PushSupportResult = {
  kind: PushSupportKind;
  platform: "desktop" | "android" | "ios" | "ipados" | "unknown";
  permission: NotificationPermission | "unsupported";
  isStandalone: boolean;
  isAppleDevice: boolean;
  isSafari: boolean;
  isLikelyInAppBrowser: boolean;
  hasNotificationApi: boolean;
  hasServiceWorker: boolean;
  hasPushManager: boolean;
};

/** Injectable snapshot for unit tests (no window required). */
export type RuntimeCapabilitySnapshot = {
  userAgent: string;
  platform: string;
  maxTouchPoints: number;
  standaloneNavigator: boolean | undefined;
  displayModeStandalone: boolean;
  hasNotificationApi: boolean;
  hasServiceWorker: boolean;
  hasPushManager: boolean;
  notificationPermission: NotificationPermission | "unsupported";
};

const IN_APP_BROWSER_RE =
  /FBAN|FBAV|FB_IAB|FBIOS|Instagram|Line\/|WhatsApp|Telegram|Twitter|LinkedInApp|Snapchat|GSA\/|MicroMessenger|Messenger|TikTok|BytedanceWebview|musical_ly|; wv\)/i;

export function isAppleDeviceFromSnapshot(snap: Pick<
  RuntimeCapabilitySnapshot,
  "userAgent" | "platform" | "maxTouchPoints"
>): boolean {
  const ua = snap.userAgent || "";
  if (/iPhone|iPad|iPod/i.test(ua)) return true;
  // iPadOS desktop UA
  if (snap.platform === "MacIntel" && snap.maxTouchPoints > 1) return true;
  return false;
}

export function isIpadFromSnapshot(snap: Pick<
  RuntimeCapabilitySnapshot,
  "userAgent" | "platform" | "maxTouchPoints"
>): boolean {
  const ua = snap.userAgent || "";
  if (/iPad/i.test(ua)) return true;
  return snap.platform === "MacIntel" && snap.maxTouchPoints > 1;
}

export function isAndroidFromUa(userAgent: string): boolean {
  return /Android/i.test(userAgent || "") && !/Windows Phone/i.test(userAgent || "");
}

export function isStandaloneFromSnapshot(
  snap: Pick<
    RuntimeCapabilitySnapshot,
    "standaloneNavigator" | "displayModeStandalone"
  >
): boolean {
  if (snap.displayModeStandalone) return true;
  if (snap.standaloneNavigator === true) return true;
  return false;
}

/**
 * Real Safari on iOS/iPadOS.
 * Many In-App WKWebViews include a bare "Safari/604.1" token without Version/
 * and must NOT be treated as Safari.
 */
export function isSafariFromUa(userAgent: string): boolean {
  const ua = userAgent || "";
  if (!/Safari/i.test(ua)) return false;
  // Explicit alternate browsers / in-app shells
  if (/CriOS|FxiOS|EdgiOS|OPiOS|OPT\//i.test(ua)) return false;
  if (isLikelyInAppBrowserFromUa(ua)) return false;
  // Desktop Chromium also contains the Safari token
  if (/Chrome\//i.test(ua) && !/CriOS/i.test(ua)) return false;
  if (/Firefox\//i.test(ua) && !/FxiOS/i.test(ua)) return false;
  if (/Edg\//i.test(ua) && !/EdgiOS/i.test(ua)) return false;
  // Genuine mobile Safari includes Version/N
  const appleMobile =
    /iPhone|iPad|iPod/i.test(ua) ||
    (/Macintosh/i.test(ua) && /Mobile/i.test(ua));
  if (appleMobile && !/Version\/\d+/i.test(ua)) return false;
  return true;
}

export function isLikelyInAppBrowserFromUa(userAgent: string): boolean {
  return IN_APP_BROWSER_RE.test(userAgent || "");
}

/**
 * Classify push support.
 * Critical: on Apple devices outside standalone, do NOT return generic
 * "unsupported" just because PushManager/Notification are missing —
 * those APIs often appear only after Home Screen install.
 */
export function classifyPushSupport(
  snap: RuntimeCapabilitySnapshot
): PushSupportResult {
  const apple = isAppleDeviceFromSnapshot(snap);
  const android = isAndroidFromUa(snap.userAgent);
  const standalone = isStandaloneFromSnapshot(snap);
  const safari = isSafariFromUa(snap.userAgent);
  const inApp = isLikelyInAppBrowserFromUa(snap.userAgent);

  let platform: PushSupportResult["platform"] = "unknown";
  if (apple && isIpadFromSnapshot(snap)) platform = "ipados";
  else if (apple) platform = "ios";
  else if (android) platform = "android";
  else platform = "desktop";

  const permission = snap.hasNotificationApi
    ? snap.notificationPermission
    : "unsupported";

  const base = {
    platform,
    permission,
    isStandalone: standalone,
    isAppleDevice: apple,
    isSafari: safari,
    isLikelyInAppBrowser: inApp,
    hasNotificationApi: snap.hasNotificationApi,
    hasServiceWorker: snap.hasServiceWorker,
    hasPushManager: snap.hasPushManager,
  } as const;

  if (apple) {
    if (!standalone) {
      // Prefer Safari handoff for non-Safari / in-app browsers.
      if (!safari || inApp) {
        return { kind: "ios_open_in_safari", ...base };
      }
      return { kind: "ios_requires_pwa", ...base };
    }

    // Standalone PWA: require real capabilities.
    if (
      !snap.hasNotificationApi ||
      !snap.hasServiceWorker ||
      !snap.hasPushManager
    ) {
      return { kind: "ios_unsupported", ...base };
    }
    return { kind: "supported", ...base };
  }

  // Non-Apple: missing APIs ⇒ unsupported.
  if (
    !snap.hasNotificationApi ||
    !snap.hasServiceWorker ||
    !snap.hasPushManager
  ) {
    return { kind: "unsupported", ...base };
  }

  return { kind: "supported", ...base };
}

export function isStandaloneDisplay(): boolean {
  if (typeof window === "undefined") return false;
  const mq = window.matchMedia?.(
    "(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)"
  );
  if (mq?.matches) return true;
  const nav = navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) return true;
  if (typeof document !== "undefined" && document.referrer.startsWith("android-app://")) {
    return true;
  }
  return false;
}

export function readRuntimeCapabilitySnapshot(): RuntimeCapabilitySnapshot {
  const hasNotificationApi = typeof Notification !== "undefined";
  return {
    userAgent: typeof navigator !== "undefined" ? navigator.userAgent || "" : "",
    platform: typeof navigator !== "undefined" ? navigator.platform || "" : "",
    maxTouchPoints:
      typeof navigator !== "undefined" ? navigator.maxTouchPoints || 0 : 0,
    standaloneNavigator:
      typeof navigator !== "undefined"
        ? (navigator as Navigator & { standalone?: boolean }).standalone
        : undefined,
    displayModeStandalone: isStandaloneDisplay(),
    hasNotificationApi,
    hasServiceWorker:
      typeof navigator !== "undefined" && "serviceWorker" in navigator,
    hasPushManager: typeof window !== "undefined" && "PushManager" in window,
    notificationPermission: hasNotificationApi
      ? Notification.permission
      : "unsupported",
  };
}

export function detectPushSupport(): PushSupportResult {
  return classifyPushSupport(readRuntimeCapabilitySnapshot());
}
