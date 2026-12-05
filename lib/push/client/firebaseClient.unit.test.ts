import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { describeUnknownError } from "./diagnostics";

describe("push diagnostics sanitize", () => {
  it("redacts api keys and long token-like strings from messages", () => {
    const described = describeUnknownError(
      new Error(
        "failed AIzaSyTESTONLY_FAKE_API_KEY_XXXXXX with B" +
          "TESTONLY_FAKE_VAPID_OR_TOKEN_XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX"
      )
    );
    assert.equal(described.name, "Error");
    assert.ok(!described.message.includes("AIza"));
    assert.ok(described.message.includes("[apiKey]") || described.message.includes("[vapidOrToken]"));
  });

  it("keeps firebase error codes", () => {
    const err = Object.assign(new Error("Registration failed"), {
      name: "FirebaseError",
      code: "messaging/token-subscribe-failed",
    });
    const described = describeUnknownError(err);
    assert.equal(described.code, "messaging/token-subscribe-failed");
    assert.equal(described.name, "FirebaseError");
  });
});
