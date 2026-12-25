import { getSessionUser } from "@/lib/middleware";
import {
  jsonNoStore,
  notificationErrorResponse,
} from "@/lib/notifications";
import { listAdminAudienceOptions } from "@/lib/notifications/adminBroadcast";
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
    const requestedEntity = url.searchParams.get("entity");
    const entity =
      sender.kind === "entity" ? sender.manager.entity : requestedEntity;
    const options = await listAdminAudienceOptions(entity);
    if (sender.kind === "entity") {
      return jsonNoStore({
        ...options,
        entities: [sender.manager.entity],
      });
    }
    return jsonNoStore(options);
  } catch (error) {
    return notificationErrorResponse(error);
  }
}
