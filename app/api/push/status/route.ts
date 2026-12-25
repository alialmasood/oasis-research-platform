import { getSessionUser } from "@/lib/middleware";
import {
  getPushRuntimeStatus,
  isDeviceRegisteredForUser,
  pushErrorResponse,
  pushJson,
} from "@/lib/push";
import { canUseMandatoryPush } from "@/lib/push/access";

export async function GET(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return pushJson({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401 });
    }
    if (!canUseMandatoryPush(user.roles)) {
      return pushJson({ error: "Forbidden", code: "FORBIDDEN" }, { status: 403 });
    }

    const url = new URL(request.url);
    const deviceId = url.searchParams.get("deviceId")?.trim() ?? "";
    const runtime = getPushRuntimeStatus();

    let deviceRegistered = false;
    // Without deviceId we cannot prove *this browser* is registered.
    // Account-level registration on another device must not unlock the gate.
    if (deviceId && runtime.enabled && runtime.configured) {
      deviceRegistered = await isDeviceRegisteredForUser({
        userId: user.id,
        deviceId,
      });
    }

    const needsActivation =
      runtime.gateActive && !deviceRegistered;

    return pushJson({
      ...runtime,
      deviceRegistered,
      needsActivation,
      deviceIdProvided: Boolean(deviceId),
      userId: user.id,
    });
  } catch (error) {
    return pushErrorResponse(error);
  }
}
