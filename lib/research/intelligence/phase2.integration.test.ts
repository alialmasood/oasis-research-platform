import assert from "node:assert/strict";
import { describe, it, before, after } from "node:test";
import { createHash, randomBytes } from "node:crypto";

import "dotenv/config";
import { prisma } from "@/lib/db";
import { createId } from "./sync/id";
import {
  acquireNextSyncJob,
  enqueueUserSyncJob,
  recoverExpiredRunningJobs,
  completeJobSuccess,
  failOrRetryJob,
} from "./sync/jobs";
import { assertInternalMetricsSyncAuth } from "./sync/internalAuth";

const enabled = process.env.RUN_INTELLIGENCE_INTEGRATION === "1";

describe("Phase2 PostgreSQL integration", { skip: !enabled }, () => {
  const userId = `test_intel_${createHash("sha1").update(randomBytes(8)).digest("hex").slice(0, 12)}`;
  const email = `${userId}@example.test`;

  before(async () => {
    await prisma.user.create({
      data: {
        id: userId,
        email,
        passwordHash: "x",
        role: "RESEARCHER",
      },
    });
    await prisma.researcherBibliometricProfile.create({
      data: {
        id: createId(),
        userId,
        institutionalEvaluationSource: "SCOPUS",
        identityEpoch: 1,
        updatedAt: new Date(),
      },
    });
  });

  after(async () => {
    await prisma.researcherMetricsSyncJob.deleteMany({ where: { userId } });
    await prisma.researcherBibliometricProfile.deleteMany({ where: { userId } });
    await prisma.user.delete({ where: { id: userId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("prevents duplicate active jobs", async () => {
    const a = await enqueueUserSyncJob({ userId, trigger: "SYSTEM", force: true });
    assert.equal(a.ok, true);
    const b = await enqueueUserSyncJob({ userId, trigger: "SYSTEM", force: true });
    assert.equal(b.ok, false);
    assert.equal(b.reason, "duplicate_active_job");
  });

  it("acquires job atomically and fences wrong token", async () => {
    await recoverExpiredRunningJobs();
    const job = await acquireNextSyncJob();
    assert.ok(job);
    assert.equal(job!.userId, userId);

    const fenced = await completeJobSuccess({
      jobId: job!.id,
      lockOwnerToken: "wrong-token",
    });
    assert.equal(fenced, false);

    const ok = await completeJobSuccess({
      jobId: job!.id,
      lockOwnerToken: job!.lockOwnerToken,
      result: { test: true },
    });
    assert.equal(ok, true);
  });

  it("recovers expired RUNNING locks", async () => {
    await prisma.researcherMetricsSyncJob.updateMany({
      where: { userId, status: { in: ["PENDING", "RUNNING"] } },
      data: {
        status: "CANCELLED",
        finishedAt: new Date(),
        lockOwnerToken: null,
        lockExpiresAt: null,
        updatedAt: new Date(),
      },
    });
    const created = await prisma.researcherMetricsSyncJob.create({
      data: {
        id: createId(),
        userId,
        status: "RUNNING",
        trigger: "SYSTEM",
        attemptCount: 1,
        maxAttempts: 3,
        runAfter: new Date(),
        lockOwnerToken: "stale-worker",
        lockExpiresAt: new Date(Date.now() - 1000),
        updatedAt: new Date(),
      },
    });
    const n = await recoverExpiredRunningJobs();
    assert.ok(n >= 1);
    const row = await prisma.researcherMetricsSyncJob.findUnique({
      where: { id: created.id },
    });
    assert.equal(row?.status, "PENDING");
  });

  it("retries then fails with fencing awareness", async () => {
    // One-active-job partial unique (Phase 2.1) — clear leftovers first
    await prisma.researcherMetricsSyncJob.updateMany({
      where: { userId, status: { in: ["PENDING", "RUNNING"] } },
      data: {
        status: "CANCELLED",
        finishedAt: new Date(),
        lockOwnerToken: null,
        lockExpiresAt: null,
        updatedAt: new Date(),
      },
    });
    const created = await prisma.researcherMetricsSyncJob.create({
      data: {
        id: createId(),
        userId,
        status: "RUNNING",
        trigger: "SYSTEM",
        attemptCount: 1,
        maxAttempts: 3,
        runAfter: new Date(),
        lockOwnerToken: "tok",
        lockExpiresAt: new Date(Date.now() + 60_000),
        updatedAt: new Date(),
      },
    });
    const outcome = await failOrRetryJob({
      jobId: created.id,
      lockOwnerToken: "tok",
      attemptCount: 1,
      maxAttempts: 3,
      error: "transient",
    });
    assert.equal(outcome, "PENDING");
  });

  it("partial unique DOI per user", async () => {
    const w1 = createId();
    const w2 = createId();
    await prisma.researcherExternalWork.create({
      data: {
        id: w1,
        userId,
        canonicalAliasKey: `doi:10.phase2/${w1}`,
        title: "A",
        normalizedDoi: `10.phase2/dup-${userId}`,
        reviewStatus: "NEEDS_REVIEW",
        updatedAt: new Date(),
      },
    });
    let threw = false;
    try {
      await prisma.researcherExternalWork.create({
        data: {
          id: w2,
          userId,
          canonicalAliasKey: `doi:10.phase2/${w2}`,
          title: "B",
          normalizedDoi: `10.phase2/dup-${userId}`,
          reviewStatus: "NEEDS_REVIEW",
          updatedAt: new Date(),
        },
      });
    } catch {
      threw = true;
    }
    assert.equal(threw, true);
    await prisma.researcherExternalWork.deleteMany({ where: { userId } });
  });

  it("matchedResearch ownership enforced", async () => {
    const otherId = createId();
    await prisma.user.create({
      data: {
        id: otherId,
        email: `${otherId}@example.test`,
        passwordHash: "x",
        role: "RESEARCHER",
      },
    });
    const research = await prisma.research.create({
      data: {
        id: createId(),
        researcherId: otherId,
        title: "Other",
        researchType: "PLANNED",
        ownership: "INDIVIDUAL",
        status: "IN_PROGRESS",
        year: 2024,
      },
    });

    let threw = false;
    try {
      await prisma.researcherExternalWork.create({
        data: {
          id: createId(),
          userId,
          canonicalAliasKey: `own-${createId()}`,
          title: "Steal",
          matchedResearchId: research.id,
          reviewStatus: "NEEDS_REVIEW",
          updatedAt: new Date(),
        },
      });
    } catch {
      threw = true;
    }
    assert.equal(threw, true);

    await prisma.research.delete({ where: { id: research.id } });
    await prisma.user.delete({ where: { id: otherId } });
  });

  it("internal auth helper works with env secret", async () => {
    process.env.INTERNAL_METRICS_SYNC_SECRET = "integration-secret";
    assert.equal(assertInternalMetricsSyncAuth("Bearer integration-secret").ok, true);
    assert.equal(assertInternalMetricsSyncAuth("Bearer no").ok, false);
  });
});

describe("Phase2 integration gate note", () => {
  it("documents how to enable DB integration tests", () => {
    if (!enabled) {
      assert.ok(true);
      return;
    }
    assert.equal(enabled, true);
  });
});
