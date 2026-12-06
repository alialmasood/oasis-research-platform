"use client";

import type { FirebasePublicClientConfig } from "../config";
import { describeUnknownError, pushDiag } from "./diagnostics";

type Messaging = import("firebase/messaging").Messaging;

let appInitialized = false;
let messagingInstance: Messaging | null = null;
let cachedConfig: FirebasePublicClientConfig | null = null;

const FCM_SW_URL = "/firebase-messaging-sw.js";
const FCM_SW_SCOPE = "/firebase-cloud-messaging-push-scope/";

/** Origin-scoped Firebase IDB names that can conflict across SDK upgrades. */
const FIREBASE_IDB_NAMES = [
  "firebase-heartbeat-database",
  "firebase-installations-database",
  "firebase-messaging-database",
  "firebase-app-check-database",
] as const;

export function isFirebaseIndexedDbVersionError(error: unknown): boolean {
  if (typeof DOMException !== "undefined" && error instanceof DOMException) {
    if (error.name === "VersionError") return true;
  }
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "";
  return /requested version\s*\(\d+\)\s*is less than the existing version\s*\(\d+\)/i.test(
    message
  );
}

function deleteIndexedDatabase(name: string): Promise<void> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.deleteDatabase(name);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Clears stale FCM SW + Firebase IndexedDB after a schema version clash
 * (common when an older cached worker/SDK requested IDB v1 while v2 exists).
 */
async function recoverFirebasePushClientState(): Promise<void> {
  pushDiag("recover:start");

  try {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(
      registrations.map(async (registration) => {
        const scriptUrl =
          registration.active?.scriptURL ||
          registration.waiting?.scriptURL ||
          registration.installing?.scriptURL ||
          "";
        const isFcmWorker =
          registration.scope.includes("firebase-cloud-messaging-push-scope") ||
          scriptUrl.includes("firebase-messaging-sw.js");
        if (!isFcmWorker) return;
        pushDiag("recover:unregister-sw", { scope: registration.scope });
        await registration.unregister().catch(() => undefined);
      })
    );
  } catch (error) {
    pushDiag("recover:unregister-fail", describeUnknownError(error));
  }

  for (const name of FIREBASE_IDB_NAMES) {
    await deleteIndexedDatabase(name);
  }

  try {
    const { getApps, deleteApp } = await import("firebase/app");
    await Promise.all(getApps().map((app) => deleteApp(app).catch(() => undefined)));
  } catch {
    // ignore
  }

  appInitialized = false;
  messagingInstance = null;
  pushDiag("recover:done");
}

async function loadPublicConfig(): Promise<FirebasePublicClientConfig | null> {
  pushDiag("loadPublicConfig:start");
  const res = await fetch("/api/push/public-config", {
    credentials: "include",
    cache: "no-store",
  });
  if (!res.ok) {
    pushDiag("loadPublicConfig:http-error", { status: res.status });
    return null;
  }
  const data = (await res.json()) as {
    enabled?: boolean;
    configured?: boolean;
    config?: FirebasePublicClientConfig | null;
  };
  pushDiag("loadPublicConfig:ok", {
    enabled: Boolean(data.enabled),
    configured: Boolean(data.configured),
    hasApiKey: Boolean(data.config?.apiKey),
    hasVapid: Boolean(data.config?.vapidKey),
    projectId: data.config?.projectId ?? null,
    messagingSenderIdPresent: Boolean(data.config?.messagingSenderId),
    appIdPresent: Boolean(data.config?.appId),
  });
  if (!data.enabled || !data.configured || !data.config) return null;
  return data.config;
}

async function waitForServiceWorkerActive(
  registration: ServiceWorkerRegistration
): Promise<ServiceWorkerRegistration> {
  if (registration.active?.state === "activated") {
    return registration;
  }

  const worker = registration.installing || registration.waiting;
  if (!worker) {
    // Registration may already be settling — refresh once.
    const fresh = await navigator.serviceWorker.getRegistration(FCM_SW_SCOPE);
    if (fresh?.active?.state === "activated") return fresh;
    throw new Error("Service Worker للإشعارات غير جاهز (لا يوجد عامل تثبيت)");
  }

  if (registration.waiting && registration.waiting.state === "installed") {
    registration.waiting.postMessage?.({ type: "SKIP_WAITING" });
  }

  await new Promise<void>((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      reject(new Error("انتهت مهلة انتظار تفعيل Service Worker للإشعارات"));
    }, 15000);

    const onChange = () => {
      pushDiag("fcm-sw:statechange", { state: worker.state });
      if (worker.state === "activated") {
        window.clearTimeout(timeout);
        worker.removeEventListener("statechange", onChange);
        resolve();
      } else if (worker.state === "redundant") {
        window.clearTimeout(timeout);
        worker.removeEventListener("statechange", onChange);
        reject(new Error("Service Worker للإشعارات أصبح redundant قبل التفعيل"));
      }
    };

    worker.addEventListener("statechange", onChange);
    if (worker.state === "activated") {
      window.clearTimeout(timeout);
      worker.removeEventListener("statechange", onChange);
      resolve();
    }
  });

  return registration;
}

async function ensureMessagingServiceWorker(): Promise<ServiceWorkerRegistration> {
  pushDiag("fcm-sw:register:start", { url: FCM_SW_URL, scope: FCM_SW_SCOPE });

  // Probe script reachability/content-type before register (dev diagnosis).
  try {
    const probe = await fetch(FCM_SW_URL, { cache: "no-store" });
    const contentType = probe.headers.get("content-type") || "";
    const allowed = probe.headers.get("service-worker-allowed") || "";
    pushDiag("fcm-sw:probe", {
      status: probe.status,
      contentType,
      serviceWorkerAllowed: allowed,
      ok: probe.ok,
    });
    if (!probe.ok) {
      throw new Error(`تعذر تحميل firebase-messaging-sw.js (HTTP ${probe.status})`);
    }
    if (!contentType.includes("javascript") && !contentType.includes("ecmascript")) {
      throw new Error(
        `نوع محتوى Service Worker غير صالح: ${contentType || "unknown"}`
      );
    }
  } catch (error) {
    const described = describeUnknownError(error);
    pushDiag("fcm-sw:probe:fail", described);
    throw error;
  }

  const registration = await navigator.serviceWorker.register(FCM_SW_URL, {
    scope: FCM_SW_SCOPE,
    updateViaCache: "none",
  });

  pushDiag("fcm-sw:register:done", {
    scope: registration.scope,
    active: registration.active?.state ?? null,
    installing: registration.installing?.state ?? null,
    waiting: registration.waiting?.state ?? null,
  });

  const ready = await waitForServiceWorkerActive(registration);
  pushDiag("fcm-sw:active", {
    scope: ready.scope,
    state: ready.active?.state ?? null,
  });
  return ready;
}

export async function getFirebaseMessaging(): Promise<{
  messaging: Messaging;
  vapidKey: string;
} | null> {
  const config = cachedConfig ?? (await loadPublicConfig());
  cachedConfig = config;
  if (!config) return null;

  const { initializeApp, getApps } = await import("firebase/app");
  const { getMessaging, isSupported } = await import("firebase/messaging");

  const supported = await isSupported().catch(() => false);
  pushDiag("messaging:isSupported", { supported });
  if (!supported) return null;

  if (!appInitialized) {
    if (!getApps().length) {
      initializeApp({
        apiKey: config.apiKey,
        authDomain: config.authDomain,
        projectId: config.projectId,
        messagingSenderId: config.messagingSenderId,
        appId: config.appId,
      });
      pushDiag("messaging:initializeApp");
    }
    appInitialized = true;
  }

  messagingInstance = getMessaging();
  return { messaging: messagingInstance, vapidKey: config.vapidKey };
}

async function requestFcmTokenOnce(): Promise<string> {
  const ready = await getFirebaseMessaging();
  if (!ready) {
    throw new Error("تعذر تهيئة خدمة الإشعارات على هذا المتصفح");
  }

  const registration = await ensureMessagingServiceWorker();
  const { getToken } = await import("firebase/messaging");

  pushDiag("obtainFcmToken:getToken:call", {
    hasVapid: Boolean(ready.vapidKey),
    swScope: registration.scope,
    swState: registration.active?.state ?? null,
  });

  const token = await getToken(ready.messaging, {
    vapidKey: ready.vapidKey,
    serviceWorkerRegistration: registration,
  });

  if (!token) {
    pushDiag("obtainFcmToken:empty-token");
    throw new Error("تعذر الحصول على رمز الإشعارات من Firebase");
  }

  pushDiag("obtainFcmToken:success", {
    tokenLength: token.length,
  });
  return token;
}

export async function obtainFcmToken(): Promise<string> {
  pushDiag("obtainFcmToken:start", {
    permission:
      typeof Notification !== "undefined" ? Notification.permission : "n/a",
    secureContext: typeof window !== "undefined" ? window.isSecureContext : null,
    protocol: typeof window !== "undefined" ? window.location.protocol : null,
  });

  try {
    return await requestFcmTokenOnce();
  } catch (error) {
    if (isFirebaseIndexedDbVersionError(error)) {
      pushDiag("obtainFcmToken:idb-version-clash", describeUnknownError(error));
      try {
        await recoverFirebasePushClientState();
        return await requestFcmTokenOnce();
      } catch (retryError) {
        const described = describeUnknownError(retryError);
        pushDiag("obtainFcmToken:recover-fail", described);
        throw new Error(
          "تعذر إنشاء رمز الإشعارات بسبب تعارض بيانات محلية قديمة. أغلق نوافذ/تطبيقات المنصة الأخرى ثم اضغط إعادة التحقق."
        );
      }
    }

    const described = describeUnknownError(error);
    pushDiag("obtainFcmToken:fail", described);
    const suffix = described.code
      ? ` (${described.code}: ${described.message})`
      : ` (${described.message})`;
    // Keep Arabic UX message; append sanitized diagnostic only in development.
    if (process.env.NODE_ENV !== "production") {
      throw new Error(`تعذر إنشاء رمز الإشعارات حاليًا.${suffix}`);
    }
    throw new Error(
      "تعذر إنشاء رمز الإشعارات حاليًا. تحقق من الاتصال ثم أعد المحاولة."
    );
  }
}
