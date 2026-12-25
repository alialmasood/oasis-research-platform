import { createHash, randomBytes } from "crypto";
import { prisma } from "@/lib/db";
import { getSessionSecretText } from "./sessionSecret";

export type RateLimitRule = {
  action: string;
  bucketKey: string;
  windowMs: number;
  maxCount: number;
};

/** Namespaces مستقلة — لا تُعاد استخدام عدّادات الإرسال القديمة */
export const RATE_ACTIONS = {
  // المستوى الأول: حماية الطلبات (قبل البحث عن المستخدم)
  REQ_IP_15M: "pwdreset.req.ip.15m",
  REQ_EMAIL_1M: "pwdreset.req.email.1m",
  REQ_EMAIL_15M: "pwdreset.req.email.15m",
  // المستوى الثاني: حماية إرسال الحساب المؤهل (بعد الأهلية)
  SEND_USER_1M: "pwdreset.send.user.1m",
  SEND_USER_1H: "pwdreset.send.user.1h",
  SEND_GLOBAL_1H: "pwdreset.send.global.1h",
  // حماية مسارات التحقق/التعيين
  RESET_TOKEN_15M: "pwdreset.reset.token.15m",
  RESET_IP_15M: "pwdreset.reset.ip.15m",
} as const;

export const RATE_LIMITS = {
  /** شبكة جامعية مشتركة — حد أعلى من الأجهزة الفردية */
  reqIpPer15m: 40,
  /** حماية من إغراق البحث لنفس البريد */
  reqEmailPer1m: 5,
  reqEmailPer15m: 20,
  /** إرسال فعلي لحساب مؤهل */
  sendUserPer1m: 1,
  sendUserPer1h: 3,
  /** تحقق/تعيين كلمة المرور */
  resetTokenPer15m: 20,
  resetIpPer15m: 40,
} as const;

function truncateWindowStart(now: Date, windowMs: number): Date {
  const ms = Math.floor(now.getTime() / windowMs) * windowMs;
  return new Date(ms);
}

/**
 * زيادة عدّاد نافذة زمنية بصورة ذرية في PostgreSQL.
 * يعيد false إذا تجاوز العدد الحد المسموح.
 */
export async function consumeRateLimit(rule: RateLimitRule): Promise<{
  allowed: boolean;
  count: number;
}> {
  const windowStart = truncateWindowStart(new Date(), rule.windowMs);
  const id = `rl_${randomBytes(12).toString("hex")}`;

  const rows = await prisma.$queryRaw<Array<{ count: number }>>`
    INSERT INTO auth_rate_limits (id, action, bucket_key, window_start, count, updated_at)
    VALUES (${id}, ${rule.action}, ${rule.bucketKey}, ${windowStart}, 1, CURRENT_TIMESTAMP)
    ON CONFLICT (action, bucket_key, window_start)
    DO UPDATE SET
      count = auth_rate_limits.count + 1,
      updated_at = CURRENT_TIMESTAMP
    RETURNING count
  `;

  const count = Number(rows[0]?.count ?? 0);
  return { allowed: count <= rule.maxCount, count };
}

export function hashIpForStorage(ip: string | null): string | null {
  if (!ip) return null;
  const salt = getSessionSecretText();
  return createHash("sha256").update(`${salt}|${ip}`).digest("hex");
}

/**
 * استخراج IP خلف Cloudflare Tunnel فقط عند وجود علامة موثوقة.
 * لا نثق بترويسات يرسلها العميل مباشرة دون سياق CF.
 */
export function extractTrustedClientIp(headers: Headers): string | null {
  const cfIp = headers.get("cf-connecting-ip")?.trim();
  const cfRay = headers.get("cf-ray")?.trim();
  if (cfIp && cfRay) {
    return cfIp;
  }
  return null;
}

/**
 * المستوى الأول — حماية الطلبات قبل البحث عن المستخدم.
 * منفصل تمامًا عن حصص إرسال البريد للحسابات المؤهلة.
 */
export async function enforcePasswordResetRequestProtection(input: {
  emailKey: string;
  ipHash: string | null;
}): Promise<boolean> {
  if (input.ipHash) {
    const ipWindow = await consumeRateLimit({
      action: RATE_ACTIONS.REQ_IP_15M,
      bucketKey: `ip:${input.ipHash}`,
      windowMs: 15 * 60_000,
      maxCount: RATE_LIMITS.reqIpPer15m,
    });
    if (!ipWindow.allowed) return false;
  }

  const emailBurst = await consumeRateLimit({
    action: RATE_ACTIONS.REQ_EMAIL_1M,
    bucketKey: `email:${input.emailKey}`,
    windowMs: 60_000,
    maxCount: RATE_LIMITS.reqEmailPer1m,
  });
  if (!emailBurst.allowed) return false;

  const emailWindow = await consumeRateLimit({
    action: RATE_ACTIONS.REQ_EMAIL_15M,
    bucketKey: `email:${input.emailKey}`,
    windowMs: 15 * 60_000,
    maxCount: RATE_LIMITS.reqEmailPer15m,
  });
  if (!emailWindow.allowed) return false;

  return true;
}

/**
 * المستوى الثاني — حماية إرسال الاستعادة بعد ثبوت أهلية الحساب.
 * المفتاح الأساسي: User ID (لا يعتمد على عدّادات البريد القديمة).
 */
export async function enforceEligibleAccountSendProtection(input: {
  userId: string;
}): Promise<boolean> {
  const burst = await consumeRateLimit({
    action: RATE_ACTIONS.SEND_USER_1M,
    bucketKey: `user:${input.userId}`,
    windowMs: 60_000,
    maxCount: RATE_LIMITS.sendUserPer1m,
  });
  if (!burst.allowed) return false;

  const hour = await consumeRateLimit({
    action: RATE_ACTIONS.SEND_USER_1H,
    bucketKey: `user:${input.userId}`,
    windowMs: 60 * 60_000,
    maxCount: RATE_LIMITS.sendUserPer1h,
  });
  if (!hour.allowed) return false;

  return true;
}

export async function enforceResetPasswordLimits(input: {
  tokenFingerprint: string;
  ipHash: string | null;
}): Promise<boolean> {
  const tokenWindow = await consumeRateLimit({
    action: RATE_ACTIONS.RESET_TOKEN_15M,
    bucketKey: `token:${input.tokenFingerprint}`,
    windowMs: 15 * 60_000,
    maxCount: RATE_LIMITS.resetTokenPer15m,
  });
  if (!tokenWindow.allowed) return false;

  if (input.ipHash) {
    const ipWindow = await consumeRateLimit({
      action: RATE_ACTIONS.RESET_IP_15M,
      bucketKey: `ip:${input.ipHash}`,
      windowMs: 15 * 60_000,
      maxCount: RATE_LIMITS.resetIpPer15m,
    });
    if (!ipWindow.allowed) return false;
  }

  return true;
}

export async function consumeGlobalPasswordResetEmailQuota(
  maxPerHour: number
): Promise<boolean> {
  const result = await consumeRateLimit({
    action: RATE_ACTIONS.SEND_GLOBAL_1H,
    bucketKey: "global",
    windowMs: 60 * 60_000,
    maxCount: maxPerHour,
  });
  return result.allowed;
}
