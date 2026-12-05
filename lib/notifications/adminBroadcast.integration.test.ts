import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createHash, randomBytes } from "node:crypto";
import "dotenv/config";
import { prisma } from "@/lib/db";
import { FACULTY_BASE_WHERE } from "@/lib/admin/facultyRepo";
import { ENTITIES } from "@/lib/entities";
import {
  listAdminBroadcastCampaigns,
  resolveAdminBroadcastRecipients,
  sendAdminBroadcast,
} from "./adminBroadcast";
import { NotificationError } from "./errors";
import { listNotifications } from "./service";

function assertLocalDatabaseUrl() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL missing for admin broadcast integration tests");
  }
  const parsed = new URL(url);
  const local =
    ["localhost", "127.0.0.1", "::1"].includes(parsed.hostname) &&
    (!parsed.port || parsed.port === "5443");
  if (!local) {
    throw new Error("Refusing admin broadcast tests against non-local database");
  }
}

const RUN_ID = randomBytes(4).toString("hex");
const ENTITY_FALLBACK = ENTITIES[0] ?? "كلية العلوم";
const DEPT = `قسم اختبار إشعارات إدارية ${RUN_ID}`;

let adminId = "";
let researcher1Id = "";
let researcher2Id = "";
let inactiveId = "";
let isolatedEntity = "";
const campaignIds: string[] = [];
const userIds: string[] = [];

async function createUser(args: {
  email: string;
  fullNameAr: string;
  role?: string;
  isActive?: boolean;
  entity?: string | null;
  department?: string | null;
}) {
  const passwordHash = createHash("sha256").update(`test-${args.email}`).digest("hex");
  const user = await prisma.user.create({
    data: {
      email: args.email,
      passwordHash,
      fullNameAr: args.fullNameAr,
      role: args.role ?? "RESEARCHER",
      isActive: args.isActive ?? true,
      entity: args.entity ?? null,
      department: args.department ?? null,
    },
    select: { id: true },
  });
  userIds.push(user.id);
  return user.id;
}

async function findIsolatedEntity(): Promise<string | null> {
  for (const entity of ENTITIES) {
    const count = await prisma.user.count({
      where: {
        AND: [FACULTY_BASE_WHERE, { isActive: true, entity }],
      },
    });
    if (count === 0) return entity;
  }
  return null;
}

describe("admin broadcast integration", () => {
  before(async () => {
    assertLocalDatabaseUrl();
    isolatedEntity = (await findIsolatedEntity()) ?? ENTITY_FALLBACK;

    adminId = await createUser({
      email: `admin-broadcast-${RUN_ID}@example.invalid`,
      fullNameAr: "مسؤول اختبار إشعارات",
      role: "ADMIN",
    });

    researcher1Id = await createUser({
      email: `r1-broadcast-${RUN_ID}@example.invalid`,
      fullNameAr: "باحث اختبار واحد",
      entity: isolatedEntity,
      department: DEPT,
    });
    researcher2Id = await createUser({
      email: `r2-broadcast-${RUN_ID}@example.invalid`,
      fullNameAr: "باحث اختبار اثنان",
      entity: isolatedEntity,
      department: DEPT,
    });
    inactiveId = await createUser({
      email: `inactive-broadcast-${RUN_ID}@example.invalid`,
      fullNameAr: "باحث غير نشط",
      entity: isolatedEntity,
      department: DEPT,
      isActive: false,
    });
  });

  after(async () => {
    if (campaignIds.length) {
      await prisma.adminNotificationCampaign.deleteMany({
        where: { id: { in: campaignIds } },
      });
    }
    await prisma.adminNotificationCampaign.deleteMany({
      where: { adminId: { in: userIds.length ? userIds : ["__none__"] } },
    });
    if (userIds.length) {
      await prisma.notification.deleteMany({
        where: {
          OR: [
            { userId: { in: userIds } },
            { actorId: { in: userIds } },
          ],
        },
      });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
  });

  it("resolves a single eligible researcher and excludes inactive", async () => {
    const one = await resolveAdminBroadcastRecipients({
      audienceType: "USERS",
      userIds: [researcher1Id],
    });
    assert.equal(one.count, 1);
    assert.deepEqual(one.userIds, [researcher1Id]);

    await assert.rejects(
      () =>
        resolveAdminBroadcastRecipients({
          audienceType: "USERS",
          userIds: [researcher1Id, inactiveId],
        }),
      (err: unknown) => err instanceof NotificationError && err.code === "VALIDATION"
    );
  });

  it("sends to one researcher via central service", async () => {
    const key = `idem-one-${RUN_ID}`;
    const result = await sendAdminBroadcast({
      adminId,
      idempotencyKey: key,
      title: "إشعار فردي",
      body: "محتوى اختبار فردي",
      audienceType: "USERS",
      userIds: [researcher1Id],
    });
    campaignIds.push(result.campaign.id);
    assert.equal(result.created, true);
    assert.equal(result.campaign.status, "COMPLETED");
    assert.equal(result.campaign.successCount, 1);
    assert.equal(result.campaign.failedCount, 0);

    const page = await listNotifications({
      userId: researcher1Id,
      limit: 10,
      unreadOnly: false,
    });
    const hit = page.items.find((n) => n.type === "ADMIN_ANNOUNCEMENT" && n.title === "إشعار فردي");
    assert.ok(hit);
    assert.equal(hit?.link, "/researcher/notifications");
  });

  it("sends to multiple researchers and prevents duplicate idempotent sends", async () => {
    const key = `idem-multi-${RUN_ID}`;
    const first = await sendAdminBroadcast({
      adminId,
      idempotencyKey: key,
      title: "إشعار مجموعة",
      body: "محتوى متعدد",
      audienceType: "USERS",
      userIds: [researcher1Id, researcher2Id],
    });
    campaignIds.push(first.campaign.id);
    assert.equal(first.campaign.successCount, 2);
    assert.equal(first.campaign.status, "COMPLETED");

    const second = await sendAdminBroadcast({
      adminId,
      idempotencyKey: key,
      title: "إشعار مجموعة",
      body: "محتوى متعدد",
      audienceType: "USERS",
      userIds: [researcher1Id, researcher2Id],
    });
    assert.equal(second.created, false);
    assert.equal(second.campaign.id, first.campaign.id);
  });

  it("resolves department audience and sends only to that department", async () => {
    const resolved = await resolveAdminBroadcastRecipients({
      audienceType: "DEPARTMENT",
      entity: isolatedEntity,
      department: DEPT,
    });
    assert.ok(resolved.count >= 2);
    assert.ok(resolved.userIds.includes(researcher1Id));
    assert.ok(resolved.userIds.includes(researcher2Id));
    assert.ok(!resolved.userIds.includes(inactiveId));

    // Only send if the department is limited to our isolated cohort (+ maybe none others)
    const foreign = resolved.userIds.filter(
      (id) => id !== researcher1Id && id !== researcher2Id
    );
    assert.equal(foreign.length, 0, "department audience leaked outside test cohort");

    const result = await sendAdminBroadcast({
      adminId,
      idempotencyKey: `idem-dept-${RUN_ID}`,
      title: "إشعار قسم",
      body: "محتوى قسم",
      audienceType: "DEPARTMENT",
      entity: isolatedEntity,
      department: DEPT,
    });
    campaignIds.push(result.campaign.id);
    assert.equal(result.campaign.targetCount, 2);
    assert.equal(result.campaign.successCount, 2);
    assert.equal(result.campaign.status, "COMPLETED");
  });

  it("sends to college only when the entity is isolated to the test cohort", async () => {
    const resolved = await resolveAdminBroadcastRecipients({
      audienceType: "COLLEGE",
      entity: isolatedEntity,
    });
    const foreign = resolved.userIds.filter(
      (id) => id !== researcher1Id && id !== researcher2Id
    );
    if (foreign.length > 0) {
      // Local DB already has researchers in this entity — skip send to avoid real broadcast
      assert.ok(resolved.count > 2);
      return;
    }

    const result = await sendAdminBroadcast({
      adminId,
      idempotencyKey: `idem-college-${RUN_ID}`,
      title: "إشعار كلية",
      body: "محتوى كلية",
      audienceType: "COLLEGE",
      entity: isolatedEntity,
    });
    campaignIds.push(result.campaign.id);
    assert.equal(result.campaign.targetCount, 2);
    assert.equal(result.campaign.successCount, 2);
    assert.equal(result.campaign.status, "COMPLETED");
  });

  it("does not university-wide send when other researchers exist", async () => {
    const resolved = await resolveAdminBroadcastRecipients({
      audienceType: "ALL",
    });
    const onlyOurs =
      resolved.count === 2 &&
      resolved.userIds.every((id) => id === researcher1Id || id === researcher2Id);

    if (!onlyOurs) {
      // Safety: never broadcast to the whole local university dataset
      assert.ok(resolved.count >= 2);
      assert.ok(!resolved.userIds.includes(inactiveId));
      return;
    }

    const result = await sendAdminBroadcast({
      adminId,
      idempotencyKey: `idem-all-${RUN_ID}`,
      title: "إشعار شامل محدود",
      body: "مجموعة اختبار معزولة فقط",
      audienceType: "ALL",
    });
    campaignIds.push(result.campaign.id);
    assert.equal(result.campaign.successCount, 2);
  });

  it("lists sending history newest first", async () => {
    const { items } = await listAdminBroadcastCampaigns({ limit: 10 });
    assert.ok(items.length >= 1);
    for (let i = 1; i < items.length; i++) {
      assert.ok(
        new Date(items[i - 1]!.createdAt).getTime() >=
          new Date(items[i]!.createdAt).getTime()
      );
    }
    const ours = items.filter((c) => c.adminId === adminId);
    assert.ok(ours.length >= 1);
    assert.ok(ours.every((c) => typeof c.successCount === "number"));
  });

  it("rejects empty title and invalid college", async () => {
    await assert.rejects(
      () =>
        sendAdminBroadcast({
          adminId,
          idempotencyKey: `idem-bad-title-${RUN_ID}`,
          title: "   ",
          body: "body",
          audienceType: "USERS",
          userIds: [researcher1Id],
        }),
      (err: unknown) => err instanceof NotificationError
    );

    await assert.rejects(
      () =>
        resolveAdminBroadcastRecipients({
          audienceType: "COLLEGE",
          entity: "كلية غير موجودة إطلاقًا",
        }),
      (err: unknown) => err instanceof NotificationError && err.code === "VALIDATION"
    );
  });
});
