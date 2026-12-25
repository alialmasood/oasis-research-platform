import assert from "node:assert/strict";
import { it } from "node:test";
import { getSessionSecretText } from "./sessionSecret";

it("rejects a missing or sample secret in production only", () => {
  for (const NEXTAUTH_SECRET of [undefined, "", "change-me-in-production"]) {
    assert.throws(() => getSessionSecretText({ NODE_ENV: "production", NEXTAUTH_SECRET }));
    assert.ok(getSessionSecretText({ NODE_ENV: "development", NEXTAUTH_SECRET }));
  }
  assert.equal(
    getSessionSecretText({ NODE_ENV: "production", NEXTAUTH_SECRET: "a-real-secret" }),
    "a-real-secret"
  );
});
