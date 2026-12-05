import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  defaultDashboardForRoles,
  isSafeInternalNextPath,
  resolvePostLoginPath,
} from "./postLoginRedirect";

describe("postLoginRedirect", () => {
  it("rejects open redirects and auth loops", () => {
    assert.equal(isSafeInternalNextPath("https://evil.test"), false);
    assert.equal(isSafeInternalNextPath("//evil.test"), false);
    assert.equal(isSafeInternalNextPath("/login"), false);
    assert.equal(isSafeInternalNextPath("/"), false);
    assert.equal(isSafeInternalNextPath("/researcher/dashboard"), true);
  });

  it("prefers safe next over role default", () => {
    assert.equal(
      resolvePostLoginPath(["RESEARCHER"], "/researcher/notifications"),
      "/researcher/notifications"
    );
    assert.equal(
      resolvePostLoginPath(["ADMIN"], "https://evil.test"),
      "/admin/dashboard"
    );
    assert.equal(defaultDashboardForRoles(["RESEARCHER"]), "/researcher/dashboard");
  });
});
