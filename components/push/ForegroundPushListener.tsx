"use client";

import { useEffect, useRef } from "react";
import { requestNotificationRefresh } from "@/components/notifications/pollingConfig";
import { getFirebaseMessaging } from "@/lib/push/client/firebaseClient";

const recentNotificationIds = new Set<string>();

function rememberNotificationId(id: string | null | undefined) {
  if (!id) return false;
  if (recentNotificationIds.has(id)) return true;
  recentNotificationIds.add(id);
  window.setTimeout(() => recentNotificationIds.delete(id), 60_000);
  return false;
}

function safeInternalPath(link: string | null | undefined): string {
  if (!link) return "/researcher/notifications";
  if (link.startsWith("/") && !link.startsWith("//")) return link;
  try {
    const url = new URL(link, window.location.origin);
    if (url.origin === window.location.origin) {
      return `${url.pathname}${url.search}${url.hash}` || "/researcher/notifications";
    }
  } catch {
    // ignore
  }
  return "/researcher/notifications";
}

/**
 * Listens for FCM foreground messages:
 * - refreshes the in-app bell
 * - shows one system notification when the page is open
 */
export function ForegroundPushListener() {
  const readyRef = useRef(false);

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    let cancelled = false;

    void (async () => {
      try {
        const ready = await getFirebaseMessaging();
        if (!ready || cancelled) return;
        readyRef.current = true;
        const { onMessage } = await import("firebase/messaging");
        unsubscribe = onMessage(ready.messaging, async (payload) => {
          requestNotificationRefresh();

          const notificationId =
            payload.data?.notificationId ||
            payload.messageId ||
            `${payload.data?.title ?? ""}:${payload.data?.body ?? ""}`;

          if (rememberNotificationId(notificationId)) return;
          if (typeof Notification === "undefined") return;
          if (Notification.permission !== "granted") return;

          const title =
            payload.notification?.title ||
            payload.data?.title ||
            "واحة الباحث";
          const body =
            payload.notification?.body ||
            payload.data?.body ||
            "";
          const link = safeInternalPath(payload.data?.link || null);

          try {
            const registration = await navigator.serviceWorker.getRegistration(
              "/firebase-cloud-messaging-push-scope/"
            );
            if (registration?.showNotification) {
              await registration.showNotification(title, {
                body,
                icon: "/icons/icon-192.png",
                badge: "/icons/icon-192.png",
                tag: notificationId,
                data: { link, notificationId },
              });
              return;
            }
          } catch {
            // fall through to Notification constructor
          }

          const n = new Notification(title, {
            body,
            icon: "/icons/icon-192.png",
            tag: notificationId,
          });
          n.onclick = () => {
            window.focus();
            window.location.assign(link);
            n.close();
          };
        });
      } catch {
        // Push optional — ignore foreground wiring failures.
      }
    })();

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, []);

  return null;
}
