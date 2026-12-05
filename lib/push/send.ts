import { prisma } from "@/lib/db";
import {
  getFirebasePublicClientConfig,
  isFirebasePushEnabled,
} from "./config";
import { getFirebaseAdminMessaging } from "./adminApp";
import { isFirebaseAdminConfigured } from "./credentials";
import { deactivateInvalidToken } from "./devices";

export type PushNotificationPayload = {
  notificationId: string;
  userId: string;
  title: string;
  body?: string | null;
  link?: string | null;
  type?: string | null;
};

export type PushDeliveryResult = {
  attempted: boolean;
  deviceCount: number;
  successCount: number;
  failureCount: number;
  invalidTokensRemoved: number;
  messageIds: string[];
  skipReason?: string;
  errors: Array<{ code: string; message: string }>;
};

const INVALID_TOKEN_CODES = new Set([
  "messaging/registration-token-not-registered",
  "messaging/invalid-registration-token",
  "messaging/invalid-argument",
]);

function isPushSendReady(): boolean {
  return (
    isFirebasePushEnabled() &&
    isFirebaseAdminConfigured() &&
    getFirebasePublicClientConfig() !== null
  );
}

function appOrigin(): string {
  const raw =
    process.env.APP_BASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.NEXTAUTH_URL?.trim() ||
    "http://localhost:3000";
  return raw.replace(/\/$/, "");
}

function toAbsoluteUrl(pathOrUrl: string): string {
  if (pathOrUrl.startsWith("http://") || pathOrUrl.startsWith("https://")) {
    return pathOrUrl;
  }
  const path = pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`;
  return `${appOrigin()}${path}`;
}

/**
 * Deliver an external FCM push to all active devices for the recipient.
 * Never throws to callers — push failures must not break in-app notifications.
 */
export async function deliverPushForNotification(
  payload: PushNotificationPayload
): Promise<PushDeliveryResult> {
  const empty = (skipReason: string): PushDeliveryResult => ({
    attempted: false,
    deviceCount: 0,
    successCount: 0,
    failureCount: 0,
    invalidTokensRemoved: 0,
    messageIds: [],
    skipReason,
    errors: [],
  });

  console.info("[push] delivery:start", {
    notificationId: payload.notificationId,
    userIdPrefix: payload.userId.slice(0, 8),
    type: payload.type ?? null,
    titleLen: payload.title.length,
  });

  if (!isFirebasePushEnabled()) {
    console.info("[push] delivery:skipped", { reason: "FIREBASE_PUSH_ENABLED=false" });
    return empty("FIREBASE_PUSH_ENABLED=false");
  }
  if (!isFirebaseAdminConfigured()) {
    console.info("[push] delivery:skipped", { reason: "admin_not_configured" });
    return empty("admin_not_configured");
  }
  if (!getFirebasePublicClientConfig()) {
    console.info("[push] delivery:skipped", { reason: "client_config_missing" });
    return empty("client_config_missing");
  }
  if (!isPushSendReady()) {
    console.info("[push] delivery:skipped", { reason: "send_not_ready" });
    return empty("send_not_ready");
  }

  const messaging = getFirebaseAdminMessaging();
  if (!messaging) {
    console.info("[push] delivery:skipped", { reason: "admin_messaging_unavailable" });
    return empty("admin_messaging_unavailable");
  }

  const devices = await prisma.pushDevice.findMany({
    where: { userId: payload.userId, isActive: true },
    select: { id: true, fcmToken: true, deviceId: true, platform: true },
    orderBy: { updatedAt: "desc" },
  });

  console.info("[push] devices:found", {
    userIdPrefix: payload.userId.slice(0, 8),
    deviceCount: devices.length,
    platforms: devices.map((d) => d.platform),
  });

  if (devices.length === 0) {
    console.info("[push] delivery:skipped", { reason: "no_active_devices" });
    return empty("no_active_devices");
  }

  const linkPath =
    payload.link && payload.link.startsWith("/")
      ? payload.link
      : "/researcher/notifications";
  const link = toAbsoluteUrl(linkPath);
  const icon = toAbsoluteUrl("/icons/icon-192.png");

  const data: Record<string, string> = {
    notificationId: payload.notificationId,
    type: payload.type ?? "SYSTEM",
    link: linkPath,
    title: payload.title,
    body: payload.body ?? "",
  };

  let successCount = 0;
  let failureCount = 0;
  let invalidTokensRemoved = 0;
  const messageIds: string[] = [];
  const errors: Array<{ code: string; message: string }> = [];

  const BATCH = 100;
  for (let i = 0; i < devices.length; i += BATCH) {
    const batch = devices.slice(i, i + BATCH);
    const tokens = batch.map((d) => d.fcmToken);

    try {
      const response = await messaging.sendEachForMulticast({
        tokens,
        // Data-only top-level avoids some browsers suppressing SW display when
        // a duplicate notification payload is also handled in foreground.
        // Webpush.notification is what Windows/Chrome shows for background.
        data,
        webpush: {
          fcmOptions: {
            link,
          },
          notification: {
            title: payload.title,
            body: payload.body ?? undefined,
            icon,
            badge: icon,
            data: {
              link: linkPath,
              notificationId: payload.notificationId,
            },
          },
          headers: {
            Urgency: "high",
          },
        },
      });

      successCount += response.successCount;
      failureCount += response.failureCount;

      for (let index = 0; index < response.responses.length; index++) {
        const item = response.responses[index];
        if (!item) continue;
        if (item.success) {
          if (item.messageId) messageIds.push(item.messageId);
          continue;
        }
        const code = item.error?.code ?? "unknown";
        const message = (item.error?.message ?? "send failed").slice(0, 180);
        errors.push({ code, message });
        console.error("[push] delivery:failed", {
          code,
          message,
          deviceIdPrefix: batch[index]?.deviceId.slice(0, 8) ?? null,
        });

        const token = tokens[index];
        if (!token || !INVALID_TOKEN_CODES.has(code)) continue;
        try {
          await deactivateInvalidToken(token);
          await prisma.pushDevice.deleteMany({ where: { fcmToken: token } });
          invalidTokensRemoved += 1;
        } catch {
          // ignore cleanup errors
        }
      }
    } catch (error) {
      failureCount += batch.length;
      const message =
        error instanceof Error ? error.message.slice(0, 180) : "batch failed";
      errors.push({ code: "batch_exception", message });
      console.error("[push] delivery:failed", {
        code: "batch_exception",
        message,
        batchSize: batch.length,
      });
    }
  }

  const result: PushDeliveryResult = {
    attempted: true,
    deviceCount: devices.length,
    successCount,
    failureCount,
    invalidTokensRemoved,
    messageIds: messageIds.slice(0, 5),
    errors: errors.slice(0, 10),
  };

  if (successCount > 0 && failureCount === 0) {
    console.info("[push] delivery:success", {
      deviceCount: result.deviceCount,
      successCount: result.successCount,
      messageIdSample: result.messageIds[0] ?? null,
    });
  } else if (successCount > 0) {
    console.info("[push] delivery:success", {
      partial: true,
      deviceCount: result.deviceCount,
      successCount: result.successCount,
      failureCount: result.failureCount,
      messageIdSample: result.messageIds[0] ?? null,
    });
  } else {
    console.error("[push] delivery:failed", {
      deviceCount: result.deviceCount,
      successCount: 0,
      failureCount: result.failureCount,
      errors: result.errors,
    });
  }

  return result;
}

/**
 * Awaited delivery used by the central notification service.
 * Errors are swallowed so in-app creation never fails because of FCM.
 */
export async function schedulePushDelivery(
  payload: PushNotificationPayload
): Promise<PushDeliveryResult> {
  try {
    return await deliverPushForNotification(payload);
  } catch (error) {
    const message =
      error instanceof Error ? error.message.slice(0, 180) : "unknown";
    console.error("[push] delivery:failed", {
      code: "unhandled",
      message,
    });
    return {
      attempted: false,
      deviceCount: 0,
      successCount: 0,
      failureCount: 0,
      invalidTokensRemoved: 0,
      messageIds: [],
      skipReason: "unhandled_exception",
      errors: [{ code: "unhandled", message }],
    };
  }
}
