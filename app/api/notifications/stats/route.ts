import { getSessionUser } from "@/lib/middleware";
import {
  getNotificationStats,
  jsonNoStore,
  notificationErrorResponse,
} from "@/lib/notifications";

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return jsonNoStore({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401 });
    }

    const stats = await getNotificationStats(user.id);
    return jsonNoStore(stats);
  } catch (error) {
    return notificationErrorResponse(error);
  }
}
