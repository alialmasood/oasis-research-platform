import assert from "node:assert/strict";
import { describe, it, beforeEach, afterEach } from "node:test";
import { getPushRuntimeStatus } from "./config";

const KEYS = [
  "FIREBASE_PUSH_ENABLED",
  "FIREBASE_PUSH_REQUIRED",
  "NEXT_PUBLIC_FIREBASE_API_KEY",
  "NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN",
  "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
  "NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID",
  "NEXT_PUBLIC_FIREBASE_APP_ID",
  "NEXT_PUBLIC_FIREBASE_VAPID_KEY",
] as const;

describe("push config flags", () => {
  const previous: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const key of KEYS) {
      previous[key] = process.env[key];
      delete process.env[key];
    }
  });

  afterEach(() => {
    for (const key of KEYS) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  });

  it("defaults to disabled and non-required", () => {
    const status = getPushRuntimeStatus();
    assert.equal(status.enabled, false);
    assert.equal(status.required, false);
    assert.equal(status.gateActive, false);
  });

  it("does not activate gate without full client config", () => {
    process.env.FIREBASE_PUSH_ENABLED = "true";
    process.env.FIREBASE_PUSH_REQUIRED = "true";
    const status = getPushRuntimeStatus();
    assert.equal(status.enabled, true);
    assert.equal(status.required, true);
    assert.equal(status.configured, false);
    assert.equal(status.gateActive, false);
    assert.equal(status.misconfiguredRequired, true);
  });

  it("activates gate only when enabled+required+configured", () => {
    process.env.FIREBASE_PUSH_ENABLED = "true";
    process.env.FIREBASE_PUSH_REQUIRED = "true";
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY = "k";
    process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN = "x.firebaseapp.com";
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = "oasis-research-platform";
    process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID = "123";
    process.env.NEXT_PUBLIC_FIREBASE_APP_ID = "1:123:web:abc";
    process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY = "vapid";
    const status = getPushRuntimeStatus();
    assert.equal(status.gateActive, true);
    assert.equal(status.misconfiguredRequired, false);
  });

  it("emergency unlock via REQUIRED=false", () => {
    process.env.FIREBASE_PUSH_ENABLED = "true";
    process.env.FIREBASE_PUSH_REQUIRED = "false";
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY = "k";
    process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN = "x.firebaseapp.com";
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = "oasis-research-platform";
    process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID = "123";
    process.env.NEXT_PUBLIC_FIREBASE_APP_ID = "1:123:web:abc";
    process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY = "vapid";
    assert.equal(getPushRuntimeStatus().gateActive, false);
  });
});
