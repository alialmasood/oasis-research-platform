import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { deliverPushForNotification } from "./send";

describe("push send readiness", () => {
  const previousEnabled = process.env.FIREBASE_PUSH_ENABLED;

  afterEach(() => {
    if (previousEnabled === undefined) delete process.env.FIREBASE_PUSH_ENABLED;
    else process.env.FIREBASE_PUSH_ENABLED = previousEnabled;
  });

  it("no-ops when FIREBASE_PUSH_ENABLED is false", async () => {
    process.env.FIREBASE_PUSH_ENABLED = "false";
    const result = await deliverPushForNotification({
      notificationId: "n1",
      userId: "u1",
      title: "test",
      body: "body",
      link: "/researcher/notifications",
      type: "SYSTEM",
    });
    assert.equal(result.attempted, false);
    assert.equal(result.deviceCount, 0);
    assert.equal(result.skipReason, "FIREBASE_PUSH_ENABLED=false");
  });
});
