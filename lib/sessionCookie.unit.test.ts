import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  getSessionCookieOptions,
  SESSION_COOKIE_MAX_AGE_SECONDS,
} from "./sessionCookie";

describe("sessionCookie persistent options (Phase 4.2)", () => {
  it("uses a 30-day Max-Age (not a browser session cookie)", () => {
    assert.equal(SESSION_COOKIE_MAX_AGE_SECONDS, 60 * 60 * 24 * 30);
    const opts = getSessionCookieOptions();
    assert.equal(opts.maxAge, SESSION_COOKIE_MAX_AGE_SECONDS);
    assert.ok(opts.expires instanceof Date);
    assert.ok(opts.expires.getTime() > Date.now() + 29 * 24 * 60 * 60 * 1000);
    assert.equal(opts.httpOnly, true);
    assert.equal(opts.path, "/");
    assert.equal(opts.sameSite, "lax");
  });

  it("honors SESSION_COOKIE_SECURE override for local HTTPS/HTTP", () => {
    const prev = process.env.SESSION_COOKIE_SECURE;
    try {
      process.env.SESSION_COOKIE_SECURE = "true";
      assert.equal(getSessionCookieOptions().secure, true);
      process.env.SESSION_COOKIE_SECURE = "false";
      assert.equal(getSessionCookieOptions().secure, false);
    } finally {
      if (prev === undefined) delete process.env.SESSION_COOKIE_SECURE;
      else process.env.SESSION_COOKIE_SECURE = prev;
    }
  });
});
