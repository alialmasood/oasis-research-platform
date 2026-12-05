import { z } from "zod";
import { NOTIFICATION_SOURCES } from "./types";
import {
  KNOWN_NOTIFICATION_TYPES,
  NOTIFICATION_SEARCH_MAX,
  NOTIFICATION_SEARCH_MIN,
} from "./catalog";

export const DEFAULT_NOTIFICATION_LIMIT = 20;
export const MAX_NOTIFICATION_LIMIT = 50;
export const NOTIFICATION_TITLE_MAX = 200;
export const NOTIFICATION_BODY_MAX = 2000;
export const NOTIFICATION_TYPE_MAX = 80;
export const NOTIFICATION_SOURCE_MAX = 40;
export const NOTIFICATION_DEDUPE_MAX = 191;
export const NOTIFICATION_LINK_MAX = 500;

const cuidLike = z.string().min(1).max(64);

const emptyToUndefined = (value: unknown) =>
  value === "" || value == null ? undefined : value;

const ymdDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "تاريخ غير صالح")
  .refine((value) => {
    const [y, m, d] = value.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return (
      dt.getUTCFullYear() === y &&
      dt.getUTCMonth() === m - 1 &&
      dt.getUTCDate() === d
    );
  }, "تاريخ غير صالح");

export const createNotificationSchema = z.object({
  userId: cuidLike,
  type: z.string().trim().min(1).max(NOTIFICATION_TYPE_MAX),
  title: z.string().trim().min(1).max(NOTIFICATION_TITLE_MAX),
  body: z.string().trim().max(NOTIFICATION_BODY_MAX).nullable().optional(),
  link: z.string().trim().max(NOTIFICATION_LINK_MAX).nullable().optional(),
  actorId: cuidLike.nullable().optional(),
  source: z
    .string()
    .trim()
    .max(NOTIFICATION_SOURCE_MAX)
    .nullable()
    .optional()
    .refine(
      (value) =>
        value == null ||
        value === "" ||
        (NOTIFICATION_SOURCES as readonly string[]).includes(value) ||
        /^[A-Z][A-Z0-9_]{0,39}$/.test(value),
      "مصدر الإشعار غير صالح"
    ),
  dedupeKey: z.string().trim().min(1).max(NOTIFICATION_DEDUPE_MAX).nullable().optional(),
  metadata: z.unknown().nullable().optional(),
});

export const listNotificationsQuerySchema = z
  .object({
    // Pretreat empty query strings so coerce/default never receive "".
    limit: z.preprocess(
      emptyToUndefined,
      z.coerce
        .number()
        .int()
        .min(1)
        .max(MAX_NOTIFICATION_LIMIT)
        .default(DEFAULT_NOTIFICATION_LIMIT)
    ),
    cursor: z.preprocess(
      emptyToUndefined,
      z.string().trim().min(1).max(512).optional()
    ),
    unreadOnly: z.preprocess(
      emptyToUndefined,
      z
        .union([z.literal("true"), z.literal("false"), z.boolean()])
        .optional()
        .transform((value) => value === true || value === "true")
    ),
    readState: z.preprocess(
      emptyToUndefined,
      z.enum(["all", "unread", "read"]).optional()
    ),
    type: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .trim()
        .min(1)
        .max(NOTIFICATION_TYPE_MAX)
        .refine(
          (value) => (KNOWN_NOTIFICATION_TYPES as readonly string[]).includes(value),
          "نوع إشعار غير مدعوم"
        )
        .optional()
    ),
    q: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .trim()
        .min(NOTIFICATION_SEARCH_MIN)
        .max(NOTIFICATION_SEARCH_MAX)
        .optional()
    ),
    from: z.preprocess(emptyToUndefined, ymdDate.optional()),
    to: z.preprocess(emptyToUndefined, ymdDate.optional()),
  })
  .superRefine((data, ctx) => {
    if (data.from && data.to && data.from > data.to) {
      ctx.addIssue({
        code: "custom",
        message: "تاريخ البداية يجب أن يسبق تاريخ النهاية",
        path: ["from"],
      });
    }
  });

export const notificationIdSchema = cuidLike;
