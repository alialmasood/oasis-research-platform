import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isAbortError } from "./fetchUtils";

describe("notification fetchUtils", () => {
  it("detects AbortError across error shapes", () => {
    assert.equal(isAbortError(new DOMException("aborted", "AbortError")), true);
    assert.equal(isAbortError(Object.assign(new Error("aborted"), { name: "AbortError" })), true);
    assert.equal(isAbortError({ name: "AbortError" }), true);
    assert.equal(isAbortError(new TypeError("Failed to fetch")), false);
    assert.equal(isAbortError(new Error("boom")), false);
    assert.equal(isAbortError(null), false);
  });

  it("stale request ids must ignore older failures", () => {
    let current = 0;
    let error: string | null = null;
    let items: string[] = [];

    const apply = (requestId: number, result: { ok: true; items: string[] } | { ok: false }) => {
      if (requestId !== current) return;
      if (!result.ok) {
        error = "تعذر تحميل الإشعارات";
        return;
      }
      items = result.items;
      error = null;
    };

    const first = ++current;
    const second = ++current;
    // Older aborted/failed request arrives after success
    apply(second, { ok: true, items: ["a", "b"] });
    apply(first, { ok: false });

    assert.deepEqual(items, ["a", "b"]);
    assert.equal(error, null);
  });
});
