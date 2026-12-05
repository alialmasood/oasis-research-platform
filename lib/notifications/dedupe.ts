import { NotificationError } from "./errors";

/**
 * Build a recipient-scoped dedupe key.
 * Example: DIRECT_MESSAGE:<messageId>:<recipientId>
 */
export function buildDedupeKey(
  eventType: string,
  eventId: string,
  recipientId: string
): string {
  const type = eventType.trim();
  const event = eventId.trim();
  const recipient = recipientId.trim();
  if (!type || !event || !recipient) {
    throw new NotificationError("VALIDATION", "مفتاح منع التكرار غير مكتمل");
  }
  return `${type}:${event}:${recipient}`;
}

export function parseDedupeKey(dedupeKey: string): {
  eventType: string;
  eventId: string;
  recipientId: string;
} | null {
  const parts = dedupeKey.split(":");
  if (parts.length < 3) return null;
  const recipientId = parts[parts.length - 1] ?? "";
  const eventId = parts[parts.length - 2] ?? "";
  const eventType = parts.slice(0, -2).join(":");
  if (!eventType || !eventId || !recipientId) return null;
  return { eventType, eventId, recipientId };
}
