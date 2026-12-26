import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/middleware";
import {
  distributeScholarResults,
  getScholarScanStatus,
  startScholarScan,
} from "@/lib/admin/scholarDistribution";
import {
  scholarLinkRowsFromUnknown,
  scholarMetricRowsFromUnknown,
  scholarPublicationRowsFromUnknown,
} from "@/lib/admin/scholarDistributionShared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function requireAdmin() {
  const user = await getSessionUser();
  if (!user) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  if (!user.roles.includes("ADMIN")) {
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { user };
}

export async function GET(request: Request) {
  const auth = await requireAdmin();
  if ("error" in auth && auth.error) return auth.error;
  const full = new URL(request.url).searchParams.get("full") === "1";
  return NextResponse.json(
    await getScholarScanStatus({ includePublications: full })
  );
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if ("error" in auth && auth.error) return auth.error;

  let body: {
    action?: string;
    rows?: Array<Record<string, unknown>>;
    metrics?: Array<Record<string, unknown>>;
    publications?: Array<Record<string, unknown>>;
  } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const action = String(body.action || "").trim();
  if (action === "scan") {
    const rows = scholarLinkRowsFromUnknown(Array.isArray(body.rows) ? body.rows : []);
    return NextResponse.json(await startScholarScan(rows));
  }
  if (action === "distribute") {
    const metrics = scholarMetricRowsFromUnknown(
      Array.isArray(body.metrics) ? body.metrics : []
    );
    const publications = scholarPublicationRowsFromUnknown(
      Array.isArray(body.publications) ? body.publications : []
    );
    const result = await distributeScholarResults({ metrics, publications });
    return NextResponse.json(result);
  }
  return NextResponse.json({ error: "unknown_action" }, { status: 400 });
}
