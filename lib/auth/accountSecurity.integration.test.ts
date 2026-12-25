/** يحتاج DATABASE_URL لقاعدة اختبار (ينشئ مستخدمين مؤقتين ويحذفهم). */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";
import bcrypt from "bcryptjs";
import { EmailNotVerifiedError, loginUser } from "@/lib/auth";
import { register } from "@/app/register/actions";
import { prisma } from "@/lib/db";
import { createEmailVerificationToken } from "./emailVerification";
import { LOGIN_LIMITS, registerLoginAttempt } from "./loginRateLimit";

const PASSWORD = "Correct-horse-1";
const tag = randomUUID();
const ids: string[] = [];

async function makeUser(name: string, opts: { active: boolean; pending: boolean }) {
  const user = await prisma.user.create({
    data: {
      email: `${name}-${tag}@uobasrah.edu.iq`,
      passwordHash: await bcrypt.hash(PASSWORD, 4),
      isActive: opts.active,
      ...(opts.pending ? { emailVerification: { create: {} } } : {}),
    },
  });
  ids.push(user.id);
  return user;
}

before(() => {
  process.env.EMAIL_VERIFICATION_ENABLED = "true";
  delete process.env.APP_BASE_URL; // لا يُرسل أي بريد
});
after(async () => {
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  await prisma.$disconnect();
});

describe("email verification at login", () => {
  it("needs both the password and the emailed link", async () => {
    const user = await makeUser("pending", { active: false, pending: true });
    const other = await makeUser("other", { active: false, pending: true });
    const verifyToken = await createEmailVerificationToken(user);

    await assert.rejects(loginUser(user.email, PASSWORD), EmailNotVerifiedError);
    assert.equal(await loginUser(user.email, "wrong-password", { verifyToken }), null);
    await assert.rejects(
      loginUser(other.email, PASSWORD, { verifyToken }),
      EmailNotVerifiedError
    );
    assert.ok(await loginUser(user.email, PASSWORD, { verifyToken }));
    assert.ok(await loginUser(user.email.toUpperCase(), PASSWORD));

    // تعطيل الإدارة لاحقاً لا يُلغى برابط التفعيل القديم.
    await prisma.user.update({ where: { id: user.id }, data: { isActive: false } });
    assert.equal(await loginUser(user.email, PASSWORD, { verifyToken }), null);
  });

  it("leaves existing accounts unaffected", async () => {
    const active = await makeUser("existing", { active: true, pending: false });
    const disabled = await makeUser("disabled", { active: false, pending: false });
    assert.ok(await loginUser(active.email, PASSWORD));
    assert.equal(await loginUser(disabled.email, PASSWORD), null);
  });
});

describe("registration with email verification off (the default)", () => {
  it("creates an account that can log in immediately", async () => {
    delete process.env.EMAIL_VERIFICATION_ENABLED;
    const email = `new-${tag}@uobasrah.edu.iq`;
    const form = new FormData();
    for (const [key, value] of Object.entries({
      email,
      password: PASSWORD,
      confirmPassword: PASSWORD,
      fullNameAr: "باحث تجريبي",
      fullNameEn: "Test Researcher",
      phone: "07712345678",
      academicTitle: "مدرس",
      entity: "كلية العلوم",
    })) {
      form.set(key, value);
    }
    const result = await register(form);
    assert.equal(result.success, true);
    assert.equal(result.pendingVerification, false);
    const session = await loginUser(email, PASSWORD);
    assert.ok(session);
    ids.push(session.user.id);
    assert.deepEqual(session.user.roles, ["RESEARCHER"]);
    assert.equal((await register(form)).field, "email");
  });
});

describe("login attempt limits", () => {
  const from = (ip: string) => new Headers({ "cf-connecting-ip": ip, "cf-ray": "x" });
  const attempt = (identifier: string, ip: string) =>
    registerLoginAttempt({ scope: "user", identifier, headers: from(ip) });

  it("blocks guessing from one address but not the owner elsewhere", async () => {
    const id = `guess-${tag}`;
    const results = await Promise.all(
      Array.from({ length: LOGIN_LIMITS.accountFromIp + 5 }, () => attempt(id, `a-${tag}`))
    );
    assert.equal(results.filter((r) => r.allowed).length, LOGIN_LIMITS.accountFromIp);
    assert.equal((await attempt(id.toUpperCase(), `a-${tag}`)).allowed, false);
    assert.equal((await attempt(id, `b-${tag}`)).allowed, true);
  });

  it("does not count successful logins", async () => {
    for (let i = 0; i < LOGIN_LIMITS.accountFromIp + 3; i += 1) {
      const result = await attempt(`good-${tag}`, `c-${tag}`);
      assert.equal(result.allowed, true);
      await result.succeeded();
    }
  });
});
