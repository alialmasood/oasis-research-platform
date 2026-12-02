import type { CvLocale } from "./cvLocale";

export type CvHonorificInput = {
  academicTitle?: string | null;
  gender?: string | null;
  /** هل أعلى/آخر شهادة دكتوراه */
  hasPhd: boolean;
  locale: CvLocale;
};

type TitleRank = "professor" | "assistant_professor" | "lecturer_family" | "other";

function normalizeKey(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function isFemale(gender: string | null | undefined): boolean {
  if (!gender) return false;
  const g = normalizeKey(gender).toLowerCase();
  return g === "female" || g === "fem" || g === "f" || g === "أنثى" || g === "انثى";
}

function resolveTitleRank(academicTitle: string | null | undefined): TitleRank {
  if (!academicTitle) return "other";
  const raw = normalizeKey(academicTitle);
  const lower = raw.toLowerCase();

  if (
    raw === "أستاذ" ||
    raw === "استاذ" ||
    lower === "professor" ||
    lower === "prof." ||
    lower === "prof"
  ) {
    return "professor";
  }

  if (
    raw === "أستاذ مساعد" ||
    raw === "استاذ مساعد" ||
    lower === "assistant professor" ||
    lower === "asst. professor" ||
    lower === "asst professor" ||
    lower === "associate professor" // بعض الترجمات الخاطئة
  ) {
    return "assistant_professor";
  }

  if (
    raw === "مدرس" ||
    raw === "مدرس مساعد" ||
    lower === "lecturer" ||
    lower === "assistant lecturer" ||
    lower === "asst. lecturer" ||
    lower === "asst lecturer"
  ) {
    return "lecturer_family";
  }

  return "other";
}

/** كشف شهادة دكتوراه من رمز الخام أو التسمية المعروضة */
export function degreeIndicatesPhd(degree: string | null | undefined): boolean {
  if (!degree) return false;
  const d = normalizeKey(degree);
  const lower = d.toLowerCase();
  return (
    d === "PHD" ||
    d === "دكتوراه" ||
    lower === "phd" ||
    lower === "ph.d" ||
    lower === "ph.d." ||
    lower === "doctorate" ||
    lower === "doctoral" ||
    lower.includes("phd") ||
    lower.includes("doctorate")
  );
}

/**
 * صيغة التكريم أمام اسم الباحث:
 * - دكتوراه + أستاذ → الأستاذ الدكتور / الأستاذة الدكتورة
 * - دكتوراه + أستاذ مساعد → الأستاذ المساعد الدكتور / الأستاذة المساعدة الدكتورة
 * - دكتوراه + مدرس|مدرس مساعد → الدكتور / الدكتورة
 * - غير ذلك → السيد / السيدة حسب الجنس
 */
export function resolveCvNameHonorific(input: CvHonorificInput): string {
  const female = isFemale(input.gender);
  const rank = resolveTitleRank(input.academicTitle);

  if (input.locale === "en") {
    if (input.hasPhd) {
      if (rank === "professor") return "Prof. Dr.";
      if (rank === "assistant_professor") return "Asst. Prof. Dr.";
      if (rank === "lecturer_family") return "Dr.";
    }
    return female ? "Ms." : "Mr.";
  }

  // العربية مع مراعاة الجنس
  if (input.hasPhd) {
    if (rank === "professor") {
      return female ? "الأستاذة الدكتورة" : "الأستاذ الدكتور";
    }
    if (rank === "assistant_professor") {
      return female ? "الأستاذة المساعدة الدكتورة" : "الأستاذ المساعد الدكتور";
    }
    if (rank === "lecturer_family") {
      return female ? "الدكتورة" : "الدكتور";
    }
  }

  return female ? "السيدة" : "السيد";
}

/** إزالة تكرار التكريم إن وُجد في بداية الاسم */
export function stripLeadingHonorific(name: string, locale: CvLocale): string {
  const trimmed = name.trim();
  if (!trimmed) return trimmed;

  if (locale === "en") {
    return trimmed
      .replace(
        /^(asst\.?\s*prof\.?\s*dr\.|prof\.?\s*dr\.|dr\.|mr\.|mrs\.|ms\.|miss)\s+/i,
        ""
      )
      .trim();
  }

  return trimmed
    .replace(
      /^(الأستاذة المساعدة الدكتورة|الأستاذ المساعد الدكتور|الأستاذة الدكتورة|الأستاذ الدكتور|الدكتورة|الدكتور|السيدة|السيد)\s+/u,
      ""
    )
    .trim();
}

export function formatCvDisplayName(
  name: string,
  honorific: string | null | undefined,
  locale: CvLocale
): string {
  const cleanName = stripLeadingHonorific(name, locale);
  const prefix = honorific?.trim();
  if (!prefix) return cleanName;
  return `${prefix} ${cleanName}`.trim();
}
