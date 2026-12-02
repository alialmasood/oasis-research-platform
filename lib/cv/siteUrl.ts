const PRODUCTION_ORIGIN = "https://uobresearch.edu.iq";

/**
 * عنوان المنصة العام المستخدم في الروابط والفهرسة (Google).
 * في الإنتاج: يُفضَّل NEXT_PUBLIC_SITE_URL=https://uobresearch.edu.iq
 * ويُرفض localhost كأصل SEO حتى لو وُجد بالخطأ في البيئة.
 */
export function getSiteOrigin(): string {
  const fromEnv =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.NEXTAUTH_URL?.trim() ||
    process.env.VERCEL_URL?.trim();

  if (fromEnv) {
    const normalized = (
      fromEnv.startsWith("http://") || fromEnv.startsWith("https://")
        ? fromEnv
        : `https://${fromEnv}`
    ).replace(/\/$/, "");

    if (
      process.env.NODE_ENV === "production" &&
      /localhost|127\.0\.0\.1/i.test(normalized)
    ) {
      return PRODUCTION_ORIGIN;
    }
    return normalized;
  }

  if (process.env.NODE_ENV === "production") {
    return PRODUCTION_ORIGIN;
  }

  return "http://localhost:3000";
}
