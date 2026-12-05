import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assertSameOriginMutation } from "./http";

describe("notifications origin guard", () => {
  it("accepts trusted same-origin requests", () => {
    const request = new Request("http://localhost:3000/api/notifications/read-all", {
      method: "PATCH",
      headers: { origin: "http://localhost:3000" },
    });
    assert.equal(assertSameOriginMutation(request), null);
  });

  it("rejects foreign origins", () => {
    const request = new Request("http://localhost:3000/api/notifications/read-all", {
      method: "PATCH",
      headers: { origin: "https://evil.example" },
    });
    const response = assertSameOriginMutation(request);
    assert.ok(response);
    assert.equal(response.status, 403);
  });

  it("rejects mutating requests without Origin/Referer", () => {
    const request = new Request("http://localhost:3000/api/notifications/read-all", {
      method: "PATCH",
    });
    const response = assertSameOriginMutation(request);
    assert.ok(response);
    assert.equal(response.status, 403);
  });
});
