import { getSessionUser } from "@/lib/middleware";
import {
  assertSameOriginMutation,
  isNotificationError,
  jsonNoStore,
  notificationErrorResponse,
} from "@/lib/notifications";
import {
  ADMIN_AUDIENCE_TYPES,
  sendAdminBroadcast,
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

    const result = await sendAdminBroadcast({
      adminId: user.id,
      idempotencyKey: String((body as { idempotencyKey?: string }).idempotencyKey ?? ""),
      title: String((body as { title?: string }).title ?? ""),
      body: String((body as { body?: string }).body ?? ""),
      audienceType: audienceType as AdminAudienceType,
      entity: (body as { entity?: string }).entity ?? null,
      department: (body as { department?: string }).department ?? null,
      userIds: Array.isArray((body as { userIds?: unknown }).userIds)
        ? ((body as { userIds: unknown[] }).userIds.filter(
            (id): id is string => typeof id === "string"
          ))
        : null,
    });

    const statusCode =
      result.campaign.status === "FAILED"
        ? 422
        : result.partial
          ? 207
          : 200;

    return jsonNoStore(
      {
        campaign: result.campaign,
        created: result.created,
        partial: result.partial,
        message:
          result.campaign.status === "COMPLETED"
            ? "تم إرسال الإشعار بنجاح"
            : result.campaign.status === "PARTIAL"
              ? "اكتمل الإرسال جزئيًا"
              : result.campaign.status === "FAILED"
                ? "فشل إرسال الإشعار"
                : "تمت معالجة الطلب",
      },
      { status: statusCode }
    );
  } catch (error) {
    if (isNotificationError(error) && error.details && typeof error.details === "object") {
      const details = error.details as { campaign?: unknown };
      if (details.campaign) {
        return jsonNoStore(
          {
            error: error.message,
            code: error.code,
            campaign: details.campaign,
          },
          { status: error.status }
        );
      }
    }
    return notificationErrorResponse(error);
  }
}
