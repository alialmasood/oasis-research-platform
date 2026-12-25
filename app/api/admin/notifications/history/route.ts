import { getSessionUser } from "@/lib/middleware";
import {
  jsonNoStore,
  notificationErrorResponse,
} from "@/lib/notifications";
import { listAdminBroadcastCampaigns } from "@/lib/notifications/adminBroadcast";
import { loadNotificationSender } from "@/lib/auth/notificationSender";

export async function GET(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return jsonNoStore({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401 });
    }
    const sender = await loadNotificationSender();
    if (!sender) {
      return jsonNoStore({ error: "Forbidden", code: "FORBIDDEN" }, { status: 403 });
    }

    const url = new URL(request.url);
    const page = await listAdminBroadcastCampaigns({
      limit: Number(url.searchParams.get("limit") ?? 20) || 20,
      cursor: url.searchParams.get("cursor"),
      adminId: sender.kind === "entity" ? sender.userId : null,
    });
    return jsonNoStore(page);
  } catch (error) {
    return notificationErrorResponse(error);
  }
}
