/**
 * Server-side notification foundation (Phase 1B).
 * Do not import from Client Components.
 */

export { NotificationError, isNotificationError } from "./errors";
export { buildDedupeKey, parseDedupeKey } from "./dedupe";
export { sanitizeInternalLink } from "./links";
export {
  createNotification,
  createNotifications,
  listNotifications,
  getUnreadCount,
  getNotificationStats,
  markAsRead,
  markAllAsRead,
  markDirectMessageNotificationsRead,
  toPublicNotification,
  decodeCursor,
  scheduleNotificationPush,
} from "./service";
export type {
  CreateNotificationInput,
  CreateNotificationResult,
  ListNotificationsQuery,
  NotificationListPage,
  NotificationPublicDTO,
  NotificationStats,
  NotificationReadState,
  NotificationSource,
  NotificationDbClient,
} from "./types";
export {
  DEFAULT_NOTIFICATION_LIMIT,
  MAX_NOTIFICATION_LIMIT,
  listNotificationsQuerySchema,
  notificationIdSchema,
} from "./validation";
export {
  KNOWN_NOTIFICATION_TYPES,
  NOTIFICATION_TYPE_LABELS_AR,
  notificationTypeLabelAr,
  isKnownNotificationType,
  NOTIFICATION_SEARCH_MAX,
} from "./catalog";
export type { KnownNotificationType } from "./catalog";
export {
  NOTIFICATION_TIME_ZONE,
  baghdadDayStart,
  baghdadDayEnd,
  formatYmdInBaghdad,
  formatRelativeAr,
  formatFullDateAr,
  dateGroupLabelAr,
} from "./datetime";
export {
  assertSameOriginMutation,
  jsonNoStore,
  notificationErrorResponse,
  NO_STORE_HEADERS,
} from "./http";
