import { prisma } from "@/lib/db";
import { resolvePublicUrl } from "@/lib/utils";
import { ensureUserProfileSlug } from "./slug";
import {
  arLabel,
  GENDER_AR,
  ASSIGNMENT_STATUS_AR,
  COMMITTEE_ROLE_AR,
  PARTICIPATION_AR,
  RESEARCH_STATUS_AR,
  PUBLISH_STATUS_AR,
  JOURNAL_ROLE_AR,
  DEGREE_TYPE_AR,
  PROJECT_STATUS_AR,
  REVIEWING_TYPE_AR,
  REVIEWING_STATUS_AR,
  VOLUNTEERING_ROLE_AR,
  FIELD_VISIT_TYPE_AR,
  THANKS_PARTICIPATION_AR,
} from "./labels";
import {
  ASSIGNMENT_STATUS_EN,
  COMMITTEE_ROLE_EN,
  CV_COPY,
  DEGREE_LABELS_EN,
  DEGREE_TYPE_EN,
  FIELD_VISIT_TYPE_EN,
  GENDER_EN,
  JOURNAL_ROLE_EN,
  LANG_LEVEL_EN,
  PARTICIPATION_EN,
  PROJECT_STATUS_EN,
  PUBLISH_STATUS_EN,
  RESEARCH_STATUS_EN,
  REVIEWING_STATUS_EN,
  REVIEWING_TYPE_EN,
  THANKS_PARTICIPATION_EN,
  VOLUNTEERING_ROLE_EN,
  localeLabel,
  type CvLocale,
} from "./cvLocale";
import { toFullyEnglishCvData } from "./cvTranslateEn";
import {
  degreesIncludePhd,
  resolveCvNameHonorific,
} from "./cvNameHonorific";

export type CvListItem = {
  title: string;
  subtitle?: string;
  meta?: string;
  year?: string | number | null;
};

/** سقف أمان فقط — السيرة يجب أن تعرض كل السجلات. */
export const CV_LIST_LIMIT = 500;

/** يضيف الفهرسة العالمية إلى حالة البحث، مثل: منشور · Scopus Q2 */
export function withIndexing(
  status: string | undefined,
  r: { categories: string[]; scopusQuartile: string | null }
): string | undefined {
  const quartile = r.scopusQuartile?.match(/Q[1-4]/)?.[0];
  const index = [
    r.categories.includes("SCOPUS") || quartile
      ? ["Scopus", quartile].filter(Boolean).join(" ")
      : null,
    r.categories.includes("ISI")
      ? "Web of Science"
      : null,
  ].filter(Boolean);
  return [status, ...index].filter(Boolean).join(" · ") || undefined;
}

export type FullCvData = {
  userId: string;
  profileSlug: string | null;
  cvPublicEnabled: boolean;
  identity: {
    fullNameAr: string | null;
    fullNameEn: string | null;
    /** صيغة التكريم أمام الاسم حسب الشهادة واللقب والجنس */
    nameHonorific: string | null;
    academicTitle: string | null;
    email: string;
    phone: string | null;
    entity: string | null;
    department: string | null;
    generalSpecialization: string | null;
    specificSpecialization: string | null;
    employeeNumber: string | null;
    appointmentYear: number | null;
    headline: string | null;
    bio: string | null;
    hasAvatar: boolean;
    /** مسار الصورة الجاهز للعرض */
    avatarSrc: string | null;
  };
  personal: {
    nationality: string | null;
    province: string | null;
    district: string | null;
    area: string | null;
    address: string | null;
    dateOfBirth: string | null;
    gender: string | null;
  };
  languages: Array<{ name: string; level: string }>;
  skills: Array<{ name: string; level: string }>;
  experiences: Array<{
    title: string;
    organization: string | null;
    period: string;
    description: string | null;
  }>;
  degrees: Array<{
    degree: string;
    university: string;
    country: string;
    year: number;
    majorGeneral: string;
    majorSpecific: string | null;
  }>;
  links: {
    googleScholar: string | null;
    researchGate: string | null;
    webOfScience: string | null;
    scopus: string | null;
    orcid: string | null;
    linkedIn: string | null;
    pubmed: string | null;
    github: string | null;
    personalWebsite: string | null;
    otherLinks: Array<{ label: string; url: string }>;
  } | null;
  activities: {
    research: CvListItem[];
    conferences: CvListItem[];
    positions: CvListItem[];
    seminars: CvListItem[];
    courses: CvListItem[];
    workshops: CvListItem[];
    assignments: CvListItem[];
    thanks: CvListItem[];
    committees: CvListItem[];
    certificates: CvListItem[];
    journals: CvListItem[];
    supervision: CvListItem[];
    reviewing: CvListItem[];
    volunteering: CvListItem[];
    fieldVisits: CvListItem[];
  };
  /** منشورات مستخرجة من ORCID/المصادر — غير مكررة مع البحوث اليدوية */
  extractedPublications: Array<{
    title: string;
    year: number | null;
    sources: string;
    citedByCount: number;
    url: string | null;
    doi: string | null;
    venue?: string | null;
  }>;
  /** مؤشرات OpenAlex — تُمرَّر إلى السيرة المصدّرة الخاصة بصاحب الحساب فقط */
  bibliometrics?: {
    citations: number | null;
    hIndex: number | null;
    i10Index: number | null;
  } | null;
};

const DEGREE_LABELS_AR: Record<string, string> = {
  BACHELORS: "بكالوريوس",
  DIPLOMA: "دبلوم",
  HIGHER_DIPLOMA: "دبلوم عالي",
  MASTERS: "ماجستير",
  PHD: "دكتوراه",
  BOARD: "بورد",
};

const LANG_LABELS_AR: Record<string, string> = {
  BEGINNER: "مبتدئ",
  INTERMEDIATE: "متوسط",
  ADVANCED: "متقدم",
  NATIVE: "لغة أم",
};

const SKILL_LABELS: Record<string, string> = {
  LEVEL_1: "1/5",
  LEVEL_2: "2/5",
  LEVEL_3: "3/5",
  LEVEL_4: "4/5",
  LEVEL_5: "5/5",
};

function fmtDate(d: Date | null | undefined, locale: CvLocale): string | null {
  if (!d) return null;
  try {
    return new Date(d).toLocaleDateString(locale === "en" ? "en-GB" : "ar-IQ-u-nu-latn", {
      year: "numeric",
      month: "short",
    });
  } catch {
    return null;
  }
}

function yearOf(d: Date | null | undefined): string | null {
  if (!d) return null;
  return String(new Date(d).getFullYear());
}

function period(
  start: Date | null | undefined,
  end: Date | null | undefined,
  ongoing: boolean | undefined,
  locale: CvLocale
) {
  const copy = CV_COPY[locale];
  const s = fmtDate(start, locale) || "—";
  if (ongoing || !end) return `${s} – ${copy.ongoing}`;
  return `${s} – ${fmtDate(end, locale)}`;
}

function durationLabel(y: number, m: number, d: number, locale: CvLocale) {
  const copy = CV_COPY[locale];
  const parts: string[] = [];
  if (y) parts.push(`${y} ${copy.yearUnit}`);
  if (m) parts.push(`${m} ${copy.monthUnit}`);
  if (d) parts.push(`${d} ${copy.dayUnit}`);
  return parts.join(" · ") || undefined;
}

function pickLabel(
  locale: CvLocale,
  value: string | null | undefined,
  arMap: Record<string, string>,
  enMap: Record<string, string>
): string | undefined {
  if (locale === "en") return localeLabel(value, enMap) ?? arLabel(value, arMap);
  return arLabel(value, arMap);
}

export async function getFullCvData(
  userId: string,
  locale: CvLocale = "ar"
): Promise<FullCvData | null> {
  const copy = CV_COPY[locale];
  const degreeLabels = locale === "en" ? DEGREE_LABELS_EN : DEGREE_LABELS_AR;
  const langLabels = locale === "en" ? LANG_LEVEL_EN : LANG_LABELS_AR;
  const profileSlug = await ensureUserProfileSlug(userId);

  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      researcherProfile: {
        select: {
          bio: true,
          headline: true,
          avatarData: true,
          avatarUrl: true,
          phone: true,
          academicTitle: true,
        },
      },
      profileCv: {
        include: {
          languages: { orderBy: { createdAt: "asc" } },
          skills: { orderBy: { createdAt: "asc" } },
          experiences: { orderBy: { startDate: "desc" } },
        },
      },
      academicDegrees: { orderBy: { graduationYear: "desc" } },
      researcherLinks: true,
      research: { orderBy: { year: "desc" }, take: CV_LIST_LIMIT },
      researcherConferences: { orderBy: { date: "desc" }, take: CV_LIST_LIMIT },
      positions: { orderBy: { positionDate: "desc" }, take: CV_LIST_LIMIT },
      seminars: { orderBy: { date: "desc" }, take: CV_LIST_LIMIT },
      courses: { orderBy: { date: "desc" }, take: CV_LIST_LIMIT },
      workshops: { orderBy: { date: "desc" }, take: CV_LIST_LIMIT },
      assignments: { orderBy: { assignmentDate: "desc" }, take: CV_LIST_LIMIT },
      thankYouLetters: { orderBy: { date: "desc" }, take: CV_LIST_LIMIT },
      committees: { orderBy: { assignmentDate: "desc" }, take: CV_LIST_LIMIT },
      certificates: { orderBy: { date: "desc" }, take: CV_LIST_LIMIT },
      journals: { orderBy: { startDate: "desc" }, take: CV_LIST_LIMIT },
      supervisions: { orderBy: { startDate: "desc" }, take: CV_LIST_LIMIT },
      reviewings: { orderBy: { date: "desc" }, take: CV_LIST_LIMIT },
      volunteerings: { orderBy: { startDate: "desc" }, take: CV_LIST_LIMIT },
      fieldVisits: { orderBy: { activityDate: "desc" }, take: CV_LIST_LIMIT },
    },
  });

  if (!user || !user.isActive) return null;

  const otherLinksRaw = user.researcherLinks?.otherLinks;
  const otherLinks: Array<{ label: string; url: string }> = Array.isArray(otherLinksRaw)
    ? (otherLinksRaw as Array<{ label?: string; url?: string }>)
        .filter((x) => x?.url?.trim())
        .map((x) => ({
          label: x.label?.trim() || copy.additionalLink,
          url: x.url!.trim(),
        }))
    : [];

  const hasAvatarData = Boolean(user.researcherProfile?.avatarData);
  const avatarFromUrl = resolvePublicUrl(user.researcherProfile?.avatarUrl);
  const avatarSrc = hasAvatarData
    ? `/api/avatar/${user.id}`
    : avatarFromUrl;

  const genderRaw = user.profileCv?.gender ?? user.gender ?? null;
  const genderLabel = genderRaw
    ? pickLabel(locale, String(genderRaw), GENDER_AR, GENDER_EN) || String(genderRaw)
    : null;

  const academicTitleRaw =
    user.researcherProfile?.academicTitle || user.academicTitle || null;
  const hasPhd = degreesIncludePhd(user.academicDegrees);
  const nameHonorific = resolveCvNameHonorific({
    academicTitle: academicTitleRaw,
    gender: genderRaw ? String(genderRaw) : null,
    hasPhd,
    locale,
  });

  const result: FullCvData = {
    userId: user.id,
    profileSlug: profileSlug ?? user.profileSlug,
    cvPublicEnabled: user.cvPublicEnabled,
    identity: {
      fullNameAr: user.fullNameAr,
      fullNameEn: user.fullNameEn,
      nameHonorific,
      academicTitle: academicTitleRaw,
      email: user.email,
      phone: user.researcherProfile?.phone || user.phone,
      entity: user.entity,
      department: user.department,
      generalSpecialization: user.generalSpecialization,
      specificSpecialization: user.specificSpecialization,
      employeeNumber: user.employeeNumber,
      appointmentYear: user.appointmentYear,
      headline: user.researcherProfile?.headline ?? null,
      bio: user.researcherProfile?.bio ?? null,
      hasAvatar: Boolean(avatarSrc),
      avatarSrc,
    },
    personal: {
      nationality: user.profileCv?.nationality ?? null,
      province: user.profileCv?.province ?? null,
      district: user.profileCv?.district ?? null,
      area: user.profileCv?.area ?? null,
      address: user.profileCv?.address ?? null,
      dateOfBirth: fmtDate(user.profileCv?.dateOfBirth ?? user.dateOfBirth, locale),
      gender: genderLabel,
    },
    languages: (user.profileCv?.languages ?? []).map((l) => ({
      name: l.name,
      level: langLabels[l.level] || l.level,
    })),
    skills: (user.profileCv?.skills ?? []).map((s) => ({
      name: s.name,
      level: SKILL_LABELS[s.level] || s.level,
    })),
    experiences: (user.profileCv?.experiences ?? []).map((e) => ({
      title: e.title,
      organization: e.organization,
      period: period(e.startDate, e.endDate, !e.endDate, locale),
      description: e.description,
    })),
    degrees: user.academicDegrees.map((d) => ({
      degree: degreeLabels[d.degree] || d.degree,
      university: d.university,
      country: d.country,
      year: d.graduationYear,
      majorGeneral: d.majorGeneral,
      majorSpecific: d.majorSpecific,
    })),
    links: user.researcherLinks
      ? {
          googleScholar: user.researcherLinks.googleScholar,
          researchGate: user.researcherLinks.researchGate,
          webOfScience: user.researcherLinks.webOfScience,
          scopus: user.researcherLinks.scopus,
          orcid: user.researcherLinks.orcid,
          linkedIn: user.researcherLinks.linkedIn,
          pubmed: user.researcherLinks.pubmed,
          github: user.researcherLinks.github,
          personalWebsite: user.researcherLinks.personalWebsite,
          otherLinks,
        }
      : null,
    activities: {
      research: user.research.map((r) => ({
        title: r.title,
        subtitle: [r.publisher, r.doi].filter(Boolean).join(" · ") || undefined,
        meta: withIndexing(
          pickLabel(locale, r.publishStatus ?? undefined, PUBLISH_STATUS_AR, PUBLISH_STATUS_EN) ||
            pickLabel(locale, r.status, RESEARCH_STATUS_AR, RESEARCH_STATUS_EN),
          r
        ),
        year: r.year,
      })),
      conferences: user.researcherConferences.map((c) => ({
        title: c.title,
        subtitle: [c.sponsor, c.location].filter(Boolean).join(" · ") || undefined,
        meta: pickLabel(locale, c.participationType, PARTICIPATION_AR, PARTICIPATION_EN),
        year: yearOf(c.date),
      })),
      positions: user.positions.map((p) => ({
        title: p.title,
        subtitle: p.organization || undefined,
        meta: durationLabel(p.durationYears, p.durationMonths, p.durationDays, locale),
        year: yearOf(p.positionDate),
      })),
      seminars: user.seminars.map((s) => ({
        title: s.title,
        subtitle: [s.beneficiary, s.location].filter(Boolean).join(" · ") || undefined,
        meta: pickLabel(locale, s.participationType, PARTICIPATION_AR, PARTICIPATION_EN),
        year: yearOf(s.date),
      })),
      courses: user.courses.map((c) => ({
        title: c.title,
        subtitle: [c.beneficiary, c.location].filter(Boolean).join(" · ") || undefined,
        meta: pickLabel(locale, c.participationType, PARTICIPATION_AR, PARTICIPATION_EN),
        year: yearOf(c.date),
      })),
      workshops: user.workshops.map((w) => ({
        title: w.title,
        subtitle: [w.beneficiary, w.location].filter(Boolean).join(" · ") || undefined,
        meta: pickLabel(locale, w.participationType, PARTICIPATION_AR, PARTICIPATION_EN),
        year: yearOf(w.date),
      })),
      assignments: user.assignments.map((a) => ({
        title: a.title,
        subtitle: pickLabel(locale, a.status, ASSIGNMENT_STATUS_AR, ASSIGNMENT_STATUS_EN),
        meta: a.completionDate
          ? `${copy.completedOn}: ${fmtDate(a.completionDate, locale)}`
          : undefined,
        year: yearOf(a.assignmentDate),
      })),
      thanks: user.thankYouLetters.map((t) => ({
        title:
          t.issuingOrganization ||
          (locale === "en" ? "Letter of appreciation" : "كتاب شكر"),
        subtitle: t.reason || undefined,
        meta: pickLabel(
          locale,
          t.participationType ?? undefined,
          THANKS_PARTICIPATION_AR,
          THANKS_PARTICIPATION_EN
        ),
        year: yearOf(t.date),
      })),
      committees: user.committees.map((c) => ({
        title: c.title,
        subtitle: pickLabel(locale, c.role, COMMITTEE_ROLE_AR, COMMITTEE_ROLE_EN),
        meta: c.description?.slice(0, 80) || undefined,
        year: yearOf(c.assignmentDate),
      })),
      certificates: user.certificates.map((c) => ({
        title: c.title,
        subtitle: c.issuingOrganization || undefined,
        year: yearOf(c.date),
      })),
      journals: user.journals.map((j) => ({
        title: j.name,
        subtitle: pickLabel(locale, j.role, JOURNAL_ROLE_AR, JOURNAL_ROLE_EN),
        meta: period(j.startDate, j.endDate, j.isActive, locale),
        year: yearOf(j.startDate),
      })),
      supervision: user.supervisions.map((s) => ({
        title: s.studentName,
        subtitle: s.thesisTitle || undefined,
        meta:
          pickLabel(locale, s.degreeType, DEGREE_TYPE_AR, DEGREE_TYPE_EN) ||
          pickLabel(locale, s.status, PROJECT_STATUS_AR, PROJECT_STATUS_EN) ||
          period(s.startDate, s.endDate, false, locale),
        year: yearOf(s.startDate),
      })),
      reviewing: user.reviewings.map((r) => ({
        title: r.title,
        subtitle: pickLabel(locale, r.type, REVIEWING_TYPE_AR, REVIEWING_TYPE_EN),
        meta: pickLabel(locale, r.status, REVIEWING_STATUS_AR, REVIEWING_STATUS_EN),
        year: yearOf(r.date),
      })),
      volunteering: user.volunteerings.map((v) => ({
        title: v.title,
        subtitle: v.organizationName || v.location || undefined,
        meta:
          pickLabel(locale, v.role, VOLUNTEERING_ROLE_AR, VOLUNTEERING_ROLE_EN) ||
          period(v.startDate, v.endDate, v.isOngoing, locale),
        year: yearOf(v.startDate),
      })),
      fieldVisits: user.fieldVisits.map((f) => ({
        title: f.title || (locale === "en" ? "Field visit" : "زيارة ميدانية"),
        subtitle: pickLabel(locale, f.type, FIELD_VISIT_TYPE_AR, FIELD_VISIT_TYPE_EN),
        meta: f.description?.slice(0, 80) || undefined,
        year: yearOf(f.activityDate),
      })),
    },
    extractedPublications: [],
  };

  if (locale === "en") {
    return toFullyEnglishCvData(result);
  }

  return result;
}

/**
 * مسار عام فقط — يعيد Allowlist الأكاديمي دون البيانات الشخصية.
 * للتصدير الخاص استخدم getFullCvData(userId) لصاحب الحساب.
 */
export async function getFullCvDataBySlug(
  slug: string,
  locale: CvLocale = "ar"
): Promise<FullCvData | null> {
  const { getPublicAcademicProfileBySlug } = await import(
    "./publicAcademicProfile"
  );
  return getPublicAcademicProfileBySlug(slug, locale);
}
