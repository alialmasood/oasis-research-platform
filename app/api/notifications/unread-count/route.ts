import { getSessionUser } from "@/lib/middleware";
import {
  getUnreadCount,
  jsonNoStore,
  notificationErrorResponse,
} from "@/lib/notifications";

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return jsonNoStore({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401 });
    }

    const count = await getUnreadCount(user.id);
    return jsonNoStore({ count });
  } catch (error) {
    return notificationErrorResponse(error);
  }
}
