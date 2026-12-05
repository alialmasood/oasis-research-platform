import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createHash, randomBytes } from "node:crypto";
import "dotenv/config";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  buildDedupeKey,
  createNotification,
  getNotificationStats,
  getUnreadCount,
  listNotifications,
  markAllAsRead,
  markAsRead,
} from "./index";
import { NotificationError } from "./errors";

function assertLocalDatabaseUrl() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL missing for notification integration tests");
  }
  const parsed = new URL(url);
  const local =
    ["localhost", "127.0.0.1", "::1"].includes(parsed.hostname) &&
    (!parsed.port || parsed.port === "5443");
  if (!local) {
    throw new Error("Refusing notification integration tests against non-local database");
  }
}

const RUN_ID = randomBytes(4).toString("hex");
const EMAIL_A = `notif-test-a-${RUN_ID}@example.invalid`;
const EMAIL_B = `notif-test-b-${RUN_ID}@example.invalid`;

let userAId = "";
let userBId = "";
let preservedBaseline = 0;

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

describe("notifications integration", () => {
  before(async () => {
    assertLocalDatabaseUrl();
    preservedBaseline = await prisma.notification.count();
    const a = await createIsolatedUser(EMAIL_A, "اختبار إشعارات أ");
    const b = await createIsolatedUser(EMAIL_B, "اختبار إشعارات ب");
    userAId = a.id;
    userBId = b.id;
  });

  after(async () => {
    if (userAId) {
      await prisma.notification.deleteMany({ where: { userId: userAId } });
      await prisma.user.delete({ where: { id: userAId } }).catch(() => undefined);
    }
    if (userBId) {
      await prisma.notification.deleteMany({ where: { userId: userBId } });
      await prisma.user.delete({ where: { id: userBId } }).catch(() => undefined);
    }
    const afterCleanup = await prisma.notification.count();
    assert.equal(afterCleanup, preservedBaseline);
  });

  it("creates, lists, counts, and marks read with ownership", async () => {
    const first = await createNotification({
      userId: userAId,
      actorId: userBId,
      type: "SYSTEM",
      title: "إشعار اختبار 1",
      body: "محتوى آمن",
      link: "/researcher/dashboard",
      source: "SYSTEM",
      dedupeKey: buildDedupeKey("SYSTEM", `evt1-${RUN_ID}`, userAId),
      metadata: { testRun: RUN_ID },
    });
    assert.equal(first.created, true);

    const duplicate = await createNotification({
      userId: userAId,
      actorId: userBId,
      type: "SYSTEM",
      title: "إشعار اختبار 1",
      source: "SYSTEM",
      dedupeKey: buildDedupeKey("SYSTEM", `evt1-${RUN_ID}`, userAId),
    });
    assert.equal(duplicate.created, false);
    assert.equal(duplicate.notification.id, first.notification.id);

    await assert.rejects(
      () =>
        createNotification({
          userId: userBId,
          type: "SYSTEM",
          title: "تعارض",
          dedupeKey: buildDedupeKey("SYSTEM", `evt1-${RUN_ID}`, userAId),
        }),
      (error: unknown) => error instanceof NotificationError && error.code === "CONFLICT"
    );

    const page = await listNotifications({ userId: userAId, limit: 10 });
    assert.ok(page.items.some((item) => item.id === first.notification.id));
    assert.equal(
      page.items.find((item) => item.id === first.notification.id)?.link,
      "/researcher/dashboard"
    );

    const unread = await getUnreadCount(userAId);
    assert.ok(unread >= 1);

    const marked = await markAsRead(userAId, first.notification.id);
    assert.equal(marked.isRead, true);
    assert.ok(marked.readAt);

    const markedAgain = await markAsRead(userAId, first.notification.id);
    assert.equal(markedAgain.readAt, marked.readAt);

    await assert.rejects(
      () => markAsRead(userBId, first.notification.id),
      (error: unknown) => error instanceof NotificationError && error.code === "NOT_FOUND"
    );

    await createNotification({
      userId: userAId,
      type: "SYSTEM",
      title: "إشعار اختبار 2",
      source: "SYSTEM",
      dedupeKey: buildDedupeKey("SYSTEM", `evt2-${RUN_ID}`, userAId),
    });
    const all = await markAllAsRead(userAId);
    assert.ok(all.updated >= 1);
    assert.equal(await getUnreadCount(userAId), 0);
  });

  it("supports stable cursor pagination with identical timestamps", async () => {
    const stamp = new Date();
    const rows = await Promise.all(
      [0, 1, 2].map(async (i) => {
        const created = await prisma.notification.create({
          data: {
            userId: userAId,
            type: "SYSTEM",
            title: `صفحة ${i}`,
            isRead: true,
            createdAt: stamp,
            source: "SYSTEM",
            dedupeKey: buildDedupeKey("SYSTEM", `page-${RUN_ID}-${i}`, userAId),
          },
        });
        return created;
      })
    );

    const page1 = await listNotifications({ userId: userAId, limit: 2 });
    assert.equal(page1.items.length, 2);
    assert.ok(page1.nextCursor);

    const page2 = await listNotifications({
      userId: userAId,
      limit: 2,
      cursor: page1.nextCursor,
    });
    const ids = new Set([
      ...page1.items.map((item) => item.id),
      ...page2.items.map((item) => item.id),
    ]);
    for (const row of rows) {
      assert.ok(ids.has(row.id));
    }
  });

  it("handles concurrent duplicate creates safely", async () => {
    const key = buildDedupeKey("SYSTEM", `concurrent-${RUN_ID}`, userAId);
    const results = await Promise.all(
      [0, 1, 2, 3].map(() =>
        createNotification({
          userId: userAId,
          type: "SYSTEM",
          title: "تزامن",
          source: "SYSTEM",
          dedupeKey: key,
        })
      )
    );
    const createdCount = results.filter((result) => result.created).length;
    assert.equal(createdCount, 1);
    const ids = new Set(results.map((result) => result.notification.id));
    assert.equal(ids.size, 1);
  });

  it("does not invent historical readAt for legacy-like rows", async () => {
    const legacy = await prisma.notification.create({
      data: {
        userId: userAId,
        type: "DIRECT_MESSAGE",
        title: "قديم",
        isRead: false,
        readAt: null,
        source: null,
        dedupeKey: null,
        metadata: Prisma.JsonNull,
      },
    });
    assert.equal(legacy.readAt, null);
    const marked = await markAsRead(userAId, legacy.id);
    assert.equal(marked.isRead, true);
    assert.ok(marked.readAt);
  });

  it("supports stats, filters, arabic search, and cross-user isolation", async () => {
    await prisma.notification.deleteMany({ where: { userId: { in: [userAId, userBId] } } });

    const day = new Date("2026-03-15T12:00:00.000Z");
    await createNotification({
      userId: userAId,
      actorId: userBId,
      type: "DIRECT_MESSAGE",
      title: "رسالة تعاون بحثي",
      body: "نص عربي للبحث داخل الإشعار",
      source: "MESSAGING",
      dedupeKey: buildDedupeKey("DIRECT_MESSAGE", `center-dm-${RUN_ID}`, userAId),
    });
    await prisma.notification.create({
      data: {
        userId: userAId,
        type: "COLLABORATION_PROJECT_PUBLISHED",
        title: "فرصة تعاون علمي جديدة",
        body: "مشروع منشور",
        isRead: true,
        readAt: day,
        createdAt: day,
        source: "COLLABORATION",
        dedupeKey: buildDedupeKey(
          "COLLABORATION_PROJECT_PUBLISHED",
          `center-pub-${RUN_ID}`,
          userAId
        ),
      },
    });
    await createNotification({
      userId: userBId,
      type: "SYSTEM",
      title: "إشعار مستخدم آخر",
      source: "SYSTEM",
      dedupeKey: buildDedupeKey("SYSTEM", `center-b-${RUN_ID}`, userBId),
    });

    const stats = await getNotificationStats(userAId);
    assert.equal(stats.total, 2);
    assert.equal(stats.unread, 1);
    assert.equal(stats.read, 1);

    const unreadOnly = await listNotifications({
      userId: userAId,
      unreadOnly: true,
      limit: 20,
    });
    assert.equal(unreadOnly.items.length, 1);
    assert.equal(unreadOnly.items[0]?.type, "DIRECT_MESSAGE");

    const readOnly = await listNotifications({
      userId: userAId,
      readState: "read",
      limit: 20,
    });
    assert.equal(readOnly.items.length, 1);
    assert.equal(readOnly.items[0]?.type, "COLLABORATION_PROJECT_PUBLISHED");

    const byType = await listNotifications({
      userId: userAId,
      type: "DIRECT_MESSAGE",
      limit: 20,
    });
    assert.equal(byType.items.length, 1);

    const arabic = await listNotifications({
      userId: userAId,
      q: "بحث",
      limit: 20,
    });
    assert.ok(arabic.items.some((item) => item.title.includes("بحث") || (item.body ?? "").includes("بحث")));

    const ranged = await listNotifications({
      userId: userAId,
      from: "2026-03-15",
      to: "2026-03-15",
      limit: 20,
    });
    assert.equal(ranged.items.length, 1);
    assert.equal(ranged.items[0]?.type, "COLLABORATION_PROJECT_PUBLISHED");

    const combined = await listNotifications({
      userId: userAId,
      readState: "unread",
      type: "DIRECT_MESSAGE",
      q: "عربي",
      limit: 20,
    });
    assert.equal(combined.items.length, 1);

    const foreign = await listNotifications({ userId: userAId, limit: 50 });
    assert.ok(foreign.items.every((item) => item.title !== "إشعار مستخدم آخر"));
    assert.equal(await getNotificationStats(userBId).then((s) => s.total), 1);

    await assert.rejects(
      () => listNotifications({ userId: userAId, cursor: "%%%" }),
      (error: unknown) => error instanceof NotificationError && error.code === "VALIDATION"
    );
  });
});
