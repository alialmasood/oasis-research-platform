import { getSessionUser } from "@/lib/middleware";
import {
  assertSameOriginMutation,
  jsonNoStore,
  notificationErrorResponse,
  isNotificationError,
} from "@/lib/notifications";
import {
  ADMIN_AUDIENCE_TYPES,
  resolveAdminBroadcastRecipients,
  type AdminAudienceType,
} from "@/lib/notifications/adminBroadcast";

export async function POST(request: Request) {
  try {
    const originError = assertSameOriginMutation(request);
    if (originError) return originError;

    const user = await getSessionUser();
    if (!user) {
      return jsonNoStore({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401 });
    }
    if (!user.roles.includes("ADMIN")) {
      return jsonNoStore({ error: "Forbidden", code: "FORBIDDEN" }, { status: 403 });
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return jsonNoStore({ error: "بيانات غير صالحة", code: "VALIDATION" }, { status: 400 });
    }

    const audienceType = String((body as { audienceType?: string }).audienceType ?? "");
    if (!(ADMIN_AUDIENCE_TYPES as readonly string[]).includes(audienceType)) {
      return jsonNoStore({ error: "فئة مستهدفة غير صالحة", code: "VALIDATION" }, { status: 400 });
    }

    const resolved = await resolveAdminBroadcastRecipients({
      audienceType: audienceType as AdminAudienceType,
      entity: (body as { entity?: string }).entity ?? null,
      department: (body as { department?: string }).department ?? null,
      userIds: Array.isArray((body as { userIds?: unknown }).userIds)
        ? ((body as { userIds: unknown[] }).userIds.filter(
            (id): id is string => typeof id === "string"
          ))
        : null,
    });

    return jsonNoStore({
      count: resolved.count,
      labelAr: resolved.labelAr,
    });
  } catch (error) {
    if (isNotificationError(error)) return notificationErrorResponse(error);
    return notificationErrorResponse(error);
  }
}
