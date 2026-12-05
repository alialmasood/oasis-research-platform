import { getSessionUser } from "@/lib/middleware";
import {
  jsonNoStore,
  notificationErrorResponse,
} from "@/lib/notifications";
import { listAdminAudienceOptions } from "@/lib/notifications/adminBroadcast";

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
    const entity = url.searchParams.get("entity");
    const options = await listAdminAudienceOptions(entity);
    return jsonNoStore(options);
  } catch (error) {
    return notificationErrorResponse(error);
  }
}
