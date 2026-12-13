import { getSessionUser } from "@/lib/middleware";
import {
  assertSameOriginMutation,
  isNotificationError,
  jsonNoStore,
  notificationErrorResponse,
} from "@/lib/notifications";
import { sendAdminPrivateNotice } from "@/lib/notifications/adminPrivateNotice";

export async function POST(request: Request) {
  try {
    const originError = assertSameOriginMutation(request);
    if (originError) return originError;

    const user = await getSessionUser();
    if (!user) {
      return jsonNoStore({ error: "غير مصرح", code: "UNAUTHORIZED" }, { status: 401 });
    }
    if (!user.roles.includes("ADMIN")) {
      return jsonNoStore({ error: "غير مصرح", code: "FORBIDDEN" }, { status: 403 });
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return jsonNoStore({ error: "بيانات غير صالحة", code: "VALIDATION" }, { status: 400 });
    }

    const targetId = String((body as { userId?: string }).userId ?? "");
    const title = String((body as { title?: string }).title ?? "إشعار خاص من الإدارة");
    const message = String((body as { body?: string }).body ?? "");

    const result = await sendAdminPrivateNotice({
      adminId: user.id,
      targetId,
      title,
      body: message,
    });

    return jsonNoStore({
      ok: true,
      created: result.created,
      id: result.notification.id,
    });
  } catch (error) {
    if (isNotificationError(error)) return notificationErrorResponse(error);
    return jsonNoStore({ error: "تعذر إرسال الإشعار" }, { status: 500 });
  }
}
