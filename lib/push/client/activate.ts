"use client";

import { getOrCreatePushDeviceId } from "./deviceId";
import { detectPushSupport } from "./support";
import { obtainFcmToken } from "./firebaseClient";

export type ActivationOutcome =
  | { ok: true; deviceId: string }
  | {
      ok: false;
      reason:
        | "unsupported"
        | "ios_requires_pwa"
        | "ios_open_in_safari"
        | "ios_unsupported"
        | "permission_denied"
        | "permission_blocked"
        | "token_failed"
        | "register_failed"
        | "verify_failed";
      message: string;
    };

async function registerOnServer(args: {
  deviceId: string;
  fcmToken: string;
  platform: string;
}) {
  const res = await fetch("/api/push/register", {
    method: "POST",
    credentials: "include",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      deviceId: args.deviceId,
      fcmToken: args.fcmToken,
      platform: args.platform,
      userAgent: typeof navigator !== "undefined" ? navigator.userAgent : null,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      typeof data?.error === "string" && data.error !== "Forbidden"
        ? data.error
        : "فشل تسجيل الجهاز على الخادم"
    );
  }
}

async function verifyServerRegistration(deviceId: string): Promise<boolean> {
  const res = await fetch(
    `/api/push/status?deviceId=${encodeURIComponent(deviceId)}`,
    { credentials: "include", cache: "no-store" }
  );
  if (!res.ok) return false;
  const data = await res.json().catch(() => ({}));
  return Boolean(data?.deviceRegistered);
}

/**
 * User-gesture entry point for mandatory activation.
 * Never auto-triggers browser permission prompts.
 */
export async function activatePushNotifications(): Promise<ActivationOutcome> {
  const support = detectPushSupport();
  if (support.kind === "unsupported") {
    return {
      ok: false,
      reason: "unsupported",
      message:
        "متصفحك لا يدعم إشعارات الويب. استخدم Chrome أو Edge أو Firefox على سطح المكتب/أندرويد، أو تطبيق الشاشة الرئيسية على آيفون المدعوم.",
    };
  }
  if (support.kind === "ios_open_in_safari") {
    return {
      ok: false,
      reason: "ios_open_in_safari",
      message:
        "افتح المنصة في Safari ثم أضفها إلى الشاشة الرئيسية قبل تفعيل الإشعارات.",
    };
  }
  if (support.kind === "ios_requires_pwa") {
    return {
      ok: false,
      reason: "ios_requires_pwa",
      message:
        "على iPhone/iPad يجب إضافة المنصة إلى الشاشة الرئيسية ثم فتحها من الأيقونة قبل تفعيل الإشعارات.",
    };
  }
  if (support.kind === "ios_unsupported") {
    return {
      ok: false,
      reason: "ios_unsupported",
      message:
        "بيئة التطبيق الحالية لا توفر واجهات الإشعارات المطلوبة. قد تحتاج إلى iOS/iPadOS 16.4 أو أحدث مع فتح المنصة من الشاشة الرئيسية.",
    };
  }

  if (support.permission === "denied") {
    return {
      ok: false,
      reason: "permission_blocked",
      message: support.isAppleDevice
        ? "تم حظر الإشعارات. من إعدادات الجهاز: الإشعارات ← واحة الباحث ← السماح، ثم أعد التحقق."
        : "تم حظر الإشعارات على هذا الجهاز. يرجى السماح بالإشعارات من إعدادات المتصفح، ثم الضغط على إعادة التحقق للمتابعة.",
    };
  }

  let permission: NotificationPermission | "unsupported" = support.permission;
  if (permission !== "granted" && permission !== "unsupported") {
    permission = await Notification.requestPermission();
  }
  if (permission !== "granted") {
    return {
      ok: false,
      reason: "permission_denied",
      message: support.isAppleDevice
        ? "تم حظر الإشعارات. من إعدادات الجهاز: الإشعارات ← واحة الباحث ← السماح، ثم أعد التحقق."
        : "تم حظر الإشعارات على هذا الجهاز. يرجى السماح بالإشعارات من إعدادات المتصفح، ثم الضغط على إعادة التحقق للمتابعة.",
    };
  }

  const deviceId = getOrCreatePushDeviceId();

  let fcmToken: string;
  try {
    fcmToken = await obtainFcmToken();
  } catch (error) {
    const message =
      error instanceof Error && error.message.trim()
        ? error.message
        : "تعذر إنشاء رمز الإشعارات حاليًا. تحقق من الاتصال ثم أعد المحاولة.";
    return {
      ok: false,
      reason: "token_failed",
      message,
    };
  }

  try {
    await registerOnServer({
      deviceId,
      fcmToken,
      platform: support.platform,
    });
  } catch (error) {
    return {
      ok: false,
      reason: "register_failed",
      message:
        error instanceof Error
          ? error.message
          : "فشل تسجيل الجهاز. أعد المحاولة بعد قليل.",
    };
  }

  const verified = await verifyServerRegistration(deviceId);
  if (!verified) {
    return {
      ok: false,
      reason: "verify_failed",
      message: "لم يتم تأكيد تسجيل الجهاز على الخادم. أعد المحاولة.",
    };
  }

  return { ok: true, deviceId };
}

/** يحدّث رمز الجهاز على الخادم عندما يكون الإذن ممنوحاً مسبقاً، بلا طلب إذن جديد. */
export async function syncPushRegistration(): Promise<boolean> {
  const support = detectPushSupport();
  if (support.kind !== "supported" || support.permission !== "granted") {
    return false;
  }

  try {
    const deviceId = getOrCreatePushDeviceId();
    const fcmToken = await obtainFcmToken();
    await registerOnServer({
      deviceId,
      fcmToken,
      platform: support.platform,
    });
    return verifyServerRegistration(deviceId);
  } catch {
    return false;
  }
}

export async function recheckPushActivation(): Promise<{
  needsActivation: boolean;
  deviceRegistered: boolean;
  gateActive: boolean;
  misconfiguredRequired: boolean;
  permission: NotificationPermission | "unsupported";
}> {
  const support = detectPushSupport();
  const deviceId = getOrCreatePushDeviceId();
  const res = await fetch(
    `/api/push/status?deviceId=${encodeURIComponent(deviceId)}`,
    { credentials: "include", cache: "no-store" }
  );
  if (!res.ok) {
    return {
      needsActivation: true,
      deviceRegistered: false,
      gateActive: true,
      misconfiguredRequired: false,
      permission: support.permission,
    };
  }
  const data = await res.json();
  return {
    needsActivation: Boolean(data.needsActivation),
    deviceRegistered: Boolean(data.deviceRegistered),
    gateActive: Boolean(data.gateActive),
    misconfiguredRequired: Boolean(data.misconfiguredRequired),
    permission: support.permission,
  };
}

export async function unregisterCurrentPushDevice(): Promise<void> {
  const deviceId = getOrCreatePushDeviceId();
  await fetch("/api/push/unregister", {
    method: "POST",
    credentials: "include",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ deviceId }),
  }).catch(() => undefined);
}
