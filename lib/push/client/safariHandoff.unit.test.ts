import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildHttpsAppUrl,
  buildSafariSchemeUrl,
  resolveSafariHandoffPath,
} from "./safariHandoff";

describe("safariHandoff helpers", () => {
  it("preserves safe internal paths and blocks sensitive ones", () => {
    assert.equal(
      resolveSafariHandoffPath("/researcher/notifications", "?x=1"),
      "/researcher/notifications?x=1"
    );
    assert.equal(resolveSafariHandoffPath("/ios"), "/ios");
    assert.equal(resolveSafariHandoffPath("/api/push/status"), "/");
    assert.equal(resolveSafariHandoffPath("/reset-password"), "/");
    assert.equal(resolveSafariHandoffPath("//evil.test"), "/");
    assert.equal(resolveSafariHandoffPath("https://evil.test"), "/");
  });

  it("builds https and x-safari-https URLs without leaking auth", () => {
    const https = buildHttpsAppUrl("/researcher/dashboard", "https://uobresearch.edu.iq");
    assert.equal(https, "https://uobresearch.edu.iq/researcher/dashboard");
    assert.equal(
      buildSafariSchemeUrl(https),
      "x-safari-https://uobresearch.edu.iq/researcher/dashboard"
    );
    assert.ok(!https.includes("session="));
    assert.ok(!https.includes("token="));
  });
});
