import { createHash, randomBytes, timingSafeEqual } from "crypto";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { sendMail, type SendMailResult } from "@/lib/mail/send";
import { renderPasswordResetEmail } from "@/lib/mail/templates/password-reset";
import { isSmtpConfigured } from "@/lib/mail/smtp";
import {
  PASSWORD_RESET_GENERIC_MESSAGE,
  PASSWORD_RESET_MAX_BYTES,
  PASSWORD_RESET_MIN_LENGTH,
  getAppBaseUrl,
  getPasswordResetMaxEmailsPerHour,
  getPasswordResetTtlMinutes,
  isPasswordResetEnabled,
} from "./passwordResetConfig";
import {
  consumeGlobalPasswordResetEmailQuota,
  enforceEligibleAccountSendProtection,
  enforcePasswordResetRequestProtection,
  enforceResetPasswordLimits,
  extractTrustedClientIp,
  hashIpForStorage,
} from "./rateLimit";
import {
  createPasswordResetRequestId,
  logPasswordResetEvent,
} from "./passwordResetLog";

const SELF_SERVICE_BLOCKED_ROLES = new Set(["ADMIN"]);

export type PasswordResetTokenStatus =
  | "valid"
  | "invalid"
  | "expired"
  | "used"
  | "revoked"
  | "ineligible";

export type PasswordResetDeps = {
  sendMail?: (input: {
    to: string;
    subject: string;
    html: string;
    text: string;
  }) => Promise<SendMailResult>;
  isSmtpConfigured?: () => boolean;
  isPasswordResetEnabled?: () => boolean;
  getAppBaseUrl?: () => string | null;
};

function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function fingerprintToken(rawToken: string): string {
  return sha256Hex(rawToken).slice(0, 16);
}

export function normalizeAccountEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function getPasswordUtf8ByteLength(password: string): number {
  return Buffer.byteLength(password, "utf8");
}

export function validateNewPassword(password: string, confirmPassword: string): string | null {
  if (!password || password.length < PASSWORD_RESET_MIN_LENGTH) {
    return `كلمة المرور يجب أن تكون ${PASSWORD_RESET_MIN_LENGTH} أحرف على الأقل`;
  }
  if (getPasswordUtf8ByteLength(password) > PASSWORD_RESET_MAX_BYTES) {
    return "كلمة المرور طويلة جدًا. يرجى اختيار كلمة أقصر.";
  }
  if (password !== confirmPassword) {
    return "كلمتا المرور غير متطابقتين";
  }
  return null;
}

function getSuperAdminEmailNormalized(): string | null {
  const value = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  return value || null;
}

/**
 * سياسة المرحلة الأولى: الاستعادة الذاتية للباحثين فقط.
 * حسابات ADMIN وSuper Admin تُستثنى حتى الموافقة على سياسة منفصلة.
 */
export async function isUserEligibleForSelfServicePasswordReset(user: {
  id: string;
  email: string;
  isActive: boolean;
  role: string;
}): Promise<boolean> {
  if (!user.isActive) return false;

  const superAdminEmail = getSuperAdminEmailNormalized();
  if (superAdminEmail && normalizeAccountEmail(user.email) === superAdminEmail) {
    return false;
  }

  if (SELF_SERVICE_BLOCKED_ROLES.has(user.role)) {
    return false;
  }

  const adminRole = await prisma.userRole.findFirst({
    where: {
      userId: user.id,
      role: { name: { in: ["ADMIN"] } },
    },
    select: { id: true },
  });

  return !adminRole;
}

function createRawToken(): string {
  return randomBytes(32).toString("base64url");
}

async function equalWorkPadding(): Promise<void> {
  await bcrypt.hash(randomBytes(16).toString("hex"), 8);
}

export async function requestPasswordReset(
  input: {
    email: string;
    headers: Headers;
  },
  deps?: PasswordResetDeps
): Promise<{ message: string }> {
  const message = PASSWORD_RESET_GENERIC_MESSAGE;
  const requestId = createPasswordResetRequestId();
  const normalizedEmail = normalizeAccountEmail(input.email);
  const ip = extractTrustedClientIp(input.headers);
  const ipHash = hashIpForStorage(ip);

  const enabledFn = deps?.isPasswordResetEnabled ?? isPasswordResetEnabled;
  const smtpReadyFn = deps?.isSmtpConfigured ?? isSmtpConfigured;
  const baseUrlFn = deps?.getAppBaseUrl ?? getAppBaseUrl;
  const sendMailFn = deps?.sendMail ?? sendMail;

  if (!normalizedEmail || !normalizedEmail.includes("@")) {
    logPasswordResetEvent({ requestId, outcome: "invalid_input" });
    await equalWorkPadding();
    return { message };
  }

  // المستوى الأول: حماية الطلبات قبل البحث
  const requestAllowed = await enforcePasswordResetRequestProtection({
    emailKey: normalizedEmail,
    ipHash,
  });
  if (!requestAllowed) {
    logPasswordResetEvent({ requestId, outcome: "request_rate_limited" });
    await equalWorkPadding();
    return { message };
  }

  if (!enabledFn()) {
    logPasswordResetEvent({ requestId, outcome: "feature_disabled" });
    await equalWorkPadding();
    return { message };
  }

  const baseUrl = baseUrlFn();
  if (!baseUrl) {
    logPasswordResetEvent({ requestId, outcome: "app_base_url_missing" });
    await equalWorkPadding();
    return { message };
  }

  if (!smtpReadyFn()) {
    logPasswordResetEvent({ requestId, outcome: "smtp_not_configured" });
    await equalWorkPadding();
    return { message };
  }

  const user = await prisma.user.findFirst({
    where: { email: { equals: normalizedEmail, mode: "insensitive" } },
    select: {
      id: true,
      email: true,
      fullNameAr: true,
      fullNameEn: true,
      isActive: true,
      role: true,
      sessionVersion: true,
    },
  });

  if (!user) {
    logPasswordResetEvent({ requestId, outcome: "user_not_found" });
    await equalWorkPadding();
    return { message };
  }

  const eligible = await isUserEligibleForSelfServicePasswordReset(user);
  if (!eligible) {
    logPasswordResetEvent({
      requestId,
      outcome: "user_ineligible",
      meta: { active: user.isActive },
    });
    await equalWorkPadding();
    return { message };
  }

  // المستوى الثاني: حصة الإرسال للحساب المؤهل فقط (مفتاح = userId)
  const sendAllowed = await enforceEligibleAccountSendProtection({
    userId: user.id,
  });
  if (!sendAllowed) {
    logPasswordResetEvent({ requestId, outcome: "account_rate_limited" });
    await equalWorkPadding();
    return { message };
  }

  const globalOk = await consumeGlobalPasswordResetEmailQuota(
    getPasswordResetMaxEmailsPerHour()
  );
  if (!globalOk) {
    logPasswordResetEvent({ requestId, outcome: "global_email_limit_reached" });
    await equalWorkPadding();
    return { message };
  }

  const rawToken = createRawToken();
  const tokenHash = sha256Hex(rawToken);
  const ttlMinutes = getPasswordResetTtlMinutes();
  const expiresAt = new Date(Date.now() + ttlMinutes * 60_000);

  try {
    await prisma.$transaction(async (tx) => {
      await tx.passwordResetToken.updateMany({
        where: {
          userId: user.id,
          usedAt: null,
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });

      await tx.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          emailSnapshot: user.email,
          sessionVersionAtIssue: user.sessionVersion,
          requestIpHash: ipHash,
          expiresAt,
        },
      });
    });
    logPasswordResetEvent({ requestId, outcome: "token_created" });
  } catch {
    logPasswordResetEvent({ requestId, outcome: "token_create_failed" });
    await equalWorkPadding();
    return { message };
  }

  const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;
  const logoUrl = `${baseUrl}/uob-logo.png`;
  const rendered = renderPasswordResetEmail({
    resetUrl,
    ttlMinutes,
    recipientName: user.fullNameAr || user.fullNameEn,
    logoUrl,
  });

  const sendResult = await sendMailFn({
    to: user.email,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
  });

  if (!sendResult.ok) {
    logPasswordResetEvent({
      requestId,
      outcome: "smtp_failed",
      meta: { code: sendResult.code },
    });
    try {
      await prisma.passwordResetToken.updateMany({
        where: { tokenHash, usedAt: null, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    } catch {
      /* ignore */
    }
    await equalWorkPadding();
    return { message };
  }

  logPasswordResetEvent({ requestId, outcome: "email_sent" });
  return { message };
}

async function loadTokenRecord(rawToken: string) {
  if (!rawToken || rawToken.length < 20 || rawToken.length > 200) {
    return null;
  }
  const tokenHash = sha256Hex(rawToken);
  return prisma.passwordResetToken.findUnique({
    where: { tokenHash },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          isActive: true,
          role: true,
          sessionVersion: true,
        },
      },
    },
  });
}

export async function verifyPasswordResetToken(
  rawToken: string,
  headers?: Headers
): Promise<{ status: PasswordResetTokenStatus }> {
  const ip = headers ? extractTrustedClientIp(headers) : null;
  const ipHash = hashIpForStorage(ip);
  const allowed = await enforceResetPasswordLimits({
    tokenFingerprint: fingerprintToken(rawToken || "invalid"),
    ipHash,
  });
  if (!allowed) {
    return { status: "invalid" };
  }

  const record = await loadTokenRecord(rawToken);
  if (!record) return { status: "invalid" };
  if (record.usedAt) return { status: "used" };
  if (record.revokedAt) return { status: "revoked" };
  if (record.expiresAt.getTime() <= Date.now()) return { status: "expired" };

  const user = record.user;
  if (!user || !(await isUserEligibleForSelfServicePasswordReset(user))) {
    return { status: "ineligible" };
  }

  if (normalizeAccountEmail(user.email) !== normalizeAccountEmail(record.emailSnapshot)) {
    return { status: "ineligible" };
  }

  if (user.sessionVersion !== record.sessionVersionAtIssue) {
    return { status: "revoked" };
  }

  return { status: "valid" };
}

export async function consumePasswordResetToken(input: {
  rawToken: string;
  password: string;
  confirmPassword: string;
  headers: Headers;
}): Promise<{ ok: true } | { ok: false; error: string; status?: PasswordResetTokenStatus }> {
  const requestId = createPasswordResetRequestId();
  const validationError = validateNewPassword(input.password, input.confirmPassword);
  if (validationError) {
    return { ok: false, error: validationError };
  }

  const ip = extractTrustedClientIp(input.headers);
  const ipHash = hashIpForStorage(ip);
  const allowed = await enforceResetPasswordLimits({
    tokenFingerprint: fingerprintToken(input.rawToken || "invalid"),
    ipHash,
  });
  if (!allowed) {
    return { ok: false, error: "تعذر إتمام الطلب حاليًا. يرجى المحاولة لاحقًا." };
  }

  const tokenHash = sha256Hex(input.rawToken || "");
  const passwordHash = await bcrypt.hash(input.password, 10);

  try {
    const result = await prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        Array<{
          id: string;
          user_id: string;
          email_snapshot: string;
          session_version_at_issue: number;
          expires_at: Date;
          used_at: Date | null;
          revoked_at: Date | null;
        }>
      >`
        SELECT id, user_id, email_snapshot, session_version_at_issue, expires_at, used_at, revoked_at
        FROM password_reset_tokens
        WHERE token_hash = ${tokenHash}
        FOR UPDATE
      `;

      const row = rows[0];
      if (!row) return { ok: false as const, status: "invalid" as const };
      if (row.used_at) return { ok: false as const, status: "used" as const };
      if (row.revoked_at) return { ok: false as const, status: "revoked" as const };
      if (new Date(row.expires_at).getTime() <= Date.now()) {
        return { ok: false as const, status: "expired" as const };
      }

      const userRows = await tx.$queryRaw<
        Array<{
          id: string;
          email: string;
          is_active: boolean;
          role: string;
          session_version: number;
        }>
      >`
        SELECT id, email, is_active, role, session_version
        FROM users
        WHERE id = ${row.user_id}
        FOR UPDATE
      `;

      const user = userRows[0];
      if (!user || !user.is_active) {
        return { ok: false as const, status: "ineligible" as const };
      }

      if (normalizeAccountEmail(user.email) !== normalizeAccountEmail(row.email_snapshot)) {
        return { ok: false as const, status: "ineligible" as const };
      }

      if (user.session_version !== row.session_version_at_issue) {
        return { ok: false as const, status: "revoked" as const };
      }

      if (SELF_SERVICE_BLOCKED_ROLES.has(user.role)) {
        return { ok: false as const, status: "ineligible" as const };
      }

      const adminRole = await tx.userRole.findFirst({
        where: {
          userId: user.id,
          role: { name: "ADMIN" },
        },
        select: { id: true },
      });
      if (adminRole) {
        return { ok: false as const, status: "ineligible" as const };
      }

      const superAdminEmail = getSuperAdminEmailNormalized();
      if (superAdminEmail && normalizeAccountEmail(user.email) === superAdminEmail) {
        return { ok: false as const, status: "ineligible" as const };
      }

      const consume = await tx.passwordResetToken.updateMany({
        where: {
          id: row.id,
          usedAt: null,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: { usedAt: new Date() },
      });

      if (consume.count !== 1) {
        return { ok: false as const, status: "used" as const };
      }

      await tx.user.update({
        where: { id: user.id },
        data: {
          passwordHash,
          sessionVersion: { increment: 1 },
        },
      });

      await tx.passwordResetToken.updateMany({
        where: {
          userId: user.id,
          usedAt: null,
          revokedAt: null,
          NOT: { id: row.id },
        },
        data: { revokedAt: new Date() },
      });

      return { ok: true as const };
    });

    if (!result.ok) {
      return {
        ok: false,
        error: statusToUserMessage(result.status),
        status: result.status,
      };
    }

    logPasswordResetEvent({ requestId, outcome: "password_reset_success" });
    return { ok: true };
  } catch {
    console.error(
      JSON.stringify({
        scope: "password_reset",
        requestId,
        outcome: "consume_failed",
        ts: new Date().toISOString(),
      })
    );
    return {
      ok: false,
      error: "تعذر تحديث كلمة المرور. يرجى المحاولة لاحقًا.",
    };
  }
}

function statusToUserMessage(status: PasswordResetTokenStatus): string {
  switch (status) {
    case "expired":
      return "انتهت صلاحية رابط استعادة كلمة المرور. يرجى طلب رابط جديد.";
    case "used":
      return "تم استخدام رابط استعادة كلمة المرور مسبقًا. يرجى طلب رابط جديد.";
    case "revoked":
      return "رابط استعادة كلمة المرور لم يعد صالحًا. يرجى طلب رابط جديد.";
    case "ineligible":
      return "رابط استعادة كلمة المرور غير صالح أو انتهت مدة صلاحيته. يرجى طلب رابط جديد.";
    default:
      return "رابط استعادة كلمة المرور غير صالح أو انتهت مدة صلاحيته. يرجى طلب رابط جديد.";
  }
}

/** تنظيف يدوي آمن — لا يُشغَّل تلقائيًا على Production */
export async function cleanupPasswordResetArtifacts(options?: {
  olderThanDays?: number;
}): Promise<{ tokensDeleted: number; rateLimitsDeleted: number }> {
  const olderThanDays = options?.olderThanDays ?? 14;
  const cutoff = new Date(Date.now() - olderThanDays * 24 * 60 * 60_000);

  const tokens = await prisma.passwordResetToken.deleteMany({
    where: {
      OR: [
        { expiresAt: { lt: cutoff } },
        { usedAt: { not: null, lt: cutoff } },
        { revokedAt: { not: null, lt: cutoff } },
      ],
    },
  });

  const rateLimits = await prisma.authRateLimit.deleteMany({
    where: { windowStart: { lt: cutoff } },
  });

  return {
    tokensDeleted: tokens.count,
    rateLimitsDeleted: rateLimits.count,
  };
}

/** مقارنة ثابتة الزمن لنصوص قصيرة عند الحاجة */
export function safeEqualText(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}
