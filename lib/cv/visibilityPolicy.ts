/**
 * سياسة الظهور الأكاديمي العام (Global Academic Visibility Management).
 * مصدر واحد للمفاتيح والتجميعات والقيم الافتراضية والتحقق.
 */

/**
 * نشر الهاتف/تاريخ الميلاد مسموح عند موافقة الباحث الصريحة فقط.
 * لا يُستنتج من تفعيل الظهور العالمي أو «تمكين كل الأقسام».
 */
export const PERSONAL_SENSITIVE_PUBLICATION_ENABLED = true as boolean;

export const ACADEMIC_SECTION_KEYS = [
  "profile",
  "cv",
  "academicCv",
  "research",
  "conferences",
  "positions",
  "seminars",
  "courses",
  "workshops",
  "assignments",
  "thanks",
  "committees",
  "certificates",
  "journals",
  "supervision",
  "reviewing",
  "volunteering",
  "fieldVisits",
] as const;

export type AcademicSectionKey = (typeof ACADEMIC_SECTION_KEYS)[number];

export type SectionsRecord = Record<AcademicSectionKey, boolean>;

export type SectionLabels = { ar: string; en: string };

export const SECTION_LABELS: Record<AcademicSectionKey, SectionLabels> = {
  profile: { ar: "الملف الشخصي", en: "Profile" },
  cv: { ar: "السيرة الذاتية", en: "Curriculum Vitae" },
  academicCv: { ar: "السيرة الأكاديمية", en: "Academic CV" },
  research: { ar: "البحوث", en: "Research" },
  journals: { ar: "المجلات العلمية", en: "Journals" },
  conferences: { ar: "المؤتمرات", en: "Conferences" },
  seminars: { ar: "الندوات", en: "Seminars" },
  courses: { ar: "الدورات", en: "Courses" },
  workshops: { ar: "ورش العمل", en: "Workshops" },
  positions: { ar: "المناصب", en: "Positions" },
  assignments: { ar: "التكليفات", en: "Assignments" },
  committees: { ar: "اللجان", en: "Committees" },
  supervision: { ar: "الإشراف على الطلبة", en: "Supervision" },
  reviewing: { ar: "التقويم العلمي", en: "Reviewing" },
  thanks: { ar: "كتب الشكر", en: "Thanks Letters" },
  certificates: { ar: "الشهادات", en: "Certificates" },
  volunteering: { ar: "العمل التطوعي", en: "Volunteering" },
  fieldVisits: { ar: "الزيارات الميدانية", en: "Field Visits" },
};

export type SectionGroup = {
  id: string;
  ar: string;
  en: string;
  keys: readonly AcademicSectionKey[];
};

export const SECTION_GROUPS: readonly SectionGroup[] = [
  {
    id: "profileAndCv",
    ar: "الملف الأكاديمي والسير",
    en: "Academic Profile & CVs",
    keys: ["profile", "cv", "academicCv"],
  },
  {
    id: "researchOutput",
    ar: "الإنتاج البحثي",
    en: "Research Output",
    keys: ["research", "journals"],
  },
  {
    id: "scientificActivities",
    ar: "النشاطات العلمية",
    en: "Scientific Activities",
    keys: ["conferences", "seminars", "courses", "workshops"],
  },
  {
    id: "positionsAndCommittees",
    ar: "المناصب والتكليفات واللجان",
    en: "Positions, Assignments & Committees",
    keys: ["positions", "assignments", "committees"],
  },
  {
    id: "supervisionAndReview",
    ar: "الإشراف والتقويم",
    en: "Supervision & Reviewing",
    keys: ["supervision", "reviewing"],
  },
  {
    id: "achievements",
    ar: "الإنجازات",
    en: "Achievements",
    keys: ["thanks", "certificates"],
  },
  {
    id: "community",
    ar: "مجتمعي/ميداني",
    en: "Community & Field",
    keys: ["volunteering", "fieldVisits"],
  },
];

export function isAcademicSectionKey(value: string): value is AcademicSectionKey {
  return (ACADEMIC_SECTION_KEYS as readonly string[]).includes(value);
}

/** كل الأقسام مفعّلة افتراضياً */
export function defaultSections(): SectionsRecord {
  const out = {} as SectionsRecord;
  for (const key of ACADEMIC_SECTION_KEYS) out[key] = true;
  return out;
}

/** يحوّل JSON مخزّن إلى سجل صالح؛ المفاتيح الناقصة/غير المنطقية تأخذ true، والمفاتيح الغريبة تُتجاهل */
export function parseSections(json: unknown): SectionsRecord {
  const result = defaultSections();
  if (json === null || typeof json !== "object" || Array.isArray(json)) {
    return result;
  }
  const record = json as Record<string, unknown>;
  for (const key of ACADEMIC_SECTION_KEYS) {
    const value = record[key];
    if (typeof value === "boolean") result[key] = value;
  }
  return result;
}

/** شكل صف الإعدادات كما يُقرأ من قاعدة البيانات */
export type AcademicVisibilitySettingsLike = {
  sections?: unknown;
  showAvatar?: boolean | null;
  showInstitutionalEmail?: boolean | null;
  phoneConsent?: boolean | null;
  dateOfBirthConsent?: boolean | null;
};

export type AcademicVisibilityResolved = {
  masterEnabled: boolean;
  sections: SectionsRecord;
  showAvatar: boolean;
  showInstitutionalEmail: boolean;
  phoneConsent: boolean;
  dateOfBirthConsent: boolean;
  /** دائماً false طالما PERSONAL_SENSITIVE_PUBLICATION_ENABLED = false */
  canPublishPhone: boolean;
  /** دائماً false طالما PERSONAL_SENSITIVE_PUBLICATION_ENABLED = false */
  canPublishDob: boolean;
};

export function resolveVisibility(
  settings: AcademicVisibilitySettingsLike | null | undefined,
  cvPublicEnabled: boolean
): AcademicVisibilityResolved {
  const phoneConsent = settings?.phoneConsent === true;
  const dateOfBirthConsent = settings?.dateOfBirthConsent === true;
  return {
    masterEnabled: cvPublicEnabled === true,
    sections: parseSections(settings?.sections),
    showAvatar: settings?.showAvatar ?? true,
    showInstitutionalEmail: settings?.showInstitutionalEmail ?? true,
    phoneConsent,
    dateOfBirthConsent,
    canPublishPhone:
      PERSONAL_SENSITIVE_PUBLICATION_ENABLED === true && phoneConsent,
    canPublishDob:
      PERSONAL_SENSITIVE_PUBLICATION_ENABLED === true && dateOfBirthConsent,
  };
}

export function isSectionPublic(
  resolved: AcademicVisibilityResolved,
  key: AcademicSectionKey
): boolean {
  if (!resolved.masterEnabled) return false;
  return resolved.sections[key] === true;
}

/** ربط مفاتيح أقسام النشاطات بمفاتيح FullCvData.activities */
export const ACTIVITY_SECTION_KEYS = [
  "research",
  "conferences",
  "positions",
  "seminars",
  "courses",
  "workshops",
  "assignments",
  "thanks",
  "committees",
  "certificates",
  "journals",
  "supervision",
  "reviewing",
  "volunteering",
  "fieldVisits",
] as const satisfies readonly AcademicSectionKey[];

export type ActivitySectionKey = (typeof ACTIVITY_SECTION_KEYS)[number];

export type AcademicVisibilityUpdate = {
  cvPublicEnabled?: boolean;
  sections?: Partial<SectionsRecord>;
  showAvatar?: boolean;
  showInstitutionalEmail?: boolean;
  phoneConsent?: boolean;
  dateOfBirthConsent?: boolean;
};

export class VisibilityValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VisibilityValidationError";
  }
}

const ALLOWED_TOP_LEVEL = new Set([
  "cvPublicEnabled",
  "sections",
  "showAvatar",
  "showInstitutionalEmail",
  "phoneConsent",
  "dateOfBirthConsent",
]);

/**
 * يتحقق من مدخلات التحديث. يرفض المفاتيح المجهولة (رمي VisibilityValidationError).
 * يفرض phoneConsent/dateOfBirthConsent = false عندما تكون سياسة النشر غير مفعّلة.
 */
export function sanitizeVisibilityUpdate(input: unknown): AcademicVisibilityUpdate {
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    throw new VisibilityValidationError("بيانات غير صالحة");
  }
  const raw = input as Record<string, unknown>;

  for (const k of Object.keys(raw)) {
    if (!ALLOWED_TOP_LEVEL.has(k)) {
      throw new VisibilityValidationError(`حقل غير معروف: ${k}`);
    }
  }

  const out: AcademicVisibilityUpdate = {};

  const boolField = (
    name: "cvPublicEnabled" | "showAvatar" | "showInstitutionalEmail"
  ) => {
    const v = raw[name];
    if (v === undefined) return;
    if (typeof v !== "boolean") {
      throw new VisibilityValidationError(`قيمة غير صالحة للحقل: ${name}`);
    }
    out[name] = v;
  };
  boolField("cvPublicEnabled");
  boolField("showAvatar");
  boolField("showInstitutionalEmail");

  if (raw.sections !== undefined) {
    const s = raw.sections;
    if (s === null || typeof s !== "object" || Array.isArray(s)) {
      throw new VisibilityValidationError("صيغة الأقسام غير صالحة");
    }
    const sections: Partial<SectionsRecord> = {};
    for (const [k, v] of Object.entries(s as Record<string, unknown>)) {
      if (!isAcademicSectionKey(k)) {
        throw new VisibilityValidationError(`قسم غير معروف: ${k}`);
      }
      if (typeof v !== "boolean") {
        throw new VisibilityValidationError(`قيمة غير صالحة للقسم: ${k}`);
      }
      sections[k] = v;
    }
    out.sections = sections;
  }

  for (const name of ["phoneConsent", "dateOfBirthConsent"] as const) {
    const v = raw[name];
    if (v === undefined) continue;
    if (typeof v !== "boolean") {
      throw new VisibilityValidationError(`قيمة غير صالحة للحقل: ${name}`);
    }
    out[name] = PERSONAL_SENSITIVE_PUBLICATION_ENABLED ? v : false;
  }

  return out;
}
