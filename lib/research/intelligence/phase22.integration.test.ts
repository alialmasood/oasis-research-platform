import assert from "node:assert/strict";
import { describe, it, before, after } from "node:test";
import { createHash, randomBytes } from "node:crypto";
import "dotenv/config";
import { prisma } from "@/lib/db";
import { createId } from "./sync/id";

const enabled = process.env.RUN_INTELLIGENCE_INTEGRATION === "1";

describe("Phase22 ownership integrity", { skip: !enabled }, () => {
  const userId = `p22_${createHash("sha1").update(randomBytes(6)).digest("hex").slice(0, 10)}`;
  const otherId = `p22o_${createHash("sha1").update(randomBytes(6)).digest("hex").slice(0, 10)}`;

  before(async () => {
    await prisma.user.create({
      data: { id: userId, email: `${userId}@t.test`, passwordHash: "x", role: "RESEARCHER" },
    });
    await prisma.user.create({
      data: { id: otherId, email: `${otherId}@t.test`, passwordHash: "x", role: "RESEARCHER" },
    });
  });

  after(async () => {
    await prisma.researcherWorkIdentityAlias.deleteMany({
      where: { userId: { in: [userId, otherId] } },
    });
    await prisma.researcherWorkDecision.deleteMany({
      where: { userId: { in: [userId, otherId] } },
    });
    await prisma.researcherExternalWork.deleteMany({
      where: { userId: { in: [userId, otherId] } },
    });
    await prisma.user.deleteMany({ where: { id: { in: [userId, otherId] } } });
    await prisma.$disconnect();
  });

  it("rejects alias with mismatched user_id via composite FK/trigger", async () => {
    const workId = createId();
    await prisma.researcherExternalWork.create({
      data: {
        id: workId,
        userId,
        canonicalAliasKey: `t:${workId}`,
        title: "Own",
        reviewStatus: "NEEDS_REVIEW",
        updatedAt: new Date(),
      },
    });
    let threw = false;
    try {
      await prisma.researcherWorkIdentityAlias.create({
        data: {
          id: createId(),
          userId: otherId,
          workId,
          kind: "DOI",
          value: `10.phase22/${workId}`,
        },
      });
    } catch {
      threw = true;
    }
    assert.equal(threw, true);
  });

  it("rejects decision with mismatched user_id", async () => {
    const workId = createId();
    await prisma.researcherExternalWork.create({
      data: {
        id: workId,
        userId,
        canonicalAliasKey: `d:${workId}`,
        title: "Dec",
        reviewStatus: "NEEDS_REVIEW",
        updatedAt: new Date(),
      },
    });
    let threw = false;
    try {
      await prisma.researcherWorkDecision.create({
        data: {
          id: createId(),
          userId: otherId,
          workId,
          decision: "CONFIRMED",
          decidedAt: new Date(),
          updatedAt: new Date(),
        },
      });
    } catch {
      threw = true;
    }
    assert.equal(threw, true);
  });

  it("prevents reassigning work.user_id", async () => {
    const workId = createId();
    await prisma.researcherExternalWork.create({
      data: {
        id: workId,
        userId,
        canonicalAliasKey: `r:${workId}`,
        title: "Re",
        reviewStatus: "NEEDS_REVIEW",
        updatedAt: new Date(),
      },
    });
    let threw = false;
    try {
      await prisma.researcherExternalWork.update({
        where: { id: workId },
        data: { userId: otherId },
      });
    } catch {
      threw = true;
    }
    assert.equal(threw, true);
  });
});

describe("Phase22 integration gate", () => {
  it("documents enabling flag", () => {
    assert.ok(true);
  });
});
