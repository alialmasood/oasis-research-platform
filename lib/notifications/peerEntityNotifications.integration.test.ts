import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createHash, randomBytes } from "node:crypto";
import "dotenv/config";
import { prisma } from "@/lib/db";
import {
  notifyEntityPeersOfActivityAdded,
  notifyEntityPeersOfNewResearcher,
} from "./peerEntityNotifications";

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
const ENTITY = `كلية اختبار ${RUN_ID}`;
const OTHER_ENTITY = `كلية أخرى ${RUN_ID}`;

async function createUser(opts: {
  email: string;
  name: string;
  entity: string;
  department?: string | null;
  isActive?: boolean;
  role?: string;
}) {
  return prisma.user.create({
    data: {
      email: opts.email,
      passwordHash: createHash("sha256").update(opts.email).digest("hex"),
      fullNameAr: opts.name,
      role: opts.role ?? "RESEARCHER",
      isActive: opts.isActive ?? true,
      entity: opts.entity,
      department: opts.department ?? null,
      profileSlug: `peer-${opts.email.split("@")[0]}`,
      cvPublicEnabled: true,
    },
    select: { id: true },
  });
}

describe("peer entity notifications", () => {
  let actorId = "";
  let sameCollegePeerId = "";
  let sameDeptPeerId = "";
  let otherCollegeId = "";
  let inactivePeerId = "";
  let adminId = "";

  before(async () => {
    assertLocalDatabaseUrl();

    const actor = await createUser({
      email: `peer-actor-${RUN_ID}@example.invalid`,
      name: "باحث جديد",
      entity: ENTITY,
      department: "الرياضيات",
    });
    const sameCollege = await createUser({
      email: `peer-college-${RUN_ID}@example.invalid`,
      name: "زميل الكلية",
      entity: ENTITY,
      department: "الكيمياء",
    });
    const sameDept = await createUser({
      email: `peer-dept-${RUN_ID}@example.invalid`,
      name: "زميل القسم",
      entity: ENTITY,
      department: "الرياضيات",
    });
    const otherCollege = await createUser({
      email: `peer-other-${RUN_ID}@example.invalid`,
      name: "كلية أخرى",
      entity: OTHER_ENTITY,
      department: "الكيمياء",
    });
    const inactive = await createUser({
      email: `peer-inactive-${RUN_ID}@example.invalid`,
      name: "غير نشط",
      entity: ENTITY,
      department: "الكيمياء",
      isActive: false,
    });
    const admin = await createUser({
      email: `peer-admin-${RUN_ID}@example.invalid`,
      name: "مدير النظام",
      entity: ENTITY,
      department: "الكيمياء",
      role: "ADMIN",
    });

    actorId = actor.id;
    sameCollegePeerId = sameCollege.id;
    sameDeptPeerId = sameDept.id;
    otherCollegeId = otherCollege.id;
    inactivePeerId = inactive.id;
    adminId = admin.id;
  });

  after(async () => {
    const userIds = [
      actorId,
      sameCollegePeerId,
      sameDeptPeerId,
      otherCollegeId,
      inactivePeerId,
      adminId,
    ].filter(Boolean);
    for (const id of userIds) {
      await prisma.notification.deleteMany({
        where: { OR: [{ userId: id }, { actorId: id }] },
      });
      await prisma.user.delete({ where: { id } }).catch(() => undefined);
    }
  });

  it("notifies same-entity researchers when a colleague joins", async () => {
    const first = await notifyEntityPeersOfNewResearcher(actorId);
    assert.equal(first.created, 2);
    assert.equal(first.attempted, 2);

    const notes = await prisma.notification.findMany({
      where: {
        userId: { in: [sameCollegePeerId, sameDeptPeerId] },
        type: "PEER_RESEARCHER_JOINED",
      },
    });
    assert.equal(notes.length, 2);
    assert.ok(notes.every((n) => n.actorId === actorId));
    assert.ok(notes.every((n) => n.link?.startsWith("/cv/")));
    assert.ok(notes.every((n) => n.body?.includes("باحث جديد")));
    assert.ok(notes.every((n) => n.body?.includes(ENTITY)));

    const skipped = await prisma.notification.count({
      where: {
        userId: { in: [actorId, otherCollegeId, inactivePeerId, adminId] },
        type: "PEER_RESEARCHER_JOINED",
      },
    });
    assert.equal(skipped, 0);

    const second = await notifyEntityPeersOfNewResearcher(actorId);
    assert.equal(second.created, 0);
    assert.equal(second.skipped, 2);
  });

  it("notifies same-entity researchers when a colleague adds an activity", async () => {
    const first = await notifyEntityPeersOfActivityAdded({
      actorId,
      kind: "research",
      recordId: `research-${RUN_ID}`,
      itemTitle: "دراسة اختبار",
    });
    assert.equal(first.created, 2);

    const notes = await prisma.notification.findMany({
      where: {
        userId: { in: [sameCollegePeerId, sameDeptPeerId] },
        type: "PEER_ACTIVITY_ADDED",
      },
    });
    assert.equal(notes.length, 2);
    assert.ok(notes.every((n) => n.body?.includes("دراسة اختبار")));
    assert.ok(notes.every((n) => n.title === "نشاط جديد في كليتك"));

    const outsider = await prisma.notification.count({
      where: { userId: otherCollegeId, type: "PEER_ACTIVITY_ADDED" },
    });
    assert.equal(outsider, 0);

    const second = await notifyEntityPeersOfActivityAdded({
      actorId,
      kind: "research",
      recordId: `research-${RUN_ID}`,
      itemTitle: "دراسة اختبار",
    });
    assert.equal(second.created, 0);
    assert.equal(second.skipped, 2);
  });
});
