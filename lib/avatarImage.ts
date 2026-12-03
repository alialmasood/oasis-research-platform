import sharp from "sharp";

/** الحد الأقصى لحجم ملف الرفع قبل المعالجة */
export const AVATAR_UPLOAD_MAX_BYTES = 1 * 1024 * 1024; // 1MB

/** أقصى بُعد للصورة المخزّنة (مربع الملف الشخصي) */
const AVATAR_MAX_EDGE = 512;

const ALLOWED_UPLOAD_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export function isAllowedAvatarMime(type: string): boolean {
  return ALLOWED_UPLOAD_TYPES.has(type);
}

/**
 * ضغط وتوحيد الصورة الشخصية إلى WebP بحجم صغير
 * لتقليل استهلاك الذاكرة والتخزين في قاعدة البيانات.
 */
export async function compressAvatarToWebp(
  input: Buffer
): Promise<{ buffer: Buffer; mimeType: "image/webp" }> {
  const buffer = await sharp(input, {
    failOn: "none",
    sequentialRead: true,
  })
    .rotate() // احترام EXIF orientation
    .resize(AVATAR_MAX_EDGE, AVATAR_MAX_EDGE, {
      fit: "cover",
      position: "centre",
      withoutEnlargement: true,
    })
    .webp({
      quality: 78,
      effort: 4,
      smartSubsample: true,
    })
    .toBuffer();

  return { buffer, mimeType: "image/webp" };
}
