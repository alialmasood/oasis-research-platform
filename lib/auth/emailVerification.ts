import { SignJWT, jwtVerify } from "jose";
import { prisma } from "@/lib/db";
import { sendMail, type SendMailInput, type SendMailResult } from "@/lib/mail/send";
import { isSmtpConfigured } from "@/lib/mail/smtp";
import { renderEmailVerificationEmail } from "@/lib/mail/templates/email-verification";
import { getAppBaseUrl } from "./passwordResetConfig";
import { consumeRateLimit } from "./rateLimit";
import { getSessionSecret } from "./sessionSecret";

const PURPOSE = "email-verification";
const TTL_HOURS = 48;

/**
 * معطّل حالياً بقرار إدارة المنصة: الحساب الجديد يعمل فور التسجيل.
 * للتفعيل لاحقاً: EMAIL_VERIFICATION_ENABLED=true مع SMTP_* وAPP_BASE_URL والترحيل 017.
 */
export function isEmailVerificationEnabled(): boolean {
  const raw = process.env.EMAIL_VERIFICATION_ENABLED?.trim().toLowerCase();
  return ["1", "true", "yes", "on"].includes(raw ?? "");
}

/** لا نقبل تسجيلاً لا يمكن تأكيده: يلزم SMTP وعنوان المنصة. */
export function canSendVerificationEmail(): boolean {
  return isSmtpConfigured() && getAppBaseUrl() !== null;
}

export async function createEmailVerificationToken(user: {
  id: string;
  email: string;
}): Promise<string> {
  return new SignJWT({ purpose: PURPOSE, email: user.email })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(`${TTL_HOURS}h`)
    .sign(getSessionSecret());
}

async function isTokenFor(
  token: string | undefined,
  user: { id: string; email: string }
): Promise<boolean> {
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, getSessionSecret(), {
      algorithms: ["HS256"],
    });
    return (
      payload.purpose === PURPOSE &&
      payload.sub === user.id &&
      payload.email === user.email
    );
  } catch {
    return false;
  }
}

export async function isPendingVerification(userId: string): Promise<boolean> {
  if (!isEmailVerificationEnabled()) return false;
  const row = await prisma.emailVerification.findUnique({ where: { userId } });
  return row !== null && row.verifiedAt === null;
}

/**
 * يُستدعى بعد ثبوت كلمة المرور فقط. التفعيل يحتاج الاثنين معاً: الرابط (صندوق البريد)
 * وكلمة المرور (صاحب التسجيل) — فلا يفعّل صاحب البريد حساباً سجّله غيره باسمه.
 */
export async function verifyPendingUser(
  user: { id: string; email: string },
  token: string | undefined
): Promise<boolean> {
  if (!(await isTokenFor(token, user))) return false;
  return prisma.$transaction(async (tx) => {
    const claimed = await tx.emailVerification.updateMany({
      where: { userId: user.id, verifiedAt: null },
      data: { verifiedAt: new Date() },
    });
    if (claimed.count !== 1) return false;
    await tx.user.update({ where: { id: user.id }, data: { isActive: true } });
    return true;
  }).then(async (activated) => {
    if (activated) {
      const { notifyEntityPeersOfNewResearcherSafe } = await import(
        "@/lib/notifications/peerEntityNotifications"
      );
      await notifyEntityPeersOfNewResearcherSafe(user.id);
    }
    return activated;
  });
}

export type VerificationSendOutcome = "sent" | "rate_limited" | "failed";

export async function sendVerificationEmail(
  user: { id: string; email: string; name: string | null },
  deps: { sendMail?: (input: SendMailInput) => Promise<SendMailResult> } = {}
): Promise<VerificationSendOutcome> {
  const baseUrl = getAppBaseUrl();
  if (!baseUrl) return "failed";

  const maxPerHour = Number(process.env.EMAIL_VERIFICATION_MAX_EMAILS_PER_HOUR);
  const rules = [
    { action: "emailverify.email.1m", bucketKey: user.email, windowMs: 60_000, maxCount: 1 },
    { action: "emailverify.email.1h", bucketKey: user.email, windowMs: 3_600_000, maxCount: 5 },
    {
      action: "emailverify.global.1h",
      bucketKey: "global",
      windowMs: 3_600_000,
      maxCount: maxPerHour > 0 ? Math.floor(maxPerHour) : 100,
    },
  ];
  for (const rule of rules) {
    if (!(await consumeRateLimit(rule)).allowed) return "rate_limited";
  }

  const token = await createEmailVerificationToken(user);
  const mail = renderEmailVerificationEmail({
    verifyUrl: `${baseUrl}/login?verify=${encodeURIComponent(token)}`,
    ttlHours: TTL_HOURS,
    recipientName: user.name,
    logoUrl: `${baseUrl}/uob-logo.png`,
  });
  const result = await (deps.sendMail ?? sendMail)({ to: user.email, ...mail });
  if (!result.ok) {
    console.error("[email-verification] send failed", { code: result.code });
    return "failed";
  }
  return "sent";
}
