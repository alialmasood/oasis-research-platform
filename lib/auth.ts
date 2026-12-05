import { prisma } from "./db";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { SESSION_COOKIE_MAX_AGE_SECONDS } from "@/lib/sessionCookie";

const secret = new TextEncoder().encode(
  process.env.NEXTAUTH_SECRET || "default-secret-key-change-in-production"
);

/** مدة جلسة مستمرة — متوافقة مع كوكي الجلسة (30 يوماً) */
export const SESSION_REMEMBER_MAX_AGE_SECONDS = SESSION_COOKIE_MAX_AGE_SECONDS;
export const SESSION_REMEMBER_JWT_EXP = "30d";
/** مرجع تاريخي لجلسة قصيرة — غير مستخدم لمسار الدخول الحالي */
export const SESSION_TEMP_JWT_EXP = "12h";

// Lazy load pg to avoid Turbopack issues
let pool: import("pg").Pool | null = null;
async function getPool() {
  if (!pool) {
    const { Pool } = await import("pg");
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
    });
  }
  return pool;
}

export interface SessionUser {
  id: string;
  email: string;
  username: string;
  fullName: string;
  roles: string[];
  permissions: string[];
}

// Hash password using database function
export async function hashPassword(password: string): Promise<string> {
  try {
    const poolInstance = await getPool();
    const client = await poolInstance.connect();
    try {
      const result = await client.query(
        `SELECT hash_password($1) as hash_password`,
        [password]
      );
      return result.rows[0]?.hash_password || "";
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Error in hashPassword:", error);
    throw error;
  }
}

// Verify login using database function
export async function verifyLogin(
  usernameOrEmail: string,
  password: string
): Promise<{
  userId: string;
  username: string;
  email: string;
  fullName: string;
  isActive: boolean;
  departmentId: string | null;
} | null> {
  try {
    const poolInstance = await getPool();
    const client = await poolInstance.connect();
    try {
      const result = await client.query(
        `SELECT * FROM verify_login($1, $2)`,
        [usernameOrEmail, password]
      );

      if (!result.rows || result.rows.length === 0) {
        return null;
      }

      const row = result.rows[0];
      return {
        userId: row.user_id,
        username: row.username,
        email: row.email,
        fullName: row.full_name,
        isActive: row.is_active,
        departmentId: row.department_id,
      };
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Error in verifyLogin:", error);
    return null;
  }
}

// Get user roles
export async function getUserRoles(userId: string): Promise<string[]> {
  const roles = await prisma.userRole.findMany({
    where: { userId },
    include: { role: true },
  });

  return roles.map((ur) => ur.role.name);
}

// Get user permissions (from all roles)
export async function getUserPermissions(userId: string): Promise<string[]> {
  const userRoles = await prisma.userRole.findMany({
    where: { userId },
    include: {
      role: {
        include: {
          rolePermissions: {
            include: {
              permission: true,
            },
          },
        },
      },
    },
  });

  const permissions = new Set<string>();
  for (const userRole of userRoles) {
    for (const rp of userRole.role.rolePermissions) {
      permissions.add(rp.permission.name);
    }
  }

  return Array.from(permissions);
}

export async function createSession(
  user: SessionUser,
  sessionVersion: number,
  expiresIn: string | number = SESSION_REMEMBER_JWT_EXP
): Promise<string> {
  const token = await new SignJWT({
    id: user.id,
    email: user.email,
    username: user.username,
    fullName: user.fullName,
    roles: user.roles,
    permissions: user.permissions,
    sessionVersion,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(secret);

  return token;
}

export type VerifiedSessionToken = SessionUser & { sessionVersion: number };

export async function verifySession(token: string): Promise<VerifiedSessionToken | null> {
  try {
    const { payload } = await jwtVerify(token, secret);
    const isString = (value: unknown): value is string => typeof value === "string";
    if (
      !isString(payload.id) ||
      !isString(payload.email) ||
      !isString(payload.username) ||
      !isString(payload.fullName)
    ) {
      return null;
    }
    // JWTs issued before Phase 4 (no sessionVersion) are intentionally invalid.
    if (typeof payload.sessionVersion !== "number" || !Number.isInteger(payload.sessionVersion)) {
      return null;
    }
    const roles = Array.isArray(payload.roles) ? payload.roles.filter(isString) : [];
    const permissions = Array.isArray(payload.permissions)
      ? payload.permissions.filter(isString)
      : [];
    return {
      id: payload.id,
      email: payload.email,
      username: payload.username,
      fullName: payload.fullName,
      roles,
      permissions,
      sessionVersion: payload.sessionVersion,
    };
  } catch {
    return null;
  }
}

/**
 * Cryptographic JWT check + live DB enforcement.
 * - User must still exist
 * - User.isActive must be true
 * - roles/permissions come from current UserRole relations (not stale JWT claims)
 * - token.sessionVersion must match User.sessionVersion
 */
export async function resolveAuthenticatedSession(
  token: string
): Promise<SessionUser | null> {
  const verified = await verifySession(token);
  if (!verified) return null;

  try {
    const row = await prisma.user.findUnique({
      where: { id: verified.id },
      select: {
        id: true,
        email: true,
        fullNameAr: true,
        fullNameEn: true,
        isActive: true,
        sessionVersion: true,
        userRoles: {
          select: {
            role: {
              select: {
                name: true,
                rolePermissions: {
                  select: {
                    permission: {
                      select: { name: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!row || !row.isActive) {
      return null;
    }

    if (row.sessionVersion !== verified.sessionVersion) {
      return null;
    }

    const roles = row.userRoles.map((ur) => ur.role.name);
    const permissions = new Set<string>();
    for (const ur of row.userRoles) {
      for (const rp of ur.role.rolePermissions) {
        permissions.add(rp.permission.name);
      }
    }

    return {
      id: row.id,
      email: row.email,
      username: row.email,
      fullName: row.fullNameAr || row.fullNameEn || row.email,
      roles,
      permissions: Array.from(permissions),
    };
  } catch (error) {
    console.error("Error in resolveAuthenticatedSession:", error);
    // أعطال DB/شبكة مؤقتة تُمرَّر للمستدعي — لا تُعامل كـ «غير مصادق» بصمت
    throw error;
  }
}

export async function loginUser(
  usernameOrEmail: string,
  password: string,
  options?: { rememberMe?: boolean }
): Promise<{ user: SessionUser; token: string; rememberMe: boolean } | null> {
  try {
    const rememberMe = options?.rememberMe !== false;

    // البحث عن المستخدم بالبريد الإلكتروني (لأن username تم حذفه)
    const user = await prisma.user.findUnique({
      where: { email: usernameOrEmail },
      select: {
        id: true,
        email: true,
        passwordHash: true,
        fullNameAr: true,
        fullNameEn: true,
        isActive: true,
        sessionVersion: true,
      },
    });

    if (!user || !user.isActive) {
      return null;
    }

    // التحقق من كلمة المرور باستخدام bcryptjs
    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      return null;
    }

    // Get user roles and permissions
    const roles = await getUserRoles(user.id);
    const permissions = await getUserPermissions(user.id);

    const sessionUser: SessionUser = {
      id: user.id,
      email: user.email,
      username: user.email, // استخدام email كـ username مؤقتاً
      fullName: user.fullNameAr || user.fullNameEn || user.email,
      roles,
      permissions,
    };

    // JWT طويل دائماً مع كوكي maxAge — يمنع فقدان الجلسة عند إغلاق تطبيق أندرويد
    void rememberMe;
    const token = await createSession(
      sessionUser,
      user.sessionVersion,
      SESSION_REMEMBER_JWT_EXP
    );
    return { user: sessionUser, token, rememberMe };
  } catch (error) {
    console.error("Error in loginUser:", error);
    return null;
  }
}

/**
 * تجديد JWT للجلسة الحالية مع نفس sessionVersion — يطيل عمر الكوكي والرمز
 * دون إجبار المستخدم على تسجيل الدخول مجدداً.
 */
export async function refreshSessionToken(
  currentToken: string
): Promise<string | null> {
  const user = await resolveAuthenticatedSession(currentToken);
  if (!user) return null;

  try {
    const row = await prisma.user.findUnique({
      where: { id: user.id },
      select: { sessionVersion: true, isActive: true },
    });
    if (!row || !row.isActive) return null;

    return createSession(user, row.sessionVersion, SESSION_REMEMBER_JWT_EXP);
  } catch (error) {
    console.error("Error in refreshSessionToken:", error);
    return null;
  }
}
