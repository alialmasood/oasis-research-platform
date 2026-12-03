/**
 * يجزّئ الاسم العربي إلى أجزاء ذات معنى (يتجاهل الفراغات الزائدة).
 */
export function splitArabicFullNameParts(fullNameAr: string | null | undefined): string[] {
  if (!fullNameAr?.trim()) return [];
  return fullNameAr
    .trim()
    .split(/\s+/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/** الاسم الثلاثي مكتمل عندما يحتوي على 3 أجزاء فأكثر */
export function isCompleteTripleArabicName(
  fullNameAr: string | null | undefined
): boolean {
  return splitArabicFullNameParts(fullNameAr).length >= 3;
}
