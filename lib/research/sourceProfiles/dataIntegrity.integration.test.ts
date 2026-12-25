/** يحتاج DATABASE_URL لقاعدة اختبار (ينشئ مستخدماً مؤقتاً ويحذفه). */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, beforeEach, describe, it } from "node:test";
import { prisma } from "@/lib/db";
import { tryAcquireSourceLock, writeSourceCache } from "./cache";
import {
  getOrcidExtractedPublicationsForPlatform,
  readIndependentSourceProfiles,
} from "./reader";
import { syncIndependentSource } from "./sync";

const ORCID = "0000-0002-1825-0097";
const SCHOLAR = "NpZtww0AAAAJ";
const TITLE = "Deep learning methods for water quality prediction";
const realFetch = globalThis.fetch;
let userId = "";
let orcidDown = false;
let onFetch: (() => Promise<void>) | null = null;

const orcidView = async () =>
  (await readIndependentSourceProfiles(userId)).sources.find(
    (s) => s.source === "ORCID"
  )!;
const syncOrcid = () =>
  syncIndependentSource({ userId, source: "ORCID", trigger: "MANUAL" });
const workCount = async () => {
  const { payload } = await orcidView();
  return payload?.source === "ORCID" ? payload.works.length : null;
};

before(async () => {
  globalThis.fetch = async (input) => {
    if (onFetch) await onFetch();
    if (orcidDown) return new Response("", { status: 503 });
    if (/works\/\d/.test(String(input))) return Response.json({ bulk: [] });
    return Response.json({
      group: [
        {
          "work-summary": [
            {
              "put-code": 1,
              title: { title: { value: TITLE } },
              "publication-date": { year: { value: "2023" } },
              "external-ids": {
                "external-id": [
                  { "external-id-type": "doi", "external-id-value": "10.1/a" },
                ],
              },
            },
          ],
        },
      ],
    });
  };
  const user = await prisma.user.create({
    data: {
      email: `integrity-${randomUUID()}@example.test`,
      passwordHash: "x",
      fullNameAr: "اختبار",
      fullNameEn: "Test",
      isActive: true,
      researcherLinks: {
        create: {
          orcid: ORCID,
          googleScholar: `https://scholar.google.com/citations?user=${SCHOLAR}`,
        },
      },
    },
  });
  userId = user.id;
});
beforeEach(async () => {
  orcidDown = false;
  onFetch = null;
  await prisma.researcherSourceProfileCache.deleteMany({ where: { userId } });
});
after(async () => {
  globalThis.fetch = realFetch;
  if (userId) await prisma.user.delete({ where: { id: userId } });
  await prisma.$disconnect();
});

describe("source profile data integrity", () => {
  it("a failed refresh never erases good data", async () => {
    await syncOrcid();
    orcidDown = true;
    const result = await syncOrcid();
    assert.equal(result.ok, false);
    assert.equal(await workCount(), 1);
    assert.equal((await orcidView()).syncing, false);
  });

  it("expired data is still counted in the platform", async () => {
    await syncOrcid();
    await prisma.researcherSourceProfileCache.updateMany({
      where: { userId },
      data: { expiresAt: new Date(1) },
    });
    assert.equal((await orcidView()).status, "STALE");
    assert.equal((await getOrcidExtractedPublicationsForPlatform(userId)).length, 1);
  });

  it("the same paper in ORCID and Scholar is counted once", async () => {
    await syncOrcid();
    await writeSourceCache({
      userId,
      source: "GOOGLE_SCHOLAR",
      externalId: SCHOLAR,
      status: "READY",
      payload: {
        source: "GOOGLE_SCHOLAR",
        externalId: SCHOLAR,
        publications: [
          { title: TITLE, year: 2023, authors: null, venue: null, citedBy: 5, url: null },
        ],
      } as never,
      errorCode: null,
      errorMessage: null,
      fetchedAt: new Date(),
      expiresAt: new Date(Date.now() + 60_000),
      lockOwnerToken: "",
    });
    const items = await getOrcidExtractedPublicationsForPlatform(userId);
    assert.equal(items.length, 1);
    assert.equal(items[0]!.citedByCount, 5);
  });

  it("only one concurrent sync gets the lock", async () => {
    const lock = (n: number) =>
      tryAcquireSourceLock({
        userId,
        source: "ORCID",
        externalId: ORCID,
        lockOwnerToken: `t${n}`,
        lockTtlMs: 60_000,
      });
    for (const round of [0, 10]) {
      const results = await Promise.all([1, 2, 3, 4, 5].map((n) => lock(round + n)));
      assert.equal(results.filter((r) => r === "acquired").length, 1);
      await prisma.researcherSourceProfileCache.updateMany({
        where: { userId },
        data: { lockOwnerToken: null, lockExpiresAt: null },
      });
    }
  });

  it("a sync that lost its lock does not overwrite newer data", async () => {
    onFetch = async () => {
      onFetch = null;
      await prisma.researcherSourceProfileCache.updateMany({
        where: { userId },
        data: { lockOwnerToken: "newer", externalId: "0000-0001-5109-3700" },
      });
    };
    await syncOrcid();
    const row = await prisma.researcherSourceProfileCache.findFirst({ where: { userId } });
    assert.equal(row?.externalId, "0000-0001-5109-3700");
    assert.equal(row?.lockOwnerToken, "newer");
  });
});
