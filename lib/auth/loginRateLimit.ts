import { createHash } from "crypto";
import { prisma } from "@/lib/db";
import {
  consumeRateLimit,
  extractTrustedClientIp,
  hashIpForStorage,
} from "./rateLimit";

const WINDOW_MS = 15 * 60_000;

/**
 * حدود محاولات الدخول لكل 15 دقيقة:
 * - حساب + عنوان: يوقف التخمين دون أن يقفل الحساب على صاحبه من جهاز آخر.
 * - حساب: سقف للهجوم الموزّع على عناوين كثيرة.
 * - عنوان: مرتفع لأن الجامعة تشترك بعنوان واحد.
 */
export const LOGIN_LIMITS = {
  accountFromIp: 10,
  account: 50,
  ip: 150,
} as const;

export const LOGIN_LIMIT_MESSAGE =
  "محاولات دخول كثيرة. يرجى الانتظار 15 دقيقة ثم المحاولة مرة أخرى.";

type Attempt = {
  allowed: boolean;
  /** بعد دخول ناجح: لا تُحسب المحاولة على المستخدم. */
  succeeded: () => Promise<void>;
};

/** يُستدعى قبل فحص كلمة المرور كي لا تتجاوز الطلبات المتزامنة الحد. */
export async function registerLoginAttempt(input: {
  scope: "user" | "superadmin";
  identifier: string;
  headers: Headers;
}): Promise<Attempt> {
  const account = createHash("sha256")
    .update(input.identifier.trim().toLowerCase())
    .digest("hex");
  const ip = hashIpForStorage(extractTrustedClientIp(input.headers));
  const pairKey = `${account}:${ip ?? "unknown"}`;

  const rules = [
    { action: `login.${input.scope}.pair.15m`, bucketKey: pairKey, maxCount: LOGIN_LIMITS.accountFromIp },
    { action: `login.${input.scope}.account.15m`, bucketKey: account, maxCount: LOGIN_LIMITS.account },
    ...(ip
      ? [{ action: `login.${input.scope}.ip.15m`, bucketKey: ip, maxCount: LOGIN_LIMITS.ip }]
      : []),
  ];

  let allowed = true;
  const consumed: typeof rules = [];
  for (const rule of rules) {
    const result = await consumeRateLimit({ ...rule, windowMs: WINDOW_MS });
    consumed.push(rule);
    if (!result.allowed) {
      allowed = false;
      break; // المحاولة المرفوضة لا تستهلك حصة الحساب كله.
    }
  }

  return {
    allowed,
    succeeded: async () => {
      const windowStart = new Date(Math.floor(Date.now() / WINDOW_MS) * WINDOW_MS);
      const [pair, ...shared] = consumed;
      await prisma.authRateLimit.deleteMany({
        where: { action: pair!.action, bucketKey: pair!.bucketKey },
      });
      for (const rule of shared) {
        await prisma.authRateLimit.updateMany({
          where: {
            action: rule.action,
            bucketKey: rule.bucketKey,
            windowStart,
            count: { gt: 0 },
          },
          data: { count: { decrement: 1 } },
        });
      }
    },
  };
}
