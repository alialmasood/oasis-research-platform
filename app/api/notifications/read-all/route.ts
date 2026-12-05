import { getSessionUser } from "@/lib/middleware";
import {
  assertSameOriginMutation,
  jsonNoStore,
  markAllAsRead,
  notificationErrorResponse,
} from "@/lib/notifications";

export async function PATCH(request: Request) {
  try {
    const originError = assertSameOriginMutation(request);
    if (originError) return originError;

    const user = await getSessionUser();
    if (!user) {
      return jsonNoStore({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401 });
    }

    const result = await markAllAsRead(user.id);
    return jsonNoStore(result);
  } catch (error) {
    return notificationErrorResponse(error);
  }
}
