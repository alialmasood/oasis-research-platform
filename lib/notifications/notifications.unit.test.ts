import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildDedupeKey, parseDedupeKey } from "./dedupe";
import { sanitizeInternalLink } from "./links";
import { decodeCursor } from "./service";
import { NotificationError } from "./errors";
import { createNotificationSchema, listNotificationsQuerySchema } from "./validation";

describe("notifications dedupe", () => {
  it("builds recipient-scoped keys", () => {
    assert.equal(
      buildDedupeKey("DIRECT_MESSAGE", "msg1", "user1"),
      "DIRECT_MESSAGE:msg1:user1"
    );
  });

  it("parses keys with typed event names containing underscores", () => {
    const parsed = parseDedupeKey("COLLABORATION_JOIN_APPROVED:req1:user2");
    assert.deepEqual(parsed, {
      eventType: "COLLABORATION_JOIN_APPROVED",
      eventId: "req1",
      recipientId: "user2",
    });
  });
});

describe("notifications links", () => {
  it("allows internal paths only", () => {
    assert.equal(sanitizeInternalLink("/researcher/communication"), "/researcher/communication");
    assert.equal(sanitizeInternalLink("https://evil.example"), null);
    assert.equal(sanitizeInternalLink("//evil.example"), null);
    assert.equal(sanitizeInternalLink("javascript:alert(1)"), null);
    assert.equal(sanitizeInternalLink("/researcher?x=1"), "/researcher?x=1");
  });
});

describe("notifications cursor", () => {
  it("round-trips and rejects invalid values", () => {
    const createdAt = new Date("2024-01-02T03:04:05.000Z");
    const encoded = Buffer.from(`${createdAt.toISOString()}|abc123`, "utf8").toString(
      "base64url"
    );
    const decoded = decodeCursor(encoded);
    assert.equal(decoded.id, "abc123");
    assert.equal(decoded.createdAt.toISOString(), createdAt.toISOString());
    assert.throws(() => decodeCursor("%%%"), NotificationError);
  });
});

describe("notifications validation", () => {
  it("validates create payload", () => {
    const ok = createNotificationSchema.safeParse({
      userId: "clxxxxxxxxxxxxxxxxxxxxxx",
      type: "DIRECT_MESSAGE",
      title: "رسالة جديدة",
      source: "MESSAGING",
    });
    assert.equal(ok.success, true);

    const bad = createNotificationSchema.safeParse({
      userId: "",
      type: "DIRECT_MESSAGE",
      title: "",
    });
    assert.equal(bad.success, false);
  });

  it("parses list query defaults", () => {
    const parsed = listNotificationsQuerySchema.parse({});
    assert.equal(parsed.limit, 20);
    assert.equal(parsed.unreadOnly, false);
  });

  it("accepts limit=10 and empty optional query strings", () => {
    const withLimit = listNotificationsQuerySchema.safeParse({ limit: "10" });
    assert.equal(withLimit.success, true);
    if (withLimit.success) assert.equal(withLimit.data.limit, 10);

    const emptyOptional = listNotificationsQuerySchema.safeParse({
      limit: "",
      cursor: "",
      unreadOnly: "",
    });
    assert.equal(emptyOptional.success, true);
    if (emptyOptional.success) {
      assert.equal(emptyOptional.data.limit, 20);
      assert.equal(emptyOptional.data.unreadOnly, false);
    }
  });

  it("validates center filters and rejects invalid combos", () => {
    const ok = listNotificationsQuerySchema.safeParse({
      readState: "unread",
      type: "DIRECT_MESSAGE",
      q: "رسالة",
      from: "2026-01-01",
      to: "2026-01-31",
      limit: "20",
    });
    assert.equal(ok.success, true);

    const badType = listNotificationsQuerySchema.safeParse({ type: "UNKNOWN_TYPE" });
    assert.equal(badType.success, false);

    const badRange = listNotificationsQuerySchema.safeParse({
      from: "2026-02-01",
      to: "2026-01-01",
    });
    assert.equal(badRange.success, false);

    const badDate = listNotificationsQuerySchema.safeParse({ from: "2026-13-40" });
    assert.equal(badDate.success, false);

    const longSearch = listNotificationsQuerySchema.safeParse({
      q: "أ".repeat(101),
    });
    assert.equal(longSearch.success, false);
  });
});

describe("notifications catalog labels", () => {
  it("labels known types and falls back safely", async () => {
    const { notificationTypeLabelAr } = await import("./catalog");
    assert.equal(notificationTypeLabelAr("DIRECT_MESSAGE"), "رسالة مباشرة");
    assert.equal(notificationTypeLabelAr("COLLABORATION_JOIN_APPROVED"), "قبول انضمام");
    assert.equal(notificationTypeLabelAr("ADMIN_ANNOUNCEMENT"), "إشعار إداري");
    assert.equal(notificationTypeLabelAr("ADMIN_PRIVATE"), "إشعار خاص");
    assert.equal(notificationTypeLabelAr("PEER_RESEARCHER_JOINED"), "زميل جديد");
    assert.equal(notificationTypeLabelAr("PEER_ACTIVITY_ADDED"), "نشاط زميل");
    assert.equal(notificationTypeLabelAr("ADMIN_RESEARCHER_JOINED"), "تسجيل جديد");
    assert.equal(notificationTypeLabelAr("ADMIN_ACTIVITY_ADDED"), "نشاط جديد");
    assert.equal(notificationTypeLabelAr("ENTITY_RESEARCHER_JOINED"), "تسجيل في التشكيل");
    assert.equal(notificationTypeLabelAr("ENTITY_ACTIVITY_ADDED"), "نشاط في التشكيل");
    assert.equal(notificationTypeLabelAr("SOMETHING_NEW"), "إشعار");
  });
});

describe("notifications Baghdad datetime", () => {
  it("maps calendar days to Asia/Baghdad bounds and groups today/yesterday", async () => {
    const {
      baghdadDayStart,
      baghdadDayEnd,
      formatYmdInBaghdad,
      dateGroupLabelAr,
    } = await import("./datetime");

    const start = baghdadDayStart("2026-03-15");
    const end = baghdadDayEnd("2026-03-15");
    assert.equal(start.toISOString(), "2026-03-14T21:00:00.000Z");
    assert.equal(end.toISOString(), "2026-03-15T20:59:59.999Z");

    // 2026-03-15 01:00 Baghdad == 2026-03-14 22:00 UTC
    const earlyBaghdad = new Date("2026-03-14T22:00:00.000Z");
    assert.equal(formatYmdInBaghdad(earlyBaghdad), "2026-03-15");

    const now = new Date("2026-03-15T10:00:00.000Z"); // 13:00 Baghdad
    assert.equal(dateGroupLabelAr("2026-03-15T08:00:00.000Z", now), "اليوم");
    assert.equal(dateGroupLabelAr("2026-03-14T10:00:00.000Z", now), "أمس");
  });
});
