/**
 * Isolated acceptance tests for proxy session bypass of the metrics-sync worker.
 * Does not hit a database or enqueue sync jobs.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NextRequest } from "next/server";
import {
  isInternalMetricsSyncWorkerRequest,
  isPublicPath,
  proxy,
} from "../../../proxy";
import { assertInternalMetricsSyncAuth } from "./sync/internalAuth";

function req(
  path: string,
  init?: ConstructorParameters<typeof NextRequest>[1]
): NextRequest {
  return new NextRequest(`http://127.0.0.1:3000${path}`, init);
}

async function jsonBody(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

describe("isInternalMetricsSyncWorkerRequest", () => {
  it("allows only exact POST /api/internal/metrics-sync", () => {
    assert.equal(
      isInternalMetricsSyncWorkerRequest("/api/internal/metrics-sync", "POST"),
      true
    );
    assert.equal(
      isInternalMetricsSyncWorkerRequest("/api/internal/metrics-sync", "post"),
      true
    );
  });

  it("rejects other methods and non-exact paths", () => {
    assert.equal(
      isInternalMetricsSyncWorkerRequest("/api/internal/metrics-sync", "GET"),
      false
    );
    assert.equal(
      isInternalMetricsSyncWorkerRequest("/api/internal/metrics-sync/", "POST"),
      false
    );
    assert.equal(
      isInternalMetricsSyncWorkerRequest("/api/internal/metrics-sync/extra", "POST"),
      false
    );
    assert.equal(
      isInternalMetricsSyncWorkerRequest("/api/internal/other", "POST"),
      false
    );
    assert.equal(
      isInternalMetricsSyncWorkerRequest("/api/internal", "POST"),
      false
    );
  });

  it("does not mark the worker path as a public path", () => {
    assert.equal(isPublicPath("/api/internal/metrics-sync"), false);
  });
});

describe("proxy session gate for metrics-sync worker", () => {
  it("lets POST /api/internal/metrics-sync through without a session cookie", () => {
    const res = proxy(req("/api/internal/metrics-sync", { method: "POST" }));
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("x-frame-options"), "DENY");
  });

  it("still requires a session for GET on the same path", async () => {
    const res = proxy(req("/api/internal/metrics-sync", { method: "GET" }));
    assert.equal(res.status, 401);
    assert.deepEqual(await jsonBody(res), { error: "Unauthorized" });
  });

  it("still requires a session for sibling and nested internal paths", async () => {
    for (const path of [
      "/api/internal/other",
      "/api/internal/metrics-sync/extra",
      "/api/researcher/research-analytics",
    ]) {
      const res = proxy(req(path, { method: "POST" }));
      assert.equal(res.status, 401, path);
      assert.deepEqual(await jsonBody(res), { error: "Unauthorized" });
    }
  });
});

describe("internalAuth acceptance (route-layer Bearer secret)", () => {
  it("returns 503 when secret is not configured", () => {
    const prev = process.env.INTERNAL_METRICS_SYNC_SECRET;
    delete process.env.INTERNAL_METRICS_SYNC_SECRET;
    try {
      const r = assertInternalMetricsSyncAuth("Bearer anything");
      assert.equal(r.ok, false);
      if (!r.ok) {
        assert.equal(r.status, 503);
        assert.match(r.error, /not configured/i);
      }
    } finally {
      if (prev) process.env.INTERNAL_METRICS_SYNC_SECRET = prev;
      else delete process.env.INTERNAL_METRICS_SYNC_SECRET;
    }
  });

  it("returns 401 without Bearer and with wrong Bearer when configured", () => {
    const prev = process.env.INTERNAL_METRICS_SYNC_SECRET;
    process.env.INTERNAL_METRICS_SYNC_SECRET = "prod-hotfix-test-secret";
    try {
      const missing = assertInternalMetricsSyncAuth(null);
      assert.equal(missing.ok, false);
      if (!missing.ok) assert.equal(missing.status, 401);

      const wrong = assertInternalMetricsSyncAuth("Bearer wrong-secret");
      assert.equal(wrong.ok, false);
      if (!wrong.ok) assert.equal(wrong.status, 401);

      const ok = assertInternalMetricsSyncAuth("Bearer prod-hotfix-test-secret");
      assert.equal(ok.ok, true);
    } finally {
      if (prev) process.env.INTERNAL_METRICS_SYNC_SECRET = prev;
      else delete process.env.INTERNAL_METRICS_SYNC_SECRET;
    }
  });
});
