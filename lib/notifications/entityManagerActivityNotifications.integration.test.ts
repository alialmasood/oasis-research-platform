import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createHash, randomBytes } from "node:crypto";
import "dotenv/config";
import { prisma } from "@/lib/db";
import {
  notifyEntityManagersOfActivityAdded,
  notifyEntityManagersOfNewResearcher,
} from "./entityManagerActivityNotifications";
import { notifyAdminsOfActivityAddedSafe, notifyAdminsOfNewResearcherSafe } from "./adminActivityNotifications";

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
const ENTITY = `كلية عمادة ${RUN_ID}`;
const OTHER_ENTITY = `كلية أخرى ${RUN_ID}`;

async function createUser(opts: {
  email: string;
  name: string;
  entity?: string | null;
  department?: string | null;
  isActive?: boolean;
  role?: string;
  entityAccountKind?: string | null;
}) {
  return prisma.user.create({
    data: {
      email: opts.email,
      passwordHash: createHash("sha256").update(opts.email).digest("hex"),
      fullNameAr: opts.name,
      role: opts.role ?? "RESEARCHER",
      isActive: opts.isActive ?? true,
      entity: opts.entity ?? null,
      department: opts.department ?? null,
      entityAccountKind: opts.entityAccountKind ?? null,
    },
    select: { id: true },
  });
}

describe("entity manager activity notifications", () => {
  let actorId = "";
  let pendingId = "";
  let deanId = "";
  let otherDeanId = "";
  let inactiveDeanId = "";
  let researcherId = "";
  let adminId = "";

  before(async () => {
    assertLocalDatabaseUrl();

    const actor = await createUser({
      email: `entity-mgr-actor-${RUN_ID}@example.invalid`,
      name: "باحث التشكيل",
      entity: ENTITY,
      department: "الكيمياء",
    });
    const pending = await createUser({
      email: `entity-mgr-pending-${RUN_ID}@example.invalid`,
      name: "باحث معلّق",
      entity: ENTITY,
      department: "الفيزياء",
      isActive: false,
    });
    const dean = await createUser({
      email: `entity-mgr-dean-${RUN_ID}@example.invalid`,
      name: "عميد الكلية",
      entity: ENTITY,
      role: "ENTITY_MANAGER",
      entityAccountKind: "DEAN",
    });
    const otherDean = await createUser({
      email: `entity-mgr-other-${RUN_ID}@example.invalid`,
      name: "عميد آخر",
      entity: OTHER_ENTITY,
      role: "ENTITY_MANAGER",
      entityAccountKind: "DEAN",
    });
    const inactiveDean = await createUser({
      email: `entity-mgr-off-${RUN_ID}@example.invalid`,
      name: "عميد غير نشط",
      entity: ENTITY,
      role: "ENTITY_MANAGER",
      entityAccountKind: "DEAN",
      isActive: false,
    });
    const researcher = await createUser({
      email: `entity-mgr-peer-${RUN_ID}@example.invalid`,
      name: "باحث آخر",
      entity: ENTITY,
      department: "الكيمياء",
    });
    const admin = await createUser({
      email: `entity-mgr-admin-${RUN_ID}@example.invalid`,
      name: "مدير النظام",
      role: "ADMIN",
    });

    actorId = actor.id;
    pendingId = pending.id;
    deanId = dean.id;
    otherDeanId = otherDean.id;
    inactiveDeanId = inactiveDean.id;
    researcherId = researcher.id;
    adminId = admin.id;
  });

  after(async () => {
    const userIds = [
      actorId,
      pendingId,
      deanId,
      otherDeanId,
      inactiveDeanId,
      researcherId,
      adminId,
    ].filter(Boolean);
    for (const id of userIds) {
      await prisma.notification.deleteMany({
        where: { OR: [{ userId: id }, { actorId: id }] },
      });
      await prisma.user.delete({ where: { id } }).catch(() => undefined);
    }
  });

  it("notifies the matching formation manager when a researcher registers", async () => {
    const first = await notifyEntityManagersOfNewResearcher(actorId);
    assert.equal(first.created, 1);

    const notes = await prisma.notification.findMany({
      where: { userId: deanId, type: "ENTITY_RESEARCHER_JOINED", actorId },
    });
    assert.equal(notes.length, 1);
    assert.equal(notes[0]?.title, "تسجيل باحث جديد");
    assert.equal(notes[0]?.link, `/dean/faculty/${actorId}`);
    assert.ok(notes[0]?.body?.includes("باحث التشكيل"));
    assert.ok(notes[0]?.body?.includes(ENTITY));
    assert.ok(notes[0]?.body?.includes("الكيمياء"));

    const skipped = await prisma.notification.count({
      where: {
        userId: { in: [actorId, researcherId, otherDeanId, inactiveDeanId, adminId] },
        type: "ENTITY_RESEARCHER_JOINED",
      },
    });
    assert.equal(skipped, 0);

    const second = await notifyEntityManagersOfNewResearcher(actorId);
    assert.equal(second.created, 0);
  });

  it("notifies the formation manager of a pending registration", async () => {
    const result = await notifyEntityManagersOfNewResearcher(pendingId);
    assert.equal(result.created, 1);

    const note = await prisma.notification.findFirst({
      where: { userId: deanId, type: "ENTITY_RESEARCHER_JOINED", actorId: pendingId },
    });
    assert.ok(note?.body?.includes("بانتظار تأكيد البريد"));
  });

  it("notifies the matching formation manager when a researcher adds an activity", async () => {
    const first = await notifyEntityManagersOfActivityAdded({
      actorId,
      kind: "research",
      recordId: `entity-mgr-research-${RUN_ID}`,
      itemTitle: "بحث للتشكيل",
    });
    assert.equal(first.created, 1);

    const notes = await prisma.notification.findMany({
      where: { userId: deanId, type: "ENTITY_ACTIVITY_ADDED", actorId },
    });
    assert.equal(notes.length, 1);
    assert.equal(notes[0]?.title, "نشاط أكاديمي جديد");
    assert.equal(notes[0]?.link, `/dean/faculty/${actorId}`);
    assert.ok(notes[0]?.body?.includes("بحث للتشكيل"));
    assert.ok(notes[0]?.body?.includes(ENTITY));

    const skipped = await prisma.notification.count({
      where: {
        userId: { in: [researcherId, otherDeanId, inactiveDeanId, adminId] },
        type: "ENTITY_ACTIVITY_ADDED",
      },
    });
    assert.equal(skipped, 0);

    const second = await notifyEntityManagersOfActivityAdded({
      actorId,
      kind: "research",
      recordId: `entity-mgr-research-${RUN_ID}`,
      itemTitle: "بحث للتشكيل",
    });
    assert.equal(second.created, 0);
  });

  it("fans out to the formation manager from the existing registration and activity hooks", async () => {
    await prisma.notification.deleteMany({
      where: { userId: deanId, actorId },
    });

    await notifyAdminsOfNewResearcherSafe(actorId);
    const joined = await prisma.notification.count({
      where: { userId: deanId, type: "ENTITY_RESEARCHER_JOINED", actorId },
    });
    assert.equal(joined, 1);

    await notifyAdminsOfActivityAddedSafe({
      actorId,
      kind: "seminars",
      recordId: `entity-mgr-seminar-${RUN_ID}`,
      itemTitle: "ندوة للتشكيل",
    });
    const activity = await prisma.notification.findFirst({
      where: { userId: deanId, type: "ENTITY_ACTIVITY_ADDED", actorId },
    });
    assert.ok(activity?.body?.includes("ندوة للتشكيل"));
    assert.equal(activity?.link, `/dean/faculty/${actorId}`);
  });
});
