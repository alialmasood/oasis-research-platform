import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createHash, randomBytes } from "node:crypto";
import "dotenv/config";
import { prisma } from "@/lib/db";
import { buildDedupeKey } from "@/lib/notifications";
import { notifyCollaborationProjectPublished } from "./projectPublishedNotifications";

function assertLocalDatabaseUrl() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL missing");
  const parsed = new URL(url);
  const local =
    ["localhost", "127.0.0.1", "::1"].includes(parsed.hostname) &&
    (!parsed.port || parsed.port === "5443");
  if (!local) throw new Error("Refusing non-local database");
}

const RUN_ID = randomBytes(4).toString("hex");

async function createUser(
  email: string,
  name: string,
  departmentId?: string | null
) {
  return prisma.user.create({
    data: {
      email,
      passwordHash: createHash("sha256").update(email).digest("hex"),
      fullNameAr: name,
      role: "RESEARCHER",
      isActive: true,
      departmentId: departmentId ?? null,
    },
    select: { id: true },
  });
}

describe("collaboration project published notifications", () => {
  let departmentId = "";
  let ownerId = "";
  let peerAId = "";
  let peerBId = "";
  let outsiderId = "";
  let projectId = "";

  before(async () => {
    assertLocalDatabaseUrl();

    const department = await prisma.department.create({
      data: {
        name: `قسم اختبار نشر ${RUN_ID}`,
      },
      select: { id: true },
    });
    departmentId = department.id;

    const owner = await createUser(
      `pub-owner-${RUN_ID}@example.invalid`,
      "مالك النشر",
      departmentId
    );
    const peerA = await createUser(
      `pub-a-${RUN_ID}@example.invalid`,
      "باحث أ",
      departmentId
    );
    const peerB = await createUser(
      `pub-b-${RUN_ID}@example.invalid`,
      "باحث ب",
      departmentId
    );
    const outsider = await createUser(
      `pub-out-${RUN_ID}@example.invalid`,
      "خارج القسم",
      null
    );
    ownerId = owner.id;
    peerAId = peerA.id;
    peerBId = peerB.id;
    outsiderId = outsider.id;

    const project = await prisma.collaborationProject.create({
      data: {
        title: `تعاون منشور ${RUN_ID}`,
        status: "OPEN",
        visibility: "COLLEGE_ONLY",
        departmentId,
        capacity: 5,
        ownerId,
        fields: [],
        requiredRoles: [],
        members: { create: { researcherId: ownerId, role: "OWNER" } },
      },
      select: { id: true },
    });
    projectId = project.id;
  });

  after(async () => {
    const userIds = [ownerId, peerAId, peerBId, outsiderId].filter(Boolean);
    if (projectId) {
      await prisma.notification.deleteMany({
        where: {
          dedupeKey: {
            startsWith: `COLLABORATION_PROJECT_PUBLISHED:${projectId}:`,
          },
        },
      });
      await prisma.projectMember.deleteMany({ where: { projectId } });
      await prisma.collaborationProject
        .delete({ where: { id: projectId } })
        .catch(() => undefined);
    }
    for (const id of userIds) {
      await prisma.notification.deleteMany({
        where: { OR: [{ userId: id }, { actorId: id }] },
      });
      await prisma.user.delete({ where: { id } }).catch(() => undefined);
    }
    if (departmentId) {
      await prisma.department.delete({ where: { id: departmentId } }).catch(() => undefined);
    }
  });

  it("notifies same-department peers only, skips owner/outsider/duplicates", async () => {
    const first = await notifyCollaborationProjectPublished({
      projectId,
      ownerId,
      title: `تعاون منشور ${RUN_ID}`,
      status: "OPEN",
      visibility: "COLLEGE_ONLY",
      departmentId,
      ownerName: "مالك النشر",
    });
    assert.equal(first.created, 2);
    assert.equal(first.attempted, 2);

    const forPeers = await prisma.notification.findMany({
      where: {
        userId: { in: [peerAId, peerBId] },
        type: "COLLABORATION_PROJECT_PUBLISHED",
      },
    });
    assert.equal(forPeers.length, 2);
    assert.ok(forPeers.every((n) => n.actorId === ownerId));
    assert.ok(forPeers.every((n) => n.source === "COLLABORATION"));
    assert.ok(forPeers.every((n) => n.link === "/researcher/collaboration"));
    assert.ok(forPeers.every((n) => !n.isRead));
    assert.ok(
      forPeers.every(
        (n) =>
          n.dedupeKey ===
          buildDedupeKey("COLLABORATION_PROJECT_PUBLISHED", projectId, n.userId)
      )
    );

    const ownerSelf = await prisma.notification.count({
      where: { userId: ownerId, type: "COLLABORATION_PROJECT_PUBLISHED" },
    });
    assert.equal(ownerSelf, 0);

    const outsiderCount = await prisma.notification.count({
      where: { userId: outsiderId, type: "COLLABORATION_PROJECT_PUBLISHED" },
    });
    assert.equal(outsiderCount, 0);

    const second = await notifyCollaborationProjectPublished({
      projectId,
      ownerId,
      title: `تعاون منشور ${RUN_ID}`,
      status: "OPEN",
      visibility: "COLLEGE_ONLY",
      departmentId,
    });
    assert.equal(second.created, 0);
    assert.equal(second.skipped, 2);

    const draft = await notifyCollaborationProjectPublished({
      projectId,
      ownerId,
      title: "مسودة",
      status: "DRAFT",
      visibility: "COLLEGE_ONLY",
      departmentId,
    });
    assert.equal(draft.attempted, 0);

    const priv = await notifyCollaborationProjectPublished({
      projectId,
      ownerId,
      title: "خاص",
      status: "OPEN",
      visibility: "PRIVATE",
      departmentId,
    });
    assert.equal(priv.attempted, 0);
  });
});
