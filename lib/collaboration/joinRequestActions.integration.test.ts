import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createHash, randomBytes } from "node:crypto";
import "dotenv/config";
import { prisma } from "@/lib/db";
import {
  createNotification,
  getUnreadCount,
  listNotifications,
  markAsRead,
  buildDedupeKey,
} from "@/lib/notifications";
import { decideJoinRequest } from "./joinRequestActions";
import { notifyJoinRequestCreated } from "./joinRequestNotifications";
import { sendDirectMessage, getOrCreateConversation } from "@/lib/communicationRepo";

function assertLocalDatabaseUrl() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL missing for collaboration integration tests");
  }
  const parsed = new URL(url);
  const local =
    ["localhost", "127.0.0.1", "::1"].includes(parsed.hostname) &&
    (!parsed.port || parsed.port === "5443");
  if (!local) {
    throw new Error("Refusing collaboration integration tests against non-local database");
  }
}

const RUN_ID = randomBytes(4).toString("hex");
const EMAIL_A = `collab-notif-a-${RUN_ID}@example.invalid`;
const EMAIL_B = `collab-notif-b-${RUN_ID}@example.invalid`;
const EMAIL_C = `collab-notif-c-${RUN_ID}@example.invalid`;

let userAId = "";
let userBId = "";
let userCId = "";
let projectId = "";

async function createIsolatedUser(email: string, fullNameAr: string) {
  const passwordHash = createHash("sha256").update(`test-${email}`).digest("hex");
  return prisma.user.create({
    data: {
      email,
      passwordHash,
      fullNameAr,
      role: "RESEARCHER",
      isActive: true,
    },
    select: { id: true },
  });
}

async function cleanupUser(userId: string) {
  if (!userId) return;
  await prisma.notification.deleteMany({
    where: { OR: [{ userId }, { actorId: userId }] },
  });
  await prisma.directMessage.deleteMany({
    where: {
      OR: [
        { senderId: userId },
        {
          conversation: {
            OR: [{ participantLowId: userId }, { participantHighId: userId }],
          },
        },
      ],
    },
  }).catch(() => undefined);
  await prisma.directConversation.deleteMany({
    where: { OR: [{ participantLowId: userId }, { participantHighId: userId }] },
  }).catch(() => undefined);
  await prisma.joinRequest.deleteMany({ where: { requesterId: userId } });
  await prisma.projectMember.deleteMany({ where: { researcherId: userId } });
  await prisma.collaborationProject.deleteMany({ where: { ownerId: userId } });
  await prisma.user.delete({ where: { id: userId } }).catch(() => undefined);
}

describe("Phase 1D.1 collaboration accept notification (actual decide path)", () => {
  before(async () => {
    assertLocalDatabaseUrl();
    const a = await createIsolatedUser(EMAIL_A, "باحث اختبار أ");
    const b = await createIsolatedUser(EMAIL_B, "باحث اختبار ب");
    const c = await createIsolatedUser(EMAIL_C, "باحث اختبار ج");
    userAId = a.id;
    userBId = b.id;
    userCId = c.id;

    const project = await prisma.collaborationProject.create({
      data: {
        title: `مشروع اختبار ${RUN_ID}`,
        summary: "اختبار إشعار قبول التعاون",
        status: "OPEN",
        visibility: "UNIVERSITY",
        capacity: 5,
        ownerId: userBId,
        fields: [],
        requiredRoles: [],
        members: {
          create: { researcherId: userBId, role: "OWNER" },
        },
      },
      select: { id: true },
    });
    projectId = project.id;
  });

  after(async () => {
    if (projectId) {
      await prisma.joinRequest.deleteMany({ where: { projectId } });
      await prisma.projectMember.deleteMany({ where: { projectId } });
      await prisma.collaborationProject.delete({ where: { id: projectId } }).catch(() => undefined);
    }
    await cleanupUser(userAId);
    await cleanupUser(userBId);
    await cleanupUser(userCId);

    const leftover = await prisma.notification.count({
      where: {
        OR: [
          { userId: { in: [userAId, userBId, userCId].filter(Boolean) } },
          { actorId: { in: [userAId, userBId, userCId].filter(Boolean) } },
        ],
      },
    });
    assert.equal(leftover, 0);
  });

  it("A joins → B accepts via decideJoinRequest → exactly one notification for A", async () => {
    const unreadBefore = await getUnreadCount(userAId);

    // مسار الواجهة: POST /api/collaboration/projects/[id]/join
    const joinRequest = await prisma.joinRequest.create({
      data: {
        projectId,
        requesterId: userAId,
        message: "أرغب بالانضمام",
        status: "PENDING",
      },
    });

    // مسار الواجهة: PATCH /api/collaboration/requests/[id] { status: APPROVED }
    const accepted = await decideJoinRequest({
      actorId: userBId,
      requestId: joinRequest.id,
      status: "APPROVED",
    });
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    assert.equal(accepted.data.status, "APPROVED");
    assert.equal(accepted.notificationCreated, true);

    const stored = await prisma.joinRequest.findUnique({ where: { id: joinRequest.id } });
    assert.equal(stored?.status, "APPROVED");
    assert.equal(stored?.decidedBy, userBId);

    const membership = await prisma.projectMember.findUnique({
      where: {
        projectId_researcherId: { projectId, researcherId: userAId },
      },
    });
    assert.ok(membership?.isActive);

    const notifs = await prisma.notification.findMany({
      where: {
        userId: userAId,
        type: "COLLABORATION_JOIN_APPROVED",
        source: "COLLABORATION",
      },
    });
    assert.equal(notifs.length, 1);
    assert.equal(notifs[0]?.actorId, userBId);
    assert.equal(notifs[0]?.isRead, false);
    const decisionCycle = String(accepted.data.decidedAt?.getTime() ?? "");
    assert.equal(
      notifs[0]?.dedupeKey,
      buildDedupeKey(
        "COLLABORATION_JOIN_APPROVED",
        `${joinRequest.id}:${decisionCycle}`,
        userAId
      )
    );
    assert.equal(notifs[0]?.link, "/researcher/collaboration");
    const meta = notifs[0]?.metadata as { joinRequestId?: string; projectId?: string } | null;
    assert.equal(meta?.joinRequestId, joinRequest.id);
    assert.equal(meta?.projectId, projectId);

    const unreadAfter = await getUnreadCount(userAId);
    assert.equal(unreadAfter, unreadBefore + 1);

    // يعادل GET /api/notifications للمستلم A
    const page = await listNotifications({ userId: userAId, limit: 20 });
    const listed = page.items.find((item) => item.id === notifs[0]?.id);
    assert.ok(listed);
    assert.equal(listed?.link, "/researcher/collaboration");
    assert.equal(listed?.actorId, userBId);
    assert.equal(listed?.source, "COLLABORATION");

    const marked = await markAsRead(userAId, notifs[0]!.id);
    assert.equal(marked.isRead, true);

    // قبول مكرر / متزامن لا ينشئ تكراراً
    const repeat = await decideJoinRequest({
      actorId: userBId,
      requestId: joinRequest.id,
      status: "APPROVED",
    });
    assert.equal(repeat.ok, false);
    if (repeat.ok) return;
    assert.equal(repeat.status, 400);

    const afterRepeat = await createNotification({
      userId: userAId,
      actorId: userBId,
      type: "COLLABORATION_JOIN_APPROVED",
      title: "تم قبول طلب الانضمام",
      source: "COLLABORATION",
      dedupeKey: notifs[0]!.dedupeKey,
    });
    assert.equal(afterRepeat.created, false);

    const finalCount = await prisma.notification.count({
      where: {
        userId: userAId,
        type: "COLLABORATION_JOIN_APPROVED",
      },
    });
    assert.equal(finalCount, 1);
  });

  it("B rejects → requester A gets rejection notification", async () => {
    const rejectProject = await prisma.collaborationProject.create({
      data: {
        title: `مشروع رفض ${RUN_ID}`,
        status: "OPEN",
        visibility: "UNIVERSITY",
        capacity: 5,
        ownerId: userBId,
        fields: [],
        requiredRoles: [],
        members: { create: { researcherId: userBId, role: "OWNER" } },
      },
    });

    const pending = await prisma.joinRequest.create({
      data: {
        projectId: rejectProject.id,
        requesterId: userAId,
        status: "PENDING",
      },
    });

    const rejected = await decideJoinRequest({
      actorId: userBId,
      requestId: pending.id,
      status: "REJECTED",
    });
    assert.equal(rejected.ok, true);
    if (!rejected.ok) return;
    assert.equal(rejected.notificationCreated, true);

    const notifs = await prisma.notification.findMany({
      where: {
        userId: userAId,
        type: "COLLABORATION_JOIN_REJECTED",
        source: "COLLABORATION",
      },
    });
    assert.equal(notifs.length, 1);
    assert.equal(notifs[0]?.actorId, userBId);
    assert.equal(notifs[0]?.link, "/researcher/collaboration");

    await prisma.joinRequest.delete({ where: { id: pending.id } });
    await prisma.projectMember.deleteMany({ where: { projectId: rejectProject.id } });
    await prisma.collaborationProject.delete({ where: { id: rejectProject.id } });
  });

  it("join request notifies project owner", async () => {
    const reqProject = await prisma.collaborationProject.create({
      data: {
        title: `مشروع طلب ${RUN_ID}`,
        status: "OPEN",
        visibility: "UNIVERSITY",
        capacity: 5,
        ownerId: userBId,
        fields: [],
        requiredRoles: [],
        members: { create: { researcherId: userBId, role: "OWNER" } },
      },
    });

    const pending = await prisma.joinRequest.create({
      data: {
        projectId: reqProject.id,
        requesterId: userAId,
        status: "PENDING",
      },
    });

    const before = await prisma.notification.count({
      where: { userId: userBId, type: "COLLABORATION_JOIN_REQUESTED" },
    });

    const result = await notifyJoinRequestCreated({
      joinRequestId: pending.id,
      projectId: reqProject.id,
      projectTitle: reqProject.title,
      ownerId: userBId,
      requesterId: userAId,
      requesterName: "باحث اختبار أ",
      cycleKey: String(pending.updatedAt.getTime()),
    });
    assert.equal(result.created, 1);

    const after = await prisma.notification.findMany({
      where: { userId: userBId, type: "COLLABORATION_JOIN_REQUESTED" },
    });
    assert.equal(after.length, before + 1);
    assert.equal(after[after.length - 1]?.actorId, userAId);
    assert.equal(after[after.length - 1]?.source, "COLLABORATION");

    const duplicate = await notifyJoinRequestCreated({
      joinRequestId: pending.id,
      projectId: reqProject.id,
      projectTitle: reqProject.title,
      ownerId: userBId,
      requesterId: userAId,
      cycleKey: String(pending.updatedAt.getTime()),
    });
    assert.equal(duplicate.created, 0);

    await prisma.joinRequest.delete({ where: { id: pending.id } });
    await prisma.projectMember.deleteMany({ where: { projectId: reqProject.id } });
    await prisma.collaborationProject.delete({ where: { id: reqProject.id } });
  });

  it("unauthorized acceptance cannot create notifications", async () => {
    const otherProject = await prisma.collaborationProject.create({
      data: {
        title: `مشروع حماية ${RUN_ID}`,
        status: "OPEN",
        visibility: "UNIVERSITY",
        capacity: 5,
        ownerId: userBId,
        fields: [],
        requiredRoles: [],
        members: {
          create: { researcherId: userBId, role: "OWNER" },
        },
      },
    });

    const pending = await prisma.joinRequest.create({
      data: {
        projectId: otherProject.id,
        requesterId: userAId,
        status: "PENDING",
      },
    });

    const before = await prisma.notification.count({
      where: { type: "COLLABORATION_JOIN_APPROVED" },
    });

    const denied = await decideJoinRequest({
      actorId: userCId,
      requestId: pending.id,
      status: "APPROVED",
    });
    assert.equal(denied.ok, false);
    if (denied.ok) return;
    assert.equal(denied.status, 403);

    const stillPending = await prisma.joinRequest.findUnique({ where: { id: pending.id } });
    assert.equal(stillPending?.status, "PENDING");

    const after = await prisma.notification.count({
      where: { type: "COLLABORATION_JOIN_APPROVED" },
    });
    assert.equal(after, before);

    await prisma.joinRequest.delete({ where: { id: pending.id } });
    await prisma.projectMember.deleteMany({ where: { projectId: otherProject.id } });
    await prisma.collaborationProject.delete({ where: { id: otherProject.id } });
  });

  it("direct message notification still works (no regression)", async () => {
    const conversation = await getOrCreateConversation(userAId, userBId);
    assert.ok(conversation);

    const unreadBefore = await getUnreadCount(userBId);
    const message = await sendDirectMessage({
      conversationId: conversation!.id,
      senderId: userAId,
      body: `رسالة اختبار انحدار ${RUN_ID}`,
    });
    assert.ok(message);

    const dmNotifs = await prisma.notification.findMany({
      where: {
        userId: userBId,
        type: "DIRECT_MESSAGE",
        source: "MESSAGING",
        dedupeKey: buildDedupeKey("DIRECT_MESSAGE", message!.id, userBId),
      },
    });
    assert.equal(dmNotifs.length, 1);
    assert.equal(dmNotifs[0]?.actorId, userAId);

    const unreadAfter = await getUnreadCount(userBId);
    assert.ok(unreadAfter >= unreadBefore + 1);
  });
});
