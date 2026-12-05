import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/middleware";
import {
  decideJoinRequest,
  type JoinRequestDecisionStatus,
} from "@/lib/collaboration/joinRequestActions";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: requestId } = await params;
  let body: { status?: string } = {};
  try {
    body = await request.json().catch(() => ({}));
  } catch {
    body = {};
  }

  const status = body.status as JoinRequestDecisionStatus | undefined;
  if (!status || !["APPROVED", "REJECTED", "CANCELED"].includes(status)) {
    return NextResponse.json(
      { error: "status must be APPROVED, REJECTED, or CANCELED" },
      { status: 400 }
    );
  }

  const result = await decideJoinRequest({
    actorId: user.id,
    requestId,
    status,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json(result.data);
}
