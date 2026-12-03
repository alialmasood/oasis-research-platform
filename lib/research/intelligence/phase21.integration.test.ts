import assert from "node:assert/strict";
import { describe, it, before, after } from "node:test";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import pg from "pg";

import "dotenv/config";
import { prisma } from "@/lib/db";
import { createId } from "./sync/id";
import {
  RESEARCH_METRICS_SYNC_ADVISORY_LOCK,
  acquireNextSyncJob,
  completeJobSuccess,
  enqueueUserSyncJob,
  parkJobForResume,
  recoverExpiredRunningJobs,
  renewJobLock,
} from "./sync/jobs";
import { titleYearFingerprint } from "./aliases";

const enabled = process.env.RUN_INTELLIGENCE_INTEGRATION === "1";
const { Client } = pg;

describe("Phase21 PostgreSQL integration", { skip: !enabled }, () => {
  const suffix = createHash("sha1")
    .update(randomBytes(8))
    .digest("hex")
    .slice(0, 10);
  const users: string[] = [];

  async function makeUser(tag: string) {
    const userId = `p21_${tag}_${suffix}`;
    users.push(userId);
    await prisma.user.create({
      data: {
        id: userId,
        email: `${userId}@example.test`,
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
    return userId;
  }

  before(async () => {
    process.env.RESEARCH_METRICS_GLOBAL_CONCURRENCY = "2";
  });

  after(async () => {
    for (const userId of users) {
      await prisma.researcherWorkIdentityAlias.deleteMany({ where: { userId } });
      await prisma.researcherExternalWorkSource.deleteMany({ where: { userId } });
      await prisma.researcherWorkDecision.deleteMany({
        where: { work: { userId } },
      }).catch(() => undefined);
      await prisma.researcherExternalWork.deleteMany({ where: { userId } });
      await prisma.researcherMetricsSyncJob.deleteMany({ where: { userId } });
      await prisma.researcherBibliometricProfile.deleteMany({ where: { userId } });
      await prisma.user.delete({ where: { id: userId } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it("20 concurrent acquires respect Global Concurrency=2 and never double-claim", async () => {
    const createdUsers: string[] = [];
    for (let i = 0; i < 20; i += 1) {
      createdUsers.push(await makeUser(`c${i}`));
    }
    for (const userId of createdUsers) {
      const enq = await enqueueUserSyncJob({
        userId,
        trigger: "SYSTEM",
        force: true,
      });
      assert.equal(enq.ok, true, `enqueue failed for ${userId}: ${enq.reason}`);
    }

    const results = await Promise.all(
      Array.from({ length: 20 }, () => acquireNextSyncJob(randomUUID()))
    );
    const acquired = results.filter((r) => r != null);
    assert.equal(
      acquired.length,
      2,
      `expected exactly 2 RUNNING under global=2, got ${acquired.length}`
    );

    const ids = acquired.map((j) => j!.id);
    assert.equal(new Set(ids).size, ids.length, "same job claimed twice");

    const running = await prisma.researcherMetricsSyncJob.count({
      where: {
        userId: { in: createdUsers },
        status: "RUNNING",
        lockExpiresAt: { gt: new Date() },
      },
    });
    assert.equal(running, 2);

    // Complete claimed jobs
    for (const job of acquired) {
      const ok = await completeJobSuccess({
        jobId: job!.id,
        lockOwnerToken: job!.lockOwnerToken,
        result: { phase21: "concurrency" },
      });
      assert.equal(ok, true);
    }
    // Drain leftover PENDING so later tests are not polluted
    await prisma.researcherMetricsSyncJob.updateMany({
      where: {
        userId: { in: createdUsers },
        status: { in: ["PENDING", "RUNNING"] },
      },
      data: {
        status: "CANCELLED",
        finishedAt: new Date(),
        lockOwnerToken: null,
        lockExpiresAt: null,
        updatedAt: new Date(),
      },
    });
  });

  it("independent PostgreSQL clients serialize via advisory lock", async () => {
    const databaseUrl = process.env.DATABASE_URL;
    assert.ok(databaseUrl, "DATABASE_URL required");

    const userA = await makeUser("adv_a");
    const userB = await makeUser("adv_b");
    const userC = await makeUser("adv_c");
    for (const userId of [userA, userB, userC]) {
      await enqueueUserSyncJob({ userId, trigger: "SYSTEM", force: true });
    }

    const clients = await Promise.all(
      [0, 1, 2, 3, 4].map(async () => {
        const c = new Client({ connectionString: databaseUrl });
        await c.connect();
        return c;
      })
    );

    try {
      const lockKey = RESEARCH_METRICS_SYNC_ADVISORY_LOCK;
      const claimSql = `
        BEGIN;
        SELECT pg_advisory_xact_lock($1);
        WITH running AS (
          SELECT COUNT(*)::int AS c
          FROM researcher_metrics_sync_jobs
          WHERE status = 'RUNNING'
            AND lock_expires_at IS NOT NULL
            AND lock_expires_at > NOW()
            AND user_id LIKE $2
        ),
        candidate AS (
          SELECT j.id
          FROM researcher_metrics_sync_jobs j
          WHERE j.status = 'PENDING'
            AND j.user_id LIKE $2
            AND (SELECT c FROM running) < 2
          ORDER BY j.created_at ASC
          FOR UPDATE OF j SKIP LOCKED
          LIMIT 1
        )
        UPDATE researcher_metrics_sync_jobs j
        SET
          status = 'RUNNING',
          locked_at = NOW(),
          lock_owner_token = $3,
          lock_expires_at = NOW() + interval '2 minutes',
          attempt_count = j.attempt_count + 1,
          updated_at = NOW()
        FROM candidate
        WHERE j.id = candidate.id
        RETURNING j.id, j.user_id;
      `;

      const pattern = `p21_adv_%_${suffix}`.replace(/%_%/, "%");
      // user ids are p21_adv_a_<suffix> etc — use prefix
      const like = `p21_adv_%_${suffix}`;

      const claims = await Promise.all(
        clients.map(async (c, idx) => {
          const token = `client-${idx}-${randomUUID()}`;
          // pg Client doesn't support multi-statement with params easily via one query;
          // use transactional API
          await c.query("BEGIN");
          try {
            await c.query("SELECT pg_advisory_xact_lock($1)", [lockKey]);
            const running = await c.query<{ c: number }>(
              `SELECT COUNT(*)::int AS c
               FROM researcher_metrics_sync_jobs
               WHERE status = 'RUNNING'
                 AND lock_expires_at IS NOT NULL
                 AND lock_expires_at > NOW()
                 AND user_id LIKE $1`,
              [like]
            );
            if ((running.rows[0]?.c ?? 0) >= 2) {
              await c.query("COMMIT");
              return null;
            }
            const cand = await c.query<{ id: string }>(
              `SELECT j.id
               FROM researcher_metrics_sync_jobs j
               WHERE j.status = 'PENDING'
                 AND j.user_id LIKE $1
                 AND (SELECT COUNT(*)::int FROM researcher_metrics_sync_jobs r
                      WHERE r.status = 'RUNNING'
                        AND r.lock_expires_at IS NOT NULL
                        AND r.lock_expires_at > NOW()
                        AND r.user_id LIKE $1) < 2
               ORDER BY j.created_at ASC
               FOR UPDATE OF j SKIP LOCKED
               LIMIT 1`,
              [like]
            );
            if (!cand.rows[0]) {
              await c.query("COMMIT");
              return null;
            }
            const upd = await c.query<{ id: string; user_id: string }>(
              `UPDATE researcher_metrics_sync_jobs
               SET status = 'RUNNING',
                   locked_at = NOW(),
                   lock_owner_token = $2,
                   lock_expires_at = NOW() + interval '2 minutes',
                   attempt_count = attempt_count + 1,
                   updated_at = NOW()
               WHERE id = $1
               RETURNING id, user_id`,
              [cand.rows[0].id, token]
            );
            await c.query("COMMIT");
            return upd.rows[0] ?? null;
          } catch (err) {
            await c.query("ROLLBACK").catch(() => undefined);
            throw err;
          }
        })
      );

      void claimSql;
      void pattern;
      const won = claims.filter(Boolean);
      assert.ok(won.length <= 2, `advisory path claimed ${won.length} > 2`);
      assert.equal(new Set(won.map((w) => w!.id)).size, won.length);

      // cleanup all active jobs for these users (RUNNING + leftover PENDING)
      await prisma.researcherMetricsSyncJob.updateMany({
        where: {
          userId: { in: [userA, userB, userC] },
          status: { in: ["RUNNING", "PENDING"] },
        },
        data: {
          status: "SUCCEEDED",
          lockOwnerToken: null,
          lockExpiresAt: null,
          finishedAt: new Date(),
          updatedAt: new Date(),
        },
      });
    } finally {
      await Promise.all(clients.map((c) => c.end().catch(() => undefined)));
    }
  });

  it("expired lock cannot renew or commit after recovery", async () => {
    const userId = await makeUser("fence");
    const job = await prisma.researcherMetricsSyncJob.create({
      data: {
        id: createId(),
        userId,
        status: "RUNNING",
        trigger: "SYSTEM",
        attemptCount: 1,
        maxAttempts: 3,
        runAfter: new Date(),
        lockOwnerToken: "old-worker",
        lockExpiresAt: new Date(Date.now() - 5_000),
        updatedAt: new Date(),
      },
    });

    const renewed = await renewJobLock({
      jobId: job.id,
      lockOwnerToken: "old-worker",
    });
    assert.equal(renewed, false);

    const committed = await completeJobSuccess({
      jobId: job.id,
      lockOwnerToken: "old-worker",
    });
    assert.equal(committed, false);

    const recovered = await recoverExpiredRunningJobs();
    assert.ok(recovered >= 1);

    const row = await prisma.researcherMetricsSyncJob.findUnique({
      where: { id: job.id },
    });
    assert.equal(row?.status, "PENDING");
  });

  it("park for resume preserves checkpoint without burning attempt", async () => {
    const userId = await makeUser("park");
    // Isolate from leftover PENDING jobs belonging to earlier cases
    await prisma.researcherMetricsSyncJob.updateMany({
      where: {
        userId: { in: users.filter((u) => u !== userId) },
        status: { in: ["PENDING", "RUNNING"] },
      },
      data: {
        status: "CANCELLED",
        finishedAt: new Date(),
        lockOwnerToken: null,
        lockExpiresAt: null,
        updatedAt: new Date(),
      },
    });
    await enqueueUserSyncJob({ userId, trigger: "SYSTEM", force: true });
    const job = await acquireNextSyncJob();
    assert.ok(job);
    assert.equal(job!.userId, userId);
    const attemptsBefore = job!.attemptCount;

    const parked = await parkJobForResume({
      jobId: job!.id,
      lockOwnerToken: job!.lockOwnerToken,
      checkpoint: {
        completedSources: ["ORCID", "OPENALEX"],
        finalizeDone: false,
        identityEpoch: 1,
        parkCount: 1,
        parkReason: "worker_time_budget",
      },
    });
    assert.equal(parked, true);

    const again = await acquireNextSyncJob();
    assert.ok(again);
    assert.equal(again!.id, job!.id);
    assert.equal(again!.attemptCount, attemptsBefore, "resume must not burn attempts");
    const payload = again!.payload as { completedSources?: string[]; resume?: boolean };
    assert.deepEqual(payload.completedSources, ["ORCID", "OPENALEX"]);

    await completeJobSuccess({
      jobId: again!.id,
      lockOwnerToken: again!.lockOwnerToken,
    });
  });

  it("allows two distinct works sharing TITLE_YEAR_FP", async () => {
    const userId = await makeUser("fpdup");
    const fp = titleYearFingerprint("Identical Title Year Case", 2019);
    const w1 = createId();
    const w2 = createId();
    await prisma.researcherExternalWork.createMany({
      data: [
        {
          id: w1,
          userId,
          canonicalAliasKey: `fp:${fp}:a`,
          title: "Identical Title Year Case",
          year: 2019,
          reviewStatus: "NEEDS_REVIEW",
          updatedAt: new Date(),
        },
        {
          id: w2,
          userId,
          canonicalAliasKey: `fp:${fp}:b`,
          title: "Identical Title Year Case",
          year: 2019,
          reviewStatus: "NEEDS_REVIEW",
          updatedAt: new Date(),
        },
      ],
    });
    await prisma.researcherWorkIdentityAlias.create({
      data: {
        id: createId(),
        userId,
        workId: w1,
        kind: "TITLE_YEAR_FP",
        value: fp,
      },
    });
    await prisma.researcherWorkIdentityAlias.create({
      data: {
        id: createId(),
        userId,
        workId: w2,
        kind: "TITLE_YEAR_FP",
        value: fp,
      },
    });
    const count = await prisma.researcherWorkIdentityAlias.count({
      where: { userId, kind: "TITLE_YEAR_FP", value: fp },
    });
    assert.equal(count, 2);
  });

  it("strong DOI alias remains unique per user", async () => {
    const userId = await makeUser("doiuniq");
    const w1 = createId();
    const w2 = createId();
    await prisma.researcherExternalWork.create({
      data: {
        id: w1,
        userId,
        canonicalAliasKey: `doi:x-${w1}`,
        title: "A",
        reviewStatus: "NEEDS_REVIEW",
        updatedAt: new Date(),
      },
    });
    await prisma.researcherExternalWork.create({
      data: {
        id: w2,
        userId,
        canonicalAliasKey: `doi:x-${w2}`,
        title: "B",
        reviewStatus: "NEEDS_REVIEW",
        updatedAt: new Date(),
      },
    });
    await prisma.researcherWorkIdentityAlias.create({
      data: {
        id: createId(),
        userId,
        workId: w1,
        kind: "DOI",
        value: `10.phase21/${suffix}`,
      },
    });
    let threw = false;
    try {
      await prisma.researcherWorkIdentityAlias.create({
        data: {
          id: createId(),
          userId,
          workId: w2,
          kind: "DOI",
          value: `10.phase21/${suffix}`,
        },
      });
    } catch {
      threw = true;
    }
    assert.equal(threw, true);
  });

  it("one active job per user enforced at DB", async () => {
    const userId = await makeUser("onejob");
    await prisma.researcherMetricsSyncJob.create({
      data: {
        id: createId(),
        userId,
        status: "PENDING",
        trigger: "SYSTEM",
        runAfter: new Date(),
        updatedAt: new Date(),
      },
    });
    let threw = false;
    try {
      await prisma.researcherMetricsSyncJob.create({
        data: {
          id: createId(),
          userId,
          status: "RUNNING",
          trigger: "SYSTEM",
          runAfter: new Date(),
          lockOwnerToken: "x",
          lockExpiresAt: new Date(Date.now() + 60_000),
          updatedAt: new Date(),
        },
      });
    } catch {
      threw = true;
    }
    assert.equal(threw, true);
  });
});

describe("Phase21 integration gate note", () => {
  it("documents how to enable DB integration tests", () => {
    if (!enabled) {
      assert.ok(true);
      return;
    }
    assert.equal(enabled, true);
  });
});
