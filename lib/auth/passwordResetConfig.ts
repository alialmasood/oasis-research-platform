function parseBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === "") return fallback;
  const normalized = value.trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "off"].includes(normalized)) return false;
  return fallback;
}

function parsePositiveInt(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

/** هل ميزة الاستعادة مفعّلة للإرسال الفعلي؟ */
export function isPasswordResetEnabled(): boolean {
  return parseBoolean(process.env.PASSWORD_RESET_ENABLED, false);
}

export function getPasswordResetTtlMinutes(): number {
  return parsePositiveInt(process.env.PASSWORD_RESET_TTL_MINUTES, 30);
}

/**
 * عنوان المنصة الموثوق لبناء روابط الاستعادة.
 * لا يعتمد على Host/Origin من الطلب.
 */
export function getAppBaseUrl(): string | null {
  const raw = process.env.APP_BASE_URL?.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function getPasswordResetMaxEmailsPerHour(): number {
  return parsePositiveInt(process.env.PASSWORD_RESET_MAX_EMAILS_PER_HOUR, 30);
}

export const PASSWORD_RESET_GENERIC_MESSAGE =
  "إذا كان البريد الإلكتروني مرتبطًا بحساب مسجل ومؤهل في منصة واحة الباحث، فسيتم إرسال رابط استعادة كلمة المرور إليه. يرجى مراجعة صندوق البريد الوارد أو البريد غير المرغوب فيه.";

/** الحد الأدنى لكلمة المرور عند الاستعادة (متوافق مع التسجيل) */
export const PASSWORD_RESET_MIN_LENGTH = 8;

/** الحد الأقصى الآمن لـ bcrypt بالبايت (UTF-8) */
export const PASSWORD_RESET_MAX_BYTES = 72;
