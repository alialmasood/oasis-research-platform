import { getSessionUser } from "@/lib/middleware";
import {
  jsonNoStore,
  notificationErrorResponse,
} from "@/lib/notifications";
import { listAdminBroadcastCampaigns } from "@/lib/notifications/adminBroadcast";

export async function GET(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return jsonNoStore({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401 });
    }
    if (!user.roles.includes("ADMIN")) {
      return jsonNoStore({ error: "Forbidden", code: "FORBIDDEN" }, { status: 403 });
    }

    const url = new URL(request.url);
    const page = await listAdminBroadcastCampaigns({
      limit: Number(url.searchParams.get("limit") ?? 20) || 20,
      cursor: url.searchParams.get("cursor"),
    });
    return jsonNoStore(page);
  } catch (error) {
    return notificationErrorResponse(error);
  }
}
