import { getSessionUser } from "@/lib/middleware";
import {
  assertSameOriginMutation,
  jsonNoStore,
  markAsRead,
  notificationErrorResponse,
  notificationIdSchema,
} from "@/lib/notifications";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const originError = assertSameOriginMutation(request);
    if (originError) return originError;

    const user = await getSessionUser();
    if (!user) {
      return jsonNoStore({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401 });
    }

    const { id } = await context.params;
    const parsedId = notificationIdSchema.safeParse(id);
    if (!parsedId.success) {
      return jsonNoStore({ error: "معرّف غير صالح", code: "VALIDATION" }, { status: 400 });
    }

    const notification = await markAsRead(user.id, parsedId.data);
    return jsonNoStore({ notification });
  } catch (error) {
    return notificationErrorResponse(error);
  }
}
