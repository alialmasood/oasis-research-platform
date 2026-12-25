/** قيم منشورة في ملفات المشروع: من يعرفها يستطيع تزوير جلسة أي مستخدم. */
const PUBLIC_VALUES = new Set([
  "default-secret-key-change-in-production",
  "change-me-in-production",
  "your-secret-key-here-change-in-production",
]);

const DEV_FALLBACK = "default-secret-key-change-in-production";
let warned = false;

/** تُقرأ عند الاستخدام لا عند الاستيراد، كي لا يتطلب بناء المشروع وجود المفتاح. */
export function getSessionSecretText(
  env: Record<string, string | undefined> = process.env
): string {
  const value = env.NEXTAUTH_SECRET?.trim();
  if (value && !PUBLIC_VALUES.has(value)) return value;

  const problem =
    "NEXTAUTH_SECRET is missing or still a sample value. Generate one with: openssl rand -base64 32";
  if (env.NODE_ENV === "production") throw new Error(problem);
  if (!warned) {
    warned = true;
    console.warn(`[auth] ${problem} (allowed in development only)`);
  }
  return value || DEV_FALLBACK;
}

export function getSessionSecret(): Uint8Array {
  return new TextEncoder().encode(getSessionSecretText());
}
