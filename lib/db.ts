import { PrismaClient } from "@prisma/client";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  pgPool: Pool | undefined;
};

function getPool(): Pool {
  if (!globalForPrisma.pgPool) {
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
    });
    // استعلامات متوازية كثيرة على نفس الـ pool (لوحة التحكم / التقييم)
    pool.setMaxListeners(0);
    globalForPrisma.pgPool = pool;
  }
  return globalForPrisma.pgPool;
}

function createPrismaClient(): PrismaClient {
  const logQueries = process.env.PRISMA_LOG_QUERIES === "true";
  return new PrismaClient({
    adapter: new PrismaPg(getPool()),
    log: logQueries ? ["query", "error", "warn"] : ["error", "warn"],
  });
}

/** بعد prisma generate قد يبقى عميل قديم في global — نعيد إنشاءه إن نقصت النماذج */
function hasRequiredPrismaModels(client: PrismaClient): boolean {
  const c = client as PrismaClient & {
    newsTickerItem?: unknown;
    dashboardAd?: unknown;
    adminNotificationCampaign?: unknown;
    pushDevice?: unknown;
    universityEntity?: unknown;
    universityUnit?: unknown;
    _runtimeDataModel?: {
      models?: {
        User?: { fields?: Array<{ name?: string }> };
      };
    };
  };
  const userFields = c._runtimeDataModel?.models?.User?.fields;
  const hasEntityAccountKind = Array.isArray(userFields)
    ? userFields.some((field) => field.name === "entityAccountKind")
    : true;
  return Boolean(
    c.newsTickerItem &&
      c.dashboardAd &&
      c.adminNotificationCampaign &&
      c.pushDevice &&
      c.universityEntity &&
      c.universityUnit &&
      hasEntityAccountKind
  );
}

function getPrismaClient(): PrismaClient {
  const cached = globalForPrisma.prisma;
  if (cached && hasRequiredPrismaModels(cached)) {
    return cached;
  }
  const client = createPrismaClient();
  // يُخزَّن في كل البيئات: الـ Proxy أدناه يمرّ من هنا مع كل وصول، ومن دون التخزين
  // كان الإنتاج ينشئ PrismaClient جديداً لكل استعلام.
  globalForPrisma.prisma = client;
  return client;
}

/**
 * Always resolve through getPrismaClient() so a stale global client
 * (missing newly generated models after migrate/generate) is replaced.
 */
export const prisma = new Proxy({} as PrismaClient, {
  get(_target, property, receiver) {
    const client = getPrismaClient() as unknown as Record<PropertyKey, unknown>;
    const value = Reflect.get(client, property, receiver);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
