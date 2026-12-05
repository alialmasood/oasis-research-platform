import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { PushError } from "./errors";
import {
  isFirebaseClientConfigured,
  isFirebasePushEnabled,
} from "./config";

const DEVICE_ID_MAX = 80;
const TOKEN_MAX = 4096;
const PLATFORM_MAX = 40;

export type RegisterPushDeviceInput = {
  userId: string;
  deviceId: string;
  fcmToken: string;
  userAgent?: string | null;
  platform?: string | null;
};

export type PushDevicePublic = {
  id: string;
  deviceId: string;
  platform: string | null;
  isActive: boolean;
  lastSeenAt: string;
  createdAt: string;
};

function normalizeDeviceId(deviceId: string): string {
  const value = deviceId.trim();
  if (!value || value.length > DEVICE_ID_MAX) {
    throw new PushError("VALIDATION", "معرّف الجهاز غير صالح");
  }
  if (!/^[A-Za-z0-9._:-]+$/.test(value)) {
    throw new PushError("VALIDATION", "معرّف الجهاز غير صالح");
  }
  return value;
}

function normalizeToken(token: string): string {
  const value = token.trim();
  if (!value || value.length > TOKEN_MAX) {
    throw new PushError("VALIDATION", "رمز الإشعارات غير صالح");
  }
  return value;
}

function assertPushRegistrationAllowed() {
  if (!isFirebasePushEnabled()) {
    throw new PushError("DISABLED", "تسجيل إشعارات الدفع غير مفعّل حاليًا");
  }
  if (!isFirebaseClientConfigured()) {
    throw new PushError(
      "MISCONFIGURED",
      "إعدادات Firebase غير مكتملة على الخادم"
    );
  }
}

function mapDevice(row: {
  id: string;
  deviceId: string;
  platform: string | null;
  isActive: boolean;
  lastSeenAt: Date;
  createdAt: Date;
}): PushDevicePublic {
  return {
    id: row.id,
    deviceId: row.deviceId,
    platform: row.platform,
    isActive: row.isActive,
    lastSeenAt: row.lastSeenAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}

export async function isDeviceRegisteredForUser(args: {
  userId: string;
  deviceId: string;
}): Promise<boolean> {
  const deviceId = normalizeDeviceId(args.deviceId);
  const row = await prisma.pushDevice.findUnique({
    where: {
      userId_deviceId: {
        userId: args.userId,
        deviceId,
      },
    },
    select: { isActive: true, fcmToken: true },
  });
  return Boolean(row?.isActive && row.fcmToken);
}

export async function registerPushDevice(
  input: RegisterPushDeviceInput
): Promise<PushDevicePublic> {
  assertPushRegistrationAllowed();

  const deviceId = normalizeDeviceId(input.deviceId);
  const fcmToken = normalizeToken(input.fcmToken);
  const platform = input.platform?.trim().slice(0, PLATFORM_MAX) || null;
  const userAgent = input.userAgent?.trim().slice(0, 500) || null;
  const now = new Date();

  try {
    // Token may already belong to another account/device — reassign safely.
    const existingByToken = await prisma.pushDevice.findUnique({
      where: { fcmToken },
      select: { id: true, userId: true, deviceId: true },
    });

    if (existingByToken && existingByToken.userId !== input.userId) {
      await prisma.pushDevice.delete({ where: { id: existingByToken.id } });
    } else if (
      existingByToken &&
      existingByToken.deviceId !== deviceId
    ) {
      await prisma.pushDevice.delete({ where: { id: existingByToken.id } });
    }

    const upserted = await prisma.pushDevice.upsert({
      where: {
        userId_deviceId: {
          userId: input.userId,
          deviceId,
        },
      },
      create: {
        userId: input.userId,
        deviceId,
        fcmToken,
        platform,
        userAgent,
        isActive: true,
        lastSeenAt: now,
      },
      update: {
        fcmToken,
        platform,
        userAgent,
        isActive: true,
        lastSeenAt: now,
      },
    });

    return mapDevice(upserted);
  } catch (error) {
    if (error instanceof PushError) throw error;
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new PushError(
        "VALIDATION",
        "تعارض في تسجيل الجهاز، أعد المحاولة"
      );
    }
    throw error;
  }
}

export async function unregisterPushDevice(args: {
  userId: string;
  deviceId?: string | null;
  fcmToken?: string | null;
}): Promise<{ removed: number }> {
  const deviceId = args.deviceId?.trim()
    ? normalizeDeviceId(args.deviceId)
    : null;
  const fcmToken = args.fcmToken?.trim()
    ? normalizeToken(args.fcmToken)
    : null;

  if (!deviceId && !fcmToken) {
    throw new PushError("VALIDATION", "يجب تحديد الجهاز أو الرمز");
  }

  const result = await prisma.pushDevice.deleteMany({
    where: {
      userId: args.userId,
      OR: [
        ...(deviceId ? [{ deviceId }] : []),
        ...(fcmToken ? [{ fcmToken }] : []),
      ],
    },
  });

  return { removed: result.count };
}

export async function unregisterAllPushDevicesForUser(
  userId: string
): Promise<{ removed: number }> {
  const result = await prisma.pushDevice.deleteMany({ where: { userId } });
  return { removed: result.count };
}

export async function deactivateInvalidToken(fcmToken: string): Promise<void> {
  const token = fcmToken.trim();
  if (!token) return;
  await prisma.pushDevice.updateMany({
    where: { fcmToken: token },
    data: { isActive: false },
  });
}
