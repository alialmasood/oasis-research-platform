/**
 * Optional cron helper: refresh Scopus screenshot_ocr caches that are expired/STALE.
 *
 * Example (daily):
 *   tsx scripts/refresh-expired-scopus-ocr.ts
 */
import "dotenv/config";
import { prisma } from "@/lib/db";
import { extractScopusAuthorId } from "@/lib/research/externalProfileMetrics";
import { isScopusScreenshotOcrEnabled } from "@/lib/research/sourceProfiles/flags";
import { syncIndependentSource } from "@/lib/research/sourceProfiles/sync";

async function main() {
  if (!isScopusScreenshotOcrEnabled()) {
    console.log(
      JSON.stringify({
        ok: false,
        reason: "SCOPUS_SCREENSHOT_OCR_ENABLED is off",
      })
    );
    return;
  }

  const now = new Date();
  const rows = await prisma.researcherSourceProfileCache.findMany({
    where: { source: "SCOPUS" },
    select: {
      userId: true,
      externalId: true,
      status: true,
      expiresAt: true,
      payload: true,
    },
  });

  const due: string[] = [];
  for (const row of rows) {
    const payload = row.payload as { source?: string; metricsSource?: string } | null;
    const isOcr =
      payload?.source === "SCOPUS" && payload.metricsSource === "screenshot_ocr";
    const expired =
      row.expiresAt != null && row.expiresAt.getTime() < now.getTime();
    if (!isOcr || !expired) continue;

    const links = await prisma.researcherLinks.findUnique({
      where: { userId: row.userId },
      select: { scopus: true },
    });
    const currentId = extractScopusAuthorId(links?.scopus);
    if (!currentId || currentId !== row.externalId) continue;

    due.push(row.userId);
    await syncIndependentSource({
      userId: row.userId,
      source: "SCOPUS",
      trigger: "TTL",
      force: true,
    }).catch(() => undefined);
  }

  console.log(
    JSON.stringify({ ok: true, refreshedUsers: due, count: due.length }, null, 2)
  );
}

main()
  .catch((err) => {
    console.error(
      JSON.stringify({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      })
    );
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
