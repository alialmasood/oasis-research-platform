import { getFirebasePublicClientConfig, isFirebasePushEnabled } from "@/lib/push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Serves Firebase messaging service worker bootstrap with public client config.
 * Path: /firebase-messaging-sw.js
 */
export async function GET() {
  if (!isFirebasePushEnabled()) {
    return new Response("// Firebase push disabled\n", {
      status: 200,
      headers: {
        "Content-Type": "application/javascript; charset=utf-8",
        "Cache-Control": "no-store",
        "Service-Worker-Allowed": "/",
      },
    });
  }

  const config = getFirebasePublicClientConfig();
  if (!config) {
    return new Response("// Firebase push misconfigured\n", {
      status: 200,
      headers: {
        "Content-Type": "application/javascript; charset=utf-8",
        "Cache-Control": "no-store",
        "Service-Worker-Allowed": "/",
      },
    });
  }

  // Keep CDN compat SDK aligned with package.json firebase@11.10.0 (IDB schema v2).
  const body = `/* Oasis Research Platform — Firebase Messaging SW (sdk=11.10.0) */
importScripts("https://www.gstatic.com/firebasejs/11.10.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging-compat.js");

firebase.initializeApp(${JSON.stringify({
    apiKey: config.apiKey,
    authDomain: config.authDomain,
    projectId: config.projectId,
    messagingSenderId: config.messagingSenderId,
    appId: config.appId,
  })});

const messaging = firebase.messaging();

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("message", (event) => {
  if (event && event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

messaging.onBackgroundMessage((payload) => {
  const title =
    (payload.notification && payload.notification.title) ||
    (payload.data && payload.data.title) ||
    "واحة الباحث";
  const bodyText =
    (payload.notification && payload.notification.body) ||
    (payload.data && payload.data.body) ||
    "";
  const link =
    (payload.data && (payload.data.link || payload.data.click_action)) ||
    "/researcher/notifications";
  const notificationId =
    (payload.data && payload.data.notificationId) ||
    title + ":" + bodyText;

  // العرض يتم من عامل الخدمة دائماً حتى يظهر الإشعار على أيقونة التطبيق
  // عندما تكون المنصة في الخلفية أو مغلقة.
  const shown = self.registration.showNotification(title, {
    body: bodyText,
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    tag: String(notificationId),
    renotify: true,
    data: { link: String(link), notificationId: String(notificationId) },
  });
  if (self.navigator && typeof self.navigator.setAppBadge === "function") {
    return shown.then(() => self.navigator.setAppBadge()).catch(() => shown);
  }
  return shown;
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const raw =
    (event.notification.data && event.notification.data.link) ||
    "/researcher/notifications";
  let target = "/researcher/notifications";
  if (typeof raw === "string") {
    if (raw.startsWith("/") && !raw.startsWith("//")) {
      target = raw;
    } else {
      try {
        const u = new URL(raw);
        target = u.pathname + u.search + u.hash || target;
      } catch (_) {}
    }
  }
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ("focus" in client) {
          client.navigate?.(target);
          return client.focus();
        }
      }
      if (clients.openWindow) return clients.openWindow(target);
    })
  );
});
`;

  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-store",
      "Service-Worker-Allowed": "/",
    },
  });
}
