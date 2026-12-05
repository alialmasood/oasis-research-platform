import { getSessionUser } from "@/lib/middleware";
import { assertSameOriginMutation } from "@/lib/notifications";
import {
  pushErrorResponse,
  pushJson,
  unregisterAllPushDevicesForUser,
  unregisterPushDevice,
} from "@/lib/push";

export async function POST(request: Request) {
  try {
    const originError = assertSameOriginMutation(request);
    if (originError) return originError;

    const user = await getSessionUser();
    if (!user) {
      return pushJson({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const all = Boolean((body as { all?: boolean }).all);
    if (all) {
      const result = await unregisterAllPushDevicesForUser(user.id);
      return pushJson({ ok: true, ...result });
    }

    const result = await unregisterPushDevice({
      userId: user.id,
      deviceId: (body as { deviceId?: string }).deviceId ?? null,
      fcmToken: (body as { fcmToken?: string }).fcmToken ?? null,
    });
    return pushJson({ ok: true, ...result });
  } catch (error) {
    return pushErrorResponse(error);
  }
}
