import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createHash, randomBytes } from "node:crypto";
import "dotenv/config";
import { prisma } from "@/lib/db";
import {
  notifyAdminsOfActivityAdded,
  notifyAdminsOfNewResearcher,
} from "./adminActivityNotifications";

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
const ENTITY = `كلية إدارة ${RUN_ID}`;

async function createUser(opts: {
  email: string;
  name: string;
  entity?: string | null;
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
      entity: opts.entity ?? null,
      department: opts.department ?? null,
    },
    select: { id: true },
  });
}

describe("admin activity notifications", () => {
  let actorId = "";
  let pendingId = "";
  let adminId = "";
  let inactiveAdminId = "";
  let researcherId = "";

  before(async () => {
    assertLocalDatabaseUrl();

    const actor = await createUser({
      email: `admin-act-actor-${RUN_ID}@example.invalid`,
      name: "باحث الإدارة",
      entity: ENTITY,
      department: "الكيمياء",
    });
    const pending = await createUser({
      email: `admin-act-pending-${RUN_ID}@example.invalid`,
      name: "باحث معلّق",
      entity: ENTITY,
      department: "الفيزياء",
      isActive: false,
    });
    const admin = await createUser({
      email: `admin-act-admin-${RUN_ID}@example.invalid`,
      name: "مدير النظام",
      role: "ADMIN",
    });
    const inactiveAdmin = await createUser({
      email: `admin-act-off-${RUN_ID}@example.invalid`,
      name: "مدير غير نشط",
      role: "ADMIN",
      isActive: false,
    });
    const researcher = await createUser({
      email: `admin-act-peer-${RUN_ID}@example.invalid`,
      name: "باحث آخر",
      entity: ENTITY,
      department: "الكيمياء",
    });

    actorId = actor.id;
    pendingId = pending.id;
    adminId = admin.id;
    inactiveAdminId = inactiveAdmin.id;
    researcherId = researcher.id;
  });

  after(async () => {
    const userIds = [actorId, pendingId, adminId, inactiveAdminId, researcherId].filter(Boolean);
    for (const id of userIds) {
      await prisma.notification.deleteMany({
        where: { OR: [{ userId: id }, { actorId: id }] },
      });
      await prisma.user.delete({ where: { id } }).catch(() => undefined);
    }
  });

  it("notifies active admins when a researcher registers", async () => {
    const first = await notifyAdminsOfNewResearcher(actorId);
    assert.ok(first.created >= 1);

    const notes = await prisma.notification.findMany({
      where: { userId: adminId, type: "ADMIN_RESEARCHER_JOINED", actorId },
    });
    assert.equal(notes.length, 1);
    assert.equal(notes[0]?.title, "تسجيل باحث جديد");
    assert.equal(notes[0]?.link, `/admin/faculty/${actorId}`);
    assert.ok(notes[0]?.body?.includes("باحث الإدارة"));
    assert.ok(notes[0]?.body?.includes(ENTITY));
    assert.ok(notes[0]?.body?.includes("الكيمياء"));

    const skipped = await prisma.notification.count({
      where: {
        userId: { in: [actorId, researcherId, inactiveAdminId] },
        type: "ADMIN_RESEARCHER_JOINED",
      },
    });
    assert.equal(skipped, 0);

    const second = await notifyAdminsOfNewResearcher(actorId);
    assert.equal(second.created, 0);
  });

  it("notifies admins of a pending registration", async () => {
    const result = await notifyAdminsOfNewResearcher(pendingId);
    assert.ok(result.created >= 1);

    const note = await prisma.notification.findFirst({
      where: { userId: adminId, type: "ADMIN_RESEARCHER_JOINED", actorId: pendingId },
    });
    assert.ok(note?.body?.includes("بانتظار تأكيد البريد"));
  });

  it("notifies active admins when a researcher adds an activity", async () => {
    const first = await notifyAdminsOfActivityAdded({
      actorId,
      kind: "research",
      recordId: `admin-research-${RUN_ID}`,
      itemTitle: "بحث للإدارة",
    });
    assert.ok(first.created >= 1);

    const notes = await prisma.notification.findMany({
      where: { userId: adminId, type: "ADMIN_ACTIVITY_ADDED", actorId },
    });
    assert.equal(notes.length, 1);
    assert.equal(notes[0]?.title, "نشاط أكاديمي جديد");
    assert.equal(notes[0]?.link, `/admin/faculty/${actorId}`);
    assert.ok(notes[0]?.body?.includes("بحث للإدارة"));
    assert.ok(notes[0]?.body?.includes(ENTITY));

    const researcherNotes = await prisma.notification.count({
      where: { userId: researcherId, type: "ADMIN_ACTIVITY_ADDED" },
    });
    assert.equal(researcherNotes, 0);

    const second = await notifyAdminsOfActivityAdded({
      actorId,
      kind: "research",
      recordId: `admin-research-${RUN_ID}`,
      itemTitle: "بحث للإدارة",
    });
    assert.equal(second.created, 0);
  });
});
