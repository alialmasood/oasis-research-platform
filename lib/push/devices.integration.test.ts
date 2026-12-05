import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createHash, randomBytes } from "node:crypto";
import "dotenv/config";
import { prisma } from "@/lib/db";
import {
  isDeviceRegisteredForUser,
  registerPushDevice,
  unregisterPushDevice,
} from "./devices";
import { PushError } from "./errors";

function assertLocalDatabaseUrl() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL missing");
  const parsed = new URL(url);
  const local =
    ["localhost", "127.0.0.1", "::1"].includes(parsed.hostname) &&
    (!parsed.port || parsed.port === "5443");
  if (!local) {
    throw new Error("Refusing push device tests against non-local database");
  }
}

const RUN_ID = randomBytes(4).toString("hex");
let userId = "";

describe("push devices integration", () => {
  before(async () => {
    assertLocalDatabaseUrl();
    process.env.FIREBASE_PUSH_ENABLED = "true";
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY = "test-key";
    process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN = "test.firebaseapp.com";
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = "oasis-research-platform";
    process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID = "1";
    process.env.NEXT_PUBLIC_FIREBASE_APP_ID = "1:1:web:test";
    process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY = "test-vapid";

    const email = `push-device-${RUN_ID}@example.invalid`;
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash: createHash("sha256").update(email).digest("hex"),
        fullNameAr: "مستخدم اختبار دفع",
        role: "RESEARCHER",
        isActive: true,
      },
      select: { id: true },
    });
    userId = user.id;
  });

  after(async () => {
    if (userId) {
      await prisma.pushDevice.deleteMany({ where: { userId } });
      await prisma.user.delete({ where: { id: userId } }).catch(() => undefined);
    }
  });

  it("registers, verifies, and unregisters a device token", async () => {
    const deviceId = `device-${RUN_ID}`;
    const token = `fcm-token-${RUN_ID}`;

    const registered = await registerPushDevice({
      userId,
      deviceId,
      fcmToken: token,
      platform: "desktop",
    });
    assert.equal(registered.deviceId, deviceId);
    assert.equal(registered.isActive, true);

    assert.equal(
      await isDeviceRegisteredForUser({ userId, deviceId }),
      true
    );

    // Same device, new token — update in place
    const updated = await registerPushDevice({
      userId,
      deviceId,
      fcmToken: `${token}-v2`,
      platform: "desktop",
    });
    assert.equal(updated.deviceId, deviceId);

    const removed = await unregisterPushDevice({ userId, deviceId });
    assert.equal(removed.removed, 1);
    assert.equal(
      await isDeviceRegisteredForUser({ userId, deviceId }),
      false
    );
  });

  it("rejects invalid device ids", async () => {
    await assert.rejects(
      () =>
        registerPushDevice({
          userId,
          deviceId: "bad id with spaces",
          fcmToken: "token",
        }),
      (err: unknown) => err instanceof PushError && err.code === "VALIDATION"
    );
  });
});
