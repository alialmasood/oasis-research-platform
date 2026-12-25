import { getSessionUser } from "@/lib/middleware";
import {
  jsonNoStore,
  notificationErrorResponse,
} from "@/lib/notifications";
import { searchAdminResearchers } from "@/lib/notifications/adminBroadcast";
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
    const items = await searchAdminResearchers({
      q: url.searchParams.get("q"),
      entity: sender.kind === "entity" ? sender.manager.entity : url.searchParams.get("entity"),
      department: url.searchParams.get("department"),
      limit: Number(url.searchParams.get("limit") ?? 20) || 20,
    });
    return jsonNoStore({ items });
  } catch (error) {
    return notificationErrorResponse(error);
  }
}
