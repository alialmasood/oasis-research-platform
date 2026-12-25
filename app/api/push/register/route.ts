import { getSessionUser } from "@/lib/middleware";
import { assertSameOriginMutation } from "@/lib/notifications";
import {
  pushErrorResponse,
  pushJson,
  registerPushDevice,
} from "@/lib/push";
import { canUseMandatoryPush } from "@/lib/push/access";

export async function POST(request: Request) {
  try {
    const originError = assertSameOriginMutation(request);
    if (originError) return originError;

    const user = await getSessionUser();
    if (!user) {
      return pushJson({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401 });
    }
    if (!canUseMandatoryPush(user.roles)) {
      return pushJson({ error: "Forbidden", code: "FORBIDDEN" }, { status: 403 });
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return pushJson({ error: "بيانات غير صالحة", code: "VALIDATION" }, { status: 400 });
    }

    const device = await registerPushDevice({
      userId: user.id,
      deviceId: String((body as { deviceId?: string }).deviceId ?? ""),
      fcmToken: String((body as { fcmToken?: string }).fcmToken ?? ""),
      platform: (body as { platform?: string }).platform ?? null,
      userAgent:
        (body as { userAgent?: string }).userAgent ??
        request.headers.get("user-agent"),
    });

    return pushJson({
      ok: true,
      device,
      message: "تم تسجيل الجهاز بنجاح",
    });
  } catch (error) {
    return pushErrorResponse(error);
  }
}
