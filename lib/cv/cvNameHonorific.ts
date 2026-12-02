import type { CvLocale } from "./cvLocale";

export type CvHonorificInput = {
  academicTitle?: string | null;
  gender?: string | null;
  /** هل الباحث حاصل على شهادة دكتوراه (أي مؤهل) */
  hasPhd: boolean;
  locale: CvLocale;
};

type TitleRank =
  | "professor"
  | "assistant_professor"
  | "lecturer"
  | "assistant_lecturer"
  | "other";

function normalizeKey(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function isFemale(gender: string | null | undefined): boolean {
  if (!gender) return false;
  const g = normalizeKey(gender).toLowerCase();
  return (
    g === "female" ||
    g === "fem" ||
    g === "f" ||
    g === "أنثى" ||
    g === "انثى"
  );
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
    lower === "associate professor"
  ) {
    return "assistant_professor";
  }

  if (
    raw === "مدرس مساعد" ||
    lower === "assistant lecturer" ||
    lower === "asst. lecturer" ||
    lower === "asst lecturer"
  ) {
    return "assistant_lecturer";
  }

  if (raw === "مدرس" || lower === "lecturer") {
    return "lecturer";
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
    lower.includes("doctorate") ||
    lower.includes("دكتوراه")
  );
}

/** هل أي مؤهل يشير إلى دكتوراه */
export function degreesIncludePhd(
  degrees: Array<{ degree?: string | null } | string | null | undefined>
): boolean {
  return degrees.some((d) =>
    degreeIndicatesPhd(typeof d === "string" ? d : d?.degree)
  );
}

/**
 * صيغة اللقب أمام الاسم في السيرة:
 * - اللقب العلمي بصيغة المعرفة (المدرس / المدرس المساعد / الأستاذ ...)
 * - مع الدكتوراه فقط تُضاف «الدكتور/الدكتورة» بعد اللقب
 * - لا تُعرض كلمة الماجستير ولا صيغ السيد/السيدة
 */
export function resolveCvNameHonorific(input: CvHonorificInput): string | null {
  const female = isFemale(input.gender);
  const rank = resolveTitleRank(input.academicTitle);
  const phd = input.hasPhd === true;

  if (input.locale === "en") {
    if (rank === "professor") return phd ? "Prof. Dr." : "Prof.";
    if (rank === "assistant_professor") {
      return phd ? "Asst. Prof. Dr." : "Asst. Prof.";
    }
    if (rank === "lecturer") return phd ? "Lecturer Dr." : "Lecturer";
    if (rank === "assistant_lecturer") {
      return phd ? "Asst. Lecturer Dr." : "Asst. Lecturer";
    }
    return null;
  }

  // العربية
  if (rank === "professor") {
    if (phd) return female ? "الأستاذة الدكتورة" : "الأستاذ الدكتور";
    return female ? "الأستاذة" : "الأستاذ";
  }
  if (rank === "assistant_professor") {
    if (phd) {
      return female ? "الأستاذة المساعدة الدكتورة" : "الأستاذ المساعد الدكتور";
    }
    return female ? "الأستاذة المساعدة" : "الأستاذ المساعد";
  }
  if (rank === "lecturer") {
    if (phd) return female ? "المدرسة الدكتورة" : "المدرس الدكتور";
    return female ? "المدرسة" : "المدرس";
  }
  if (rank === "assistant_lecturer") {
    if (phd) {
      return female ? "المدرسة المساعدة الدكتورة" : "المدرس المساعد الدكتور";
    }
    return female ? "المدرسة المساعدة" : "المدرس المساعد";
  }

  return null;
}

/** إزالة تكرار اللقب/التكريم إن وُجد في بداية الاسم */
export function stripLeadingHonorific(name: string, locale: CvLocale): string {
  const trimmed = name.trim();
  if (!trimmed) return trimmed;

  if (locale === "en") {
    return trimmed
      .replace(
        /^(asst\.?\s*lecturer\s*dr\.|lecturer\s*dr\.|asst\.?\s*prof\.?\s*dr\.|prof\.?\s*dr\.|asst\.?\s*lecturer|lecturer|asst\.?\s*prof\.?|prof\.?|dr\.|mr\.|mrs\.|ms\.|miss)\s+/i,
        ""
      )
      .trim();
  }

  return trimmed
    .replace(
      /^(المدرسة المساعدة الدكتورة|المدرس المساعد الدكتور|المدرسة الدكتورة|المدرس الدكتور|الأستاذة المساعدة الدكتورة|الأستاذ المساعد الدكتور|الأستاذة الدكتورة|الأستاذ الدكتور|المدرسة المساعدة|المدرس المساعد|المدرسة|المدرس|الأستاذة المساعدة|الأستاذ المساعد|الأستاذة|الأستاذ|الدكتورة|الدكتور|السيدة|السيد)\s+/u,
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
