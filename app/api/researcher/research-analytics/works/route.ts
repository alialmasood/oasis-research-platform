import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/middleware";
import { readResearchAnalyticsWorks } from "@/lib/research/intelligence/sync/analyticsReader";
import { canUseIntelligenceDashboard } from "@/lib/research/intelligence/flags";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!user.roles.includes("RESEARCHER")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!canUseIntelligenceDashboard(user.id)) {
    return NextResponse.json(
      { error: "Intelligence dashboard not enabled for this account" },
      { status: 403 }
    );
  }

  const url = new URL(req.url);
  const page = Number(url.searchParams.get("page") || "1");
  const pageSize = Number(url.searchParams.get("pageSize") || "20");
  const yearRaw = url.searchParams.get("year");
  const q = url.searchParams.get("q") || undefined;
  const source = url.searchParams.get("source") || undefined;
  const type = url.searchParams.get("type") || undefined;
  const reviewStatus = url.searchParams.get("reviewStatus") || undefined;
  const sortBy = url.searchParams.get("sortBy") || undefined;
  const sortDir = url.searchParams.get("sortDir") || undefined;
  const year =
    yearRaw === "UNKNOWN"
      ? ("UNKNOWN" as const)
      : yearRaw
        ? Number(yearRaw)
        : undefined;

  const data = await readResearchAnalyticsWorks({
    userId: user.id,
    page: Number.isFinite(page) ? page : 1,
    pageSize: Number.isFinite(pageSize) ? pageSize : 20,
    year:
      typeof year === "number" && Number.isFinite(year)
        ? year
        : year === "UNKNOWN"
          ? "UNKNOWN"
          : undefined,
    q,
    source: source || undefined,
    type: type || undefined,
    reviewStatus: reviewStatus || undefined,
    sortBy:
      sortBy === "citations" || sortBy === "year" ? sortBy : undefined,
    sortDir: sortDir === "asc" || sortDir === "desc" ? sortDir : undefined,
  });

  return NextResponse.json(data);
}
