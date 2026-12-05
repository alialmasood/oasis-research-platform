/**
 * Display and calendar-day helpers for notifications.
 * Storage remains UTC/timestamptz; calendar interpretation uses Asia/Baghdad.
 * Iraq does not observe DST; Asia/Baghdad is fixed UTC+3.
 */

export const NOTIFICATION_TIME_ZONE = "Asia/Baghdad";
export const BAGHDAD_OFFSET = "+03:00";

/** Format an instant as YYYY-MM-DD in Asia/Baghdad. */
export function formatYmdInBaghdad(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: NOTIFICATION_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** Inclusive start of a Baghdad calendar day for DB range filters. */
export function baghdadDayStart(ymd: string): Date {
  return new Date(`${ymd}T00:00:00.000${BAGHDAD_OFFSET}`);
}

/** Inclusive end of a Baghdad calendar day for DB range filters. */
export function baghdadDayEnd(ymd: string): Date {
  return new Date(`${ymd}T23:59:59.999${BAGHDAD_OFFSET}`);
}

export function formatRelativeAr(iso: string, now = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const diffSec = Math.round((date.getTime() - now.getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat("ar", { numeric: "auto" });
  const abs = Math.abs(diffSec);
  if (abs < 60) return rtf.format(Math.round(diffSec / 1), "second");
  if (abs < 3600) return rtf.format(Math.round(diffSec / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), "hour");
  if (abs < 604800) return rtf.format(Math.round(diffSec / 86400), "day");
  return formatFullDateAr(iso, { includeTime: false });
}

export function formatFullDateAr(
  iso: string,
  options?: { includeTime?: boolean }
): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const includeTime = options?.includeTime !== false;
  return date.toLocaleString("ar-IQ", {
    timeZone: NOTIFICATION_TIME_ZONE,
    year: "numeric",
    month: includeTime ? "long" : "short",
    day: "numeric",
    ...(includeTime
      ? { hour: "2-digit", minute: "2-digit" as const }
      : {}),
  });
}

export function dateGroupLabelAr(iso: string, now = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "تواريخ سابقة";

  const dateYmd = formatYmdInBaghdad(date);
  const todayYmd = formatYmdInBaghdad(now);
  const yesterdayYmd = formatYmdInBaghdad(
    new Date(baghdadDayStart(todayYmd).getTime() - 24 * 60 * 60 * 1000)
  );

  if (dateYmd === todayYmd) return "اليوم";
  if (dateYmd === yesterdayYmd) return "أمس";
  return date.toLocaleDateString("ar-IQ", {
    timeZone: NOTIFICATION_TIME_ZONE,
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}
