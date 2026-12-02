/**
 * Password Reset Smoke — SMTP mock only (no real email).
 * Local Development DB required.
 *
 *   npx tsx scripts/password-reset-smoke.ts
 */
import { config as loadEnv } from "dotenv";
import fs from "node:fs";
import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "crypto";

loadEnv({ path: ".env" });

function assertLocalDatabase() {
  const text = fs.readFileSync(".env", "utf8");
  const match = text.match(/^DATABASE_URL=(.+)$/m);
  if (!match) throw new Error("DATABASE_URL missing");
  let value = match[1].trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1);
  }
  const parsed = new URL(value.replace(/^postgresql:/i, "http:"));
  if (!["localhost", "127.0.0.1", "::1"].includes(parsed.hostname)) {
    throw new Error(`Refusing non-local host: ${parsed.hostname}`);
  }
  if ((parsed.port || "5432") !== "5443") {
    throw new Error(`Unexpected local port: ${parsed.port}`);
  }
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function sha256Hex(value: string) {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

async function main() {
  assertLocalDatabase();

  const { prisma } = await import("../lib/db");
  const {
    requestPasswordReset,
    verifyPasswordResetToken,
    consumePasswordResetToken,
    normalizeAccountEmail,
  } = await import("../lib/auth/passwordReset");
  const { createSession, resolveAuthenticatedSession } = await import("../lib/auth");
  const { RATE_ACTIONS } = await import("../lib/auth/rateLimit");
  const { PASSWORD_RESET_GENERIC_MESSAGE } = await import(
    "../lib/auth/passwordResetConfig"
  );

  const stamp = Date.now();
  const headers = new Headers();
  const mockSendCalls: Array<{ to: string }> = [];
  const mockDeps = {
    isPasswordResetEnabled: () => true,
    isSmtpConfigured: () => true,
    getAppBaseUrl: () => "http://localhost:3000",
    sendMail: async (input: { to: string }) => {
      mockSendCalls.push({ to: input.to });
      return { ok: true as const, messageId: `mock-${mockSendCalls.length}` };
    },
  };
  const failSmtpDeps = {
    ...mockDeps,
    sendMail: async () => ({ ok: false as const, code: "SEND_FAILED" as const }),
  };

  const createdUserIds: string[] = [];
  const results: Record<string, string> = {};

  async function createResearcher(email: string, password: string, opts?: { active?: boolean }) {
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash: await bcrypt.hash(password, 10),
        fullNameAr: "باحث اختبار",
        fullNameEn: "Smoke Researcher",
        role: "RESEARCHER",
        isActive: opts?.active !== false,
      },
    });
    createdUserIds.push(user.id);
    let role = await prisma.role.findUnique({ where: { name: "RESEARCHER" } });
    if (!role) {
      role = await prisma.role.create({ data: { name: "RESEARCHER", description: "باحث" } });
    }
    await prisma.userRole.create({ data: { userId: user.id, roleId: role.id } });
    return user;
  }

  async function createAdmin(email: string, password: string) {
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash: await bcrypt.hash(password, 10),
        fullNameAr: "مدير اختبار",
        fullNameEn: "Smoke Admin",
        role: "ADMIN",
        isActive: true,
      },
    });
    createdUserIds.push(user.id);
    let role = await prisma.role.findUnique({ where: { name: "ADMIN" } });
    if (!role) {
      role = await prisma.role.create({ data: { name: "ADMIN", description: "مدير" } });
    }
    await prisma.userRole.create({ data: { userId: user.id, roleId: role.id } });
    return user;
  }

  try {
    // 1) unknown email
    const unknown = `unknown.${stamp}@uobasrah.edu.iq`;
    const r1 = await requestPasswordReset({ email: unknown, headers }, mockDeps);
    assert(r1.message === PASSWORD_RESET_GENERIC_MESSAGE, "generic message for unknown");
    assert(mockSendCalls.length === 0, "no send for unknown");
    results["1_unknown_email"] = "PASS";

    // 2) repeat unknown (request protection should still return generic)
    const r2 = await requestPasswordReset({ email: unknown, headers }, mockDeps);
    assert(r2.message === PASSWORD_RESET_GENERIC_MESSAGE, "generic on repeat unknown");
    assert(mockSendCalls.length === 0, "still no send");
    results["2_repeat_unknown"] = "PASS";

    // 3+4) create account after prior probes — prior probes must not consume send quota
    const lateEmail = `late.${stamp}@uobasrah.edu.iq`;
    // burn some request probes first
    for (let i = 0; i < 3; i++) {
      await requestPasswordReset({ email: lateEmail, headers }, mockDeps);
    }
    assert(mockSendCalls.length === 0, "probes did not send");
    const lateUser = await createResearcher(lateEmail, "OldPass123!");
    const lateSend = await requestPasswordReset({ email: lateEmail, headers }, mockDeps);
    assert(lateSend.message === PASSWORD_RESET_GENERIC_MESSAGE, "generic after create");
    assert(mockSendCalls.length === 1, "send happened after account create");
    const lateTokens = await prisma.passwordResetToken.count({ where: { userId: lateUser.id } });
    assert(lateTokens === 1, "token created for new account");
    results["3_4_create_after_probes_no_send_quota_burn"] = "PASS";

    // 5) active researcher send
    const activeEmail = `active.${stamp}@uobasrah.edu.iq`;
    const activeUser = await createResearcher(activeEmail, "OldPass123!");
    mockSendCalls.length = 0;
    await requestPasswordReset({ email: activeEmail, headers }, mockDeps);
    assert(mockSendCalls.length === 1, "active researcher send");
    results["5_active_researcher"] = "PASS";

    // 6) block second send within 60s
    const blockedBurst = await requestPasswordReset({ email: activeEmail, headers }, mockDeps);
    assert(blockedBurst.message === PASSWORD_RESET_GENERIC_MESSAGE, "generic on burst");
    assert(mockSendCalls.length === 1, "no second send within 60s");
    results["6_block_send_within_60s"] = "PASS";

    // 7) three sends / hour — simulate by clearing 1m buckets only then sending
    await prisma.authRateLimit.deleteMany({
      where: {
        action: RATE_ACTIONS.SEND_USER_1M,
        bucketKey: `user:${activeUser.id}`,
      },
    });
    await requestPasswordReset({ email: activeEmail, headers }, mockDeps);
    await prisma.authRateLimit.deleteMany({
      where: {
        action: RATE_ACTIONS.SEND_USER_1M,
        bucketKey: `user:${activeUser.id}`,
      },
    });
    await requestPasswordReset({ email: activeEmail, headers }, mockDeps);
    await prisma.authRateLimit.deleteMany({
      where: {
        action: RATE_ACTIONS.SEND_USER_1M,
        bucketKey: `user:${activeUser.id}`,
      },
    });
    const fourth = await requestPasswordReset({ email: activeEmail, headers }, mockDeps);
    assert(fourth.message === PASSWORD_RESET_GENERIC_MESSAGE, "generic on hour cap");
    // sends: 1 initial + 2 after clearing 1m = 3; fourth blocked by hour
    assert(mockSendCalls.length === 3, `expected 3 sends, got ${mockSendCalls.length}`);
    results["7_block_over_3_per_hour"] = "PASS";

    // 8) admin blocked
    const adminEmail = `admin.${stamp}@uobasrah.edu.iq`;
    await createAdmin(adminEmail, "OldPass123!");
    const beforeAdmin = mockSendCalls.length;
    await requestPasswordReset({ email: adminEmail, headers }, mockDeps);
    assert(mockSendCalls.length === beforeAdmin, "admin no send");
    results["8_admin_blocked"] = "PASS";

    // 9) inactive blocked
    const inactiveEmail = `inactive.${stamp}@uobasrah.edu.iq`;
    await createResearcher(inactiveEmail, "OldPass123!", { active: false });
    const beforeInactive = mockSendCalls.length;
    await requestPasswordReset({ email: inactiveEmail, headers }, mockDeps);
    assert(mockSendCalls.length === beforeInactive, "inactive no send");
    results["9_inactive_blocked"] = "PASS";

    // 10) SMTP failure
    const smtpEmail = `smtp.${stamp}@uobasrah.edu.iq`;
    const smtpUser = await createResearcher(smtpEmail, "OldPass123!");
    await requestPasswordReset({ email: smtpEmail, headers }, failSmtpDeps);
    const smtpTokens = await prisma.passwordResetToken.findMany({
      where: { userId: smtpUser.id },
    });
    assert(smtpTokens.length === 1, "token row exists after smtp fail attempt");
    assert(smtpTokens[0].revokedAt !== null, "token revoked after smtp fail");
    results["10_smtp_failure_safe"] = "PASS";

    // 11) concurrent consume same token
    const concurrentEmail = `conc.${stamp}@uobasrah.edu.iq`;
    const concurrentUser = await createResearcher(concurrentEmail, "OldPass123!");
    const rawA = randomBytes(32).toString("base64url");
    await prisma.passwordResetToken.create({
      data: {
        userId: concurrentUser.id,
        tokenHash: sha256Hex(rawA),
        emailSnapshot: concurrentUser.email,
        sessionVersionAtIssue: concurrentUser.sessionVersion,
        expiresAt: new Date(Date.now() + 30 * 60_000),
      },
    });
    const [c1, c2] = await Promise.all([
      consumePasswordResetToken({
        rawToken: rawA,
        password: "NewPass123!",
        confirmPassword: "NewPass123!",
        headers,
      }),
      consumePasswordResetToken({
        rawToken: rawA,
        password: "NewPass123!",
        confirmPassword: "NewPass123!",
        headers,
      }),
    ]);
    const wins = [c1, c2].filter((x) => x.ok).length;
    assert(wins === 1, `exactly one concurrent win, got ${wins}`);
    results["11_concurrent_single_winner"] = "PASS";

    // 12-16 token lifecycle + session invalidation
    const lifeEmail = `life.${stamp}@uobasrah.edu.iq`;
    const lifeUser = await createResearcher(lifeEmail, "OldPass123!");
    const roles = await prisma.userRole.findMany({
      where: { userId: lifeUser.id },
      include: { role: true },
    });
    const sessionUser = {
      id: lifeUser.id,
      email: lifeUser.email,
      username: lifeUser.email,
      fullName: "Smoke",
      roles: roles.map((r) => r.role.name),
      permissions: [] as string[],
    };
    const oldToken = await createSession(sessionUser, lifeUser.sessionVersion);
    assert(await resolveAuthenticatedSession(oldToken), "old session valid before reset");

    const rawLife = randomBytes(32).toString("base64url");
    await prisma.passwordResetToken.create({
      data: {
        userId: lifeUser.id,
        tokenHash: sha256Hex(rawLife),
        emailSnapshot: lifeUser.email,
        sessionVersionAtIssue: lifeUser.sessionVersion,
        expiresAt: new Date(Date.now() + 30 * 60_000),
      },
    });

    const verified = await verifyPasswordResetToken(rawLife, headers);
    assert(verified.status === "valid", "verify valid");
    const verifiedAgain = await verifyPasswordResetToken(rawLife, headers);
    assert(verifiedAgain.status === "valid", "GET verify does not consume");

    const resetOk = await consumePasswordResetToken({
      rawToken: rawLife,
      password: "BrandNew123!",
      confirmPassword: "BrandNew123!",
      headers,
    });
    assert(resetOk.ok, "reset success");

    const replay = await consumePasswordResetToken({
      rawToken: rawLife,
      password: "BrandNew123!",
      confirmPassword: "BrandNew123!",
      headers,
    });
    assert(!replay.ok, "used token rejected");

    const expiredRaw = randomBytes(32).toString("base64url");
    await prisma.passwordResetToken.create({
      data: {
        userId: lifeUser.id,
        tokenHash: sha256Hex(expiredRaw),
        emailSnapshot: lifeUser.email,
        sessionVersionAtIssue: (await prisma.user.findUniqueOrThrow({ where: { id: lifeUser.id } }))
          .sessionVersion,
        expiresAt: new Date(Date.now() - 60_000),
      },
    });
    const expiredStatus = await verifyPasswordResetToken(expiredRaw, headers);
    assert(expiredStatus.status === "expired", "expired rejected");

    const updated = await prisma.user.findUniqueOrThrow({ where: { id: lifeUser.id } });
    assert(await bcrypt.compare("BrandNew123!", updated.passwordHash), "new password works");
    assert(!(await bcrypt.compare("OldPass123!", updated.passwordHash)), "old password fails");
    assert(
      (await resolveAuthenticatedSession(oldToken)) === null,
      "old session invalidated via sessionVersion"
    );
    results["12_16_token_password_session"] = "PASS";

    // 17) anti-enumeration response equality
    const msgUnknown = (
      await requestPasswordReset({ email: `nomatch.${stamp}@uobasrah.edu.iq`, headers }, mockDeps)
    ).message;
    const msgKnownBlocked = (
      await requestPasswordReset({ email: adminEmail, headers }, mockDeps)
    ).message;
    assert(msgUnknown === msgKnownBlocked, "anti-enumeration same message");
    assert(msgUnknown === PASSWORD_RESET_GENERIC_MESSAGE, "canonical generic message");
    results["17_anti_enumeration"] = "PASS";

    // sanity: namespaces for send use user: not old forgot_password_*
    const legacySend = await prisma.authRateLimit.count({
      where: {
        action: { in: ["forgot_password_email_burst", "forgot_password_email_hour"] },
        bucketKey: { startsWith: `email:${normalizeAccountEmail(activeEmail)}` },
      },
    });
    assert(legacySend === 0, "new flow must not write legacy send actions");
    results["namespaces_separated"] = "PASS";

    console.log("password-reset-smoke: OK");
    console.log(JSON.stringify(results, null, 2));
  } finally {
    for (const id of createdUserIds) {
      await prisma.passwordResetToken.deleteMany({ where: { userId: id } });
      await prisma.userRole.deleteMany({ where: { userId: id } });
      await prisma.authRateLimit
        .deleteMany({ where: { bucketKey: `user:${id}` } })
        .catch(() => undefined);
      await prisma.user.delete({ where: { id } }).catch(() => undefined);
    }
    // تنظيف عدّادات البريد الخاصة بهذا التشغيل فقط
    await prisma.authRateLimit
      .deleteMany({
        where: { bucketKey: { contains: String(stamp) } },
      })
      .catch(() => undefined);
    await prisma.authRateLimit
      .deleteMany({
        where: {
          action: RATE_ACTIONS.SEND_GLOBAL_1H,
          bucketKey: "global",
        },
      })
      .catch(() => undefined);
    await prisma.$disconnect();
  }
}

main().catch(async (error) => {
  console.error("password-reset-smoke FAILED:", error instanceof Error ? error.message : error);
  try {
    const { prisma } = await import("../lib/db");
    await prisma.$disconnect();
  } catch {
    /* ignore */
  }
  process.exit(1);
});
