import { getSessionUser } from "@/lib/middleware";
import {
  jsonNoStore,
  listNotifications,
  listNotificationsQuerySchema,
  notificationErrorResponse,
} from "@/lib/notifications";

export async function GET(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return jsonNoStore({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401 });
    }

    const url = new URL(request.url);
    const parsed = listNotificationsQuerySchema.safeParse({
      limit: url.searchParams.get("limit") ?? undefined,
      cursor: url.searchParams.get("cursor") ?? undefined,
      unreadOnly: url.searchParams.get("unreadOnly") ?? undefined,
      readState: url.searchParams.get("readState") ?? undefined,
      type: url.searchParams.get("type") ?? undefined,
      q: url.searchParams.get("q") ?? undefined,
      from: url.searchParams.get("from") ?? undefined,
      to: url.searchParams.get("to") ?? undefined,
    });
    if (!parsed.success) {
      return jsonNoStore(
        { error: "معاملات غير صالحة", code: "VALIDATION", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const page = await listNotifications({
      userId: user.id,
      limit: parsed.data.limit,
      cursor: parsed.data.cursor,
      unreadOnly: parsed.data.unreadOnly,
      readState: parsed.data.readState,
      type: parsed.data.type,
      q: parsed.data.q,
      from: parsed.data.from,
      to: parsed.data.to,
      includeSentPrivate:
        parsed.data.type === "ADMIN_PRIVATE" && user.roles.includes("ADMIN"),
    });

    return jsonNoStore(page);
  } catch (error) {
    return notificationErrorResponse(error);
  }
}
