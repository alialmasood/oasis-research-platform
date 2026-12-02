/**
 * تنظيف يدوي لرموز الاستعادة وعدادات rate limit القديمة.
 * لا يُشغَّل تلقائيًا. لا تستخدمه على Production دون موافقة صريحة.
 *
 *   npx tsx scripts/cleanup-password-reset.ts --days 14 --confirm-dev
 */
import { config as loadEnv } from "dotenv";
import fs from "node:fs";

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
  const host = parsed.hostname;
  if (!["localhost", "127.0.0.1", "::1"].includes(host)) {
    throw new Error(`Refusing non-local database host: ${host}`);
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (!args.includes("--confirm-dev")) {
    console.error("Add --confirm-dev to run against the local development database only.");
    process.exit(1);
  }

  assertLocalDatabase();

  const daysIdx = args.indexOf("--days");
  const days = daysIdx >= 0 ? Number(args[daysIdx + 1]) : 14;
  if (!Number.isFinite(days) || days < 1) {
    console.error("Invalid --days value");
    process.exit(1);
  }

  const { cleanupPasswordResetArtifacts } = await import("../lib/auth/passwordReset");
  const result = await cleanupPasswordResetArtifacts({ olderThanDays: days });
  console.log("Cleanup complete:", result);
}

main().catch((error) => {
  console.error("Cleanup failed:", error instanceof Error ? error.message : "UNKNOWN");
  process.exit(1);
});
