import { prisma } from "@/lib/db";
import { resolvePublicUrl } from "@/lib/utils";
import {
  arLabel,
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
import {
  CV_LIST_LIMIT,
  withIndexing,
  type FullCvData,
  type CvListItem,
} from "./getFullCvData";
import { toFullyEnglishCvData } from "./cvTranslateEn";
import {
  degreesIncludePhd,
  resolveCvNameHonorific,
} from "./cvNameHonorific";
import { buildPublicCvPath } from "./slug";
import {
  ACTIVITY_SECTION_KEYS,
  isSectionPublic,
  resolveVisibility,
  type AcademicVisibilityResolved,
} from "./visibilityPolicy";
import { getExtractedPublicationsForPlatform } from "@/lib/research/intelligence/read/approvedExtracted";
import { formatPublicationSources } from "@/lib/research/extractedPublicationsShared";

const INSTITUTIONAL_EMAIL_SUFFIX = "@uobasrah.edu.iq";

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

/** حقول شخصية ممنوعة صراحةً من المسار العام (Denylist توثيقي) */
export const PUBLIC_PROFILE_DENIED_FIELDS = [
  "phone",
  "address",
  "dateOfBirth",
  "gender",
  "employeeNumber",
  "nationality",
  "province",
  "district",
  "area",
  "maritalStatus",
  "marital_status",
  "personalEmail",
  "password",
  "token",
] as const;

/** بريد مؤسسي فقط للمنشورات العامة — بلا موافقة منفصلة حالياً */
export function toPublicInstitutionalEmail(
  email: string | null | undefined
): string | null {
  if (!email) return null;
  const trimmed = email.trim();
  if (!trimmed) return null;
  return trimmed.toLowerCase().endsWith(INSTITUTIONAL_EMAIL_SUFFIX)
    ? trimmed
    : null;
}

export function buildPublicCvLocalePath(slug: string, locale: CvLocale): string {
  const base = buildPublicCvPath(slug);
  return locale === "en" ? `${base}/en` : base;
}

export function buildPublicCvLocaleAbsoluteUrl(
  origin: string,
  slug: string,
  locale: CvLocale
): string {
  return `${origin.replace(/\/$/, "")}${buildPublicCvLocalePath(slug, locale)}`;
}

/** مسار السيرة العامة القابلة للطباعة (noindex) */
export function buildPublicCvDocumentPath(slug: string, locale: CvLocale = "ar"): string {
  const base = `${buildPublicCvPath(slug)}/document`;
  return locale === "en" ? `${base}/en` : base;
}

export function buildPublicCvDocumentAbsoluteUrl(
  origin: string,
  slug: string,
  locale: CvLocale = "ar"
): string {
  return `${origin.replace(/\/$/, "")}${buildPublicCvDocumentPath(slug, locale)}`;
}

/** روابط خارجية آمنة فقط (http/https) أو DOI أو ORCID */
export function sanitizePublicHttpUrl(
  raw: string | null | undefined
): string | null {
  if (!raw?.trim()) return null;
  const trimmed = raw.trim();
  if (/^10\.\d{4,9}\//i.test(trimmed)) {
    return `https://doi.org/${trimmed}`;
  }
  if (/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/i.test(trimmed)) {
    return `https://orcid.org/${trimmed}`;
  }
  try {
    const u = new URL(trimmed);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return u.toString();
  } catch {
    return null;
  }
}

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

/**
 * طبقة دفاع ثانية: تنقية أي كائن FullCvData قبل الخروج للواجهة العامة.
 * لا تغني عن الاستعلام الضيّق في getPublicAcademicProfileBySlug.
 */
export function stripToPublicAcademicProfile(
  data: FullCvData,
  visibility?: AcademicVisibilityResolved | null
): FullCvData {
  const vis =
    visibility ??
    resolveVisibility(null, data.cvPublicEnabled);

  const allowEmail = vis.showInstitutionalEmail;
  const publicEmail = allowEmail
    ? toPublicInstitutionalEmail(data.identity.email) ?? ""
    : "";

  const allowAvatar = vis.showAvatar;
  const allowCv = isSectionPublic(vis, "cv");
  const allowAcademicCv = isSectionPublic(vis, "academicCv");
  const allowProfileExtras = isSectionPublic(vis, "profile");

  const emptyActivities = Object.fromEntries(
    ACTIVITY_SECTION_KEYS.map((k) => [k, [] as CvListItem[]])
  ) as FullCvData["activities"];

  const activities = { ...emptyActivities };
  for (const key of ACTIVITY_SECTION_KEYS) {
    if (!isSectionPublic(vis, key)) {
      activities[key] = [];
      continue;
    }
    activities[key] = (data.activities[key] ?? []).map(
      (item): CvListItem => ({
        title: item.title,
        subtitle: item.subtitle,
        meta: item.meta,
        year: item.year,
      })
    );
  }

  const safeLinks = data.links
    ? {
        googleScholar: sanitizePublicHttpUrl(data.links.googleScholar),
        researchGate: sanitizePublicHttpUrl(data.links.researchGate),
        webOfScience: sanitizePublicHttpUrl(data.links.webOfScience),
        scopus: sanitizePublicHttpUrl(data.links.scopus),
        orcid: sanitizePublicHttpUrl(data.links.orcid),
        linkedIn: sanitizePublicHttpUrl(data.links.linkedIn),
        pubmed: sanitizePublicHttpUrl(data.links.pubmed),
        github: sanitizePublicHttpUrl(data.links.github),
        personalWebsite: sanitizePublicHttpUrl(data.links.personalWebsite),
        otherLinks: (data.links.otherLinks ?? [])
          .map((l) => ({
            label: l.label,
            url: sanitizePublicHttpUrl(l.url) ?? "",
          }))
          .filter((l) => Boolean(l.url)),
      }
    : null;

  return {
    userId: data.userId,
    profileSlug: data.profileSlug,
    cvPublicEnabled: data.cvPublicEnabled,
    identity: {
      // حد أدنى للهوية الأكاديمية عند تفعيل الظهور العالمي
      fullNameAr: data.identity.fullNameAr,
      fullNameEn: data.identity.fullNameEn,
      nameHonorific: data.identity.nameHonorific,
      academicTitle: data.identity.academicTitle,
      email: publicEmail,
      phone: vis.canPublishPhone ? data.identity.phone : null,
      entity: data.identity.entity,
      department: data.identity.department,
      generalSpecialization: data.identity.generalSpecialization,
      specificSpecialization: data.identity.specificSpecialization,
      employeeNumber: null,
      appointmentYear: null,
      headline: allowProfileExtras ? data.identity.headline : null,
      bio: allowProfileExtras ? data.identity.bio : null,
      hasAvatar: allowAvatar ? data.identity.hasAvatar : false,
      avatarSrc: allowAvatar ? data.identity.avatarSrc : null,
    },
    personal: {
      nationality: null,
      province: null,
      district: null,
      area: null,
      address: null,
      dateOfBirth: vis.canPublishDob ? data.personal.dateOfBirth : null,
      gender: null,
    },
    languages: allowCv
      ? data.languages.map((l) => ({ name: l.name, level: l.level }))
      : [],
    skills: allowCv
      ? data.skills.map((s) => ({ name: s.name, level: s.level }))
      : [],
    experiences: allowCv
      ? data.experiences.map((e) => ({
          title: e.title,
          organization: e.organization,
          period: e.period,
          description: e.description,
        }))
      : [],
    degrees: allowAcademicCv
      ? data.degrees.map((d) => ({
          degree: d.degree,
          university: d.university,
          country: d.country,
          year: d.year,
          majorGeneral: d.majorGeneral,
          majorSpecific: d.majorSpecific,
        }))
      : [],
    links: allowProfileExtras ? safeLinks : null,
    activities,
    extractedPublications: isSectionPublic(vis, "research")
      ? (data.extractedPublications ?? []).map((item) => ({
          title: item.title,
          year: item.year,
          sources: item.sources,
          citedByCount: item.citedByCount,
          url: item.url,
          doi: item.doi,
          venue: item.venue ?? null,
        }))
      : [],
  };
}

/**
 * تحميل الملف الأكاديمي العام باستعلام Prisma Allowlist فقط.
 * لا يجلب هاتفاً ولا عنواناً ولا DOB ولا جنساً إلى الحمولة العامة.
 * الجنس يُقرأ مؤقتاً لحساب صيغة التكريم فقط ولا يُعاد في النتيجة.
 */
export async function getPublicAcademicProfileBySlug(
  slug: string,
  locale: CvLocale = "ar"
): Promise<FullCvData | null> {
  const normalized = slug.trim().toLowerCase();
  if (!normalized) return null;

  const copy = CV_COPY[locale];
  const degreeLabels = locale === "en" ? DEGREE_LABELS_EN : DEGREE_LABELS_AR;
  const langLabels = locale === "en" ? LANG_LEVEL_EN : LANG_LABELS_AR;

  const user = await prisma.user.findFirst({
    where: {
      profileSlug: normalized,
      isActive: true,
      role: "RESEARCHER",
      cvPublicEnabled: true,
    },
    select: {
      id: true,
      profileSlug: true,
      cvPublicEnabled: true,
      email: true,
      fullNameAr: true,
      fullNameEn: true,
      academicTitle: true,
      entity: true,
      department: true,
      generalSpecialization: true,
      specificSpecialization: true,
      // للتكريم فقط — لا يُمرَّر إلى الهوية العامة
      gender: true,
      // الهاتف/الميلاد: يُختاران ثم يُفرَّغان ما لم توجد موافقة صريحة
      phone: true,
      dateOfBirth: true,
      academicVisibilitySettings: {
        select: {
          sections: true,
          showAvatar: true,
          showInstitutionalEmail: true,
          phoneConsent: true,
          dateOfBirthConsent: true,
        },
      },
      researcherProfile: {
        select: {
          bio: true,
          headline: true,
          avatarData: true,
          avatarUrl: true,
          academicTitle: true,
          phone: true,
        },
      },
      profileCv: {
        select: {
          // للتكريم فقط
          gender: true,
          dateOfBirth: true,
          languages: { orderBy: { createdAt: "asc" }, select: { name: true, level: true } },
          skills: { orderBy: { createdAt: "asc" }, select: { name: true, level: true } },
          experiences: {
            orderBy: { startDate: "desc" },
            select: {
              title: true,
              organization: true,
              startDate: true,
              endDate: true,
              description: true,
            },
          },
          // عمداً: لا address/nationality/province/...
        },
      },
      academicDegrees: {
        orderBy: { graduationYear: "desc" },
        select: {
          degree: true,
          university: true,
          country: true,
          graduationYear: true,
          majorGeneral: true,
          majorSpecific: true,
        },
      },
      researcherLinks: {
        select: {
          googleScholar: true,
          researchGate: true,
          webOfScience: true,
          scopus: true,
          orcid: true,
          linkedIn: true,
          pubmed: true,
          github: true,
          personalWebsite: true,
          otherLinks: true,
        },
      },
      research: {
        orderBy: { year: "desc" },
        take: CV_LIST_LIMIT,
        select: {
          title: true,
          publisher: true,
          doi: true,
          publishStatus: true,
          status: true,
          year: true,
          categories: true,
          scopusQuartile: true,
        },
      },
      researcherConferences: {
        orderBy: { date: "desc" },
        take: CV_LIST_LIMIT,
        select: {
          title: true,
          sponsor: true,
          location: true,
          participationType: true,
          date: true,
        },
      },
      positions: {
        orderBy: { positionDate: "desc" },
        take: CV_LIST_LIMIT,
        select: {
          title: true,
          organization: true,
          durationYears: true,
          durationMonths: true,
          durationDays: true,
          positionDate: true,
        },
      },
      seminars: {
        orderBy: { date: "desc" },
        take: CV_LIST_LIMIT,
        select: {
          title: true,
          beneficiary: true,
          location: true,
          participationType: true,
          date: true,
        },
      },
      courses: {
        orderBy: { date: "desc" },
        take: CV_LIST_LIMIT,
        select: {
          title: true,
          beneficiary: true,
          location: true,
          participationType: true,
          date: true,
        },
      },
      workshops: {
        orderBy: { date: "desc" },
        take: CV_LIST_LIMIT,
        select: {
          title: true,
          beneficiary: true,
          location: true,
          participationType: true,
          date: true,
        },
      },
      assignments: {
        orderBy: { assignmentDate: "desc" },
        take: CV_LIST_LIMIT,
        select: {
          title: true,
          status: true,
          completionDate: true,
          assignmentDate: true,
        },
      },
      thankYouLetters: {
        orderBy: { date: "desc" },
        take: CV_LIST_LIMIT,
        select: {
          issuingOrganization: true,
          reason: true,
          participationType: true,
          date: true,
        },
      },
      committees: {
        orderBy: { assignmentDate: "desc" },
        take: CV_LIST_LIMIT,
        select: {
          title: true,
          role: true,
          description: true,
          assignmentDate: true,
        },
      },
      certificates: {
        orderBy: { date: "desc" },
        take: CV_LIST_LIMIT,
        select: { title: true, issuingOrganization: true, date: true },
      },
      journals: {
        orderBy: { startDate: "desc" },
        take: CV_LIST_LIMIT,
        select: {
          name: true,
          role: true,
          startDate: true,
          endDate: true,
          isActive: true,
        },
      },
      supervisions: {
        orderBy: { startDate: "desc" },
        take: CV_LIST_LIMIT,
        select: {
          // عمداً: لا studentName — محظور على جميع الأسطح العامة
          thesisTitle: true,
          degreeType: true,
          status: true,
          startDate: true,
          endDate: true,
        },
      },
      reviewings: {
        orderBy: { date: "desc" },
        take: CV_LIST_LIMIT,
        select: { title: true, type: true, status: true, date: true },
      },
      volunteerings: {
        orderBy: { startDate: "desc" },
        take: CV_LIST_LIMIT,
        select: {
          title: true,
          organizationName: true,
          location: true,
          role: true,
          startDate: true,
          endDate: true,
          isOngoing: true,
        },
      },
      fieldVisits: {
        orderBy: { activityDate: "desc" },
        take: CV_LIST_LIMIT,
        select: {
          title: true,
          type: true,
          description: true,
          activityDate: true,
        },
      },
    },
  });

  if (!user?.profileSlug || !user.cvPublicEnabled) return null;

  const visibility = resolveVisibility(
    user.academicVisibilitySettings,
    user.cvPublicEnabled
  );

  const otherLinksRaw = user.researcherLinks?.otherLinks;
  const otherLinks: Array<{ label: string; url: string }> = Array.isArray(
    otherLinksRaw
  )
    ? (otherLinksRaw as Array<{ label?: string; url?: string }>)
        .filter((x) => x?.url?.trim())
        .map((x) => ({
          label: x.label?.trim() || copy.additionalLink,
          url: x.url!.trim(),
        }))
    : [];

  const hasAvatarData = Boolean(user.researcherProfile?.avatarData);
  const avatarFromUrl = resolvePublicUrl(user.researcherProfile?.avatarUrl);
  const rawAvatarSrc = hasAvatarData
    ? `/api/avatar/${user.id}`
    : avatarFromUrl;
  const avatarSrc = visibility.showAvatar ? rawAvatarSrc : null;

  const academicTitleRaw =
    user.researcherProfile?.academicTitle || user.academicTitle || null;
  const genderForHonorificOnly =
    user.profileCv?.gender != null
      ? String(user.profileCv.gender)
      : user.gender
        ? String(user.gender)
        : null;
  const nameHonorific = resolveCvNameHonorific({
    academicTitle: academicTitleRaw,
    gender: genderForHonorificOnly,
    hasPhd: degreesIncludePhd(user.academicDegrees),
    locale,
  });

  const publicEmail =
    visibility.showInstitutionalEmail
      ? toPublicInstitutionalEmail(user.email) ?? ""
      : "";

  const publicPhone = visibility.canPublishPhone
    ? (user.researcherProfile?.phone?.trim() || user.phone?.trim() || null)
    : null;
  const publicDob = visibility.canPublishDob
    ? fmtDate(user.profileCv?.dateOfBirth ?? user.dateOfBirth, locale)
    : null;

  const extractedRaw = isSectionPublic(visibility, "research")
    ? await getExtractedPublicationsForPlatform(user.id).catch(() => [])
    : [];
  const extractedPublications = extractedRaw.map((item) => ({
    title: item.title,
    year: item.year,
    sources: formatPublicationSources(item.sources, locale),
    citedByCount: item.citedByCount,
    url: item.openAlexUrl || item.url || null,
    doi: item.doi,
    venue: item.venue ?? null,
  }));

  const result: FullCvData = {
    userId: user.id,
    profileSlug: user.profileSlug,
    cvPublicEnabled: true,
    identity: {
      fullNameAr: user.fullNameAr,
      fullNameEn: user.fullNameEn,
      nameHonorific,
      academicTitle: academicTitleRaw,
      email: publicEmail,
      phone: publicPhone,
      entity: user.entity,
      department: user.department,
      generalSpecialization: user.generalSpecialization,
      specificSpecialization: user.specificSpecialization,
      employeeNumber: null,
      appointmentYear: null,
      headline: user.researcherProfile?.headline ?? null,
      bio: user.researcherProfile?.bio ?? null,
      hasAvatar: Boolean(avatarSrc),
      avatarSrc,
    },
    personal: {
      nationality: null,
      province: null,
      district: null,
      area: null,
      address: null,
      dateOfBirth: publicDob,
      gender: null,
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
        subtitle:
          [c.sponsor, c.location].filter(Boolean).join(" · ") || undefined,
        meta: pickLabel(
          locale,
          c.participationType,
          PARTICIPATION_AR,
          PARTICIPATION_EN
        ),
        year: yearOf(c.date),
      })),
      positions: user.positions.map((p) => ({
        title: p.title,
        subtitle: p.organization || undefined,
        meta: durationLabel(
          p.durationYears,
          p.durationMonths,
          p.durationDays,
          locale
        ),
        year: yearOf(p.positionDate),
      })),
      seminars: user.seminars.map((s) => ({
        title: s.title,
        subtitle:
          [s.beneficiary, s.location].filter(Boolean).join(" · ") || undefined,
        meta: pickLabel(
          locale,
          s.participationType,
          PARTICIPATION_AR,
          PARTICIPATION_EN
        ),
        year: yearOf(s.date),
      })),
      courses: user.courses.map((c) => ({
        title: c.title,
        subtitle:
          [c.beneficiary, c.location].filter(Boolean).join(" · ") || undefined,
        meta: pickLabel(
          locale,
          c.participationType,
          PARTICIPATION_AR,
          PARTICIPATION_EN
        ),
        year: yearOf(c.date),
      })),
      workshops: user.workshops.map((w) => ({
        title: w.title,
        subtitle:
          [w.beneficiary, w.location].filter(Boolean).join(" · ") || undefined,
        meta: pickLabel(
          locale,
          w.participationType,
          PARTICIPATION_AR,
          PARTICIPATION_EN
        ),
        year: yearOf(w.date),
      })),
      assignments: user.assignments.map((a) => ({
        title: a.title,
        subtitle: pickLabel(
          locale,
          a.status,
          ASSIGNMENT_STATUS_AR,
          ASSIGNMENT_STATUS_EN
        ),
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
        title:
          s.thesisTitle?.trim() ||
          (locale === "en" ? "Supervised thesis" : "رسالة تحت الإشراف"),
        subtitle:
          pickLabel(locale, s.degreeType, DEGREE_TYPE_AR, DEGREE_TYPE_EN) ||
          undefined,
        meta:
          pickLabel(locale, s.status, PROJECT_STATUS_AR, PROJECT_STATUS_EN) ||
          period(s.startDate, s.endDate, false, locale),
        year: yearOf(s.startDate),
      })),
      reviewing: user.reviewings.map((r) => ({
        title: r.title,
        subtitle: pickLabel(locale, r.type, REVIEWING_TYPE_AR, REVIEWING_TYPE_EN),
        meta: pickLabel(
          locale,
          r.status,
          REVIEWING_STATUS_AR,
          REVIEWING_STATUS_EN
        ),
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
    extractedPublications,
  };

  const safe = stripToPublicAcademicProfile(result, visibility);
  if (locale === "en") {
    return stripToPublicAcademicProfile(
      await toFullyEnglishCvData(safe),
      visibility
    );
  }
  return safe;
}

export type PublicDirectoryResearcher = {
  id: string;
  profileSlug: string;
  fullNameAr: string | null;
  fullNameEn: string | null;
  academicTitle: string | null;
  entity: string | null;
  department: string | null;
  generalSpecialization: string | null;
  specificSpecialization: string | null;
  headline: string | null;
  hasAvatar: boolean;
  updatedAt: Date;
};

export type PublicDirectoryQuery = {
  q?: string;
  entity?: string;
  department?: string;
  academicTitle?: string;
  generalSpecialization?: string;
  specificSpecialization?: string;
  page?: number;
  pageSize?: number;
};

export async function listPublicDirectoryResearchers(
  query: PublicDirectoryQuery = {}
): Promise<{
  items: PublicDirectoryResearcher[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}> {
  const pageSize = Math.min(Math.max(query.pageSize ?? 24, 1), 60);
  const page = Math.max(query.page ?? 1, 1);
  const q = query.q?.trim() || "";

  const andFilters: object[] = [];
  if (q) {
    andFilters.push({
      OR: [
        { fullNameAr: { contains: q, mode: "insensitive" as const } },
        { fullNameEn: { contains: q, mode: "insensitive" as const } },
        {
          generalSpecialization: {
            contains: q,
            mode: "insensitive" as const,
          },
        },
        {
          specificSpecialization: {
            contains: q,
            mode: "insensitive" as const,
          },
        },
        {
          researcherProfile: {
            headline: { contains: q, mode: "insensitive" as const },
          },
        },
      ],
    });
  }
  if (query.entity) {
    andFilters.push({
      entity: { equals: query.entity, mode: "insensitive" as const },
    });
  }
  if (query.department) {
    andFilters.push({
      department: { equals: query.department, mode: "insensitive" as const },
    });
  }
  if (query.academicTitle) {
    andFilters.push({
      academicTitle: {
        equals: query.academicTitle,
        mode: "insensitive" as const,
      },
    });
  }
  if (query.generalSpecialization) {
    andFilters.push({
      generalSpecialization: {
        equals: query.generalSpecialization,
        mode: "insensitive" as const,
      },
    });
  }
  if (query.specificSpecialization) {
    andFilters.push({
      specificSpecialization: {
        equals: query.specificSpecialization,
        mode: "insensitive" as const,
      },
    });
  }

  const where = {
    role: "RESEARCHER" as const,
    isActive: true,
    cvPublicEnabled: true,
    profileSlug: { not: null as string | null },
    ...(andFilters.length ? { AND: andFilters } : {}),
  };

  const [total, rows] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      select: {
        id: true,
        profileSlug: true,
        fullNameAr: true,
        fullNameEn: true,
        academicTitle: true,
        entity: true,
        department: true,
        generalSpecialization: true,
        specificSpecialization: true,
        updatedAt: true,
        researcherProfile: {
          select: { headline: true, avatarData: true },
        },
        academicVisibilitySettings: {
          select: { showAvatar: true },
        },
      },
      orderBy: [{ fullNameAr: "asc" }, { fullNameEn: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  const items: PublicDirectoryResearcher[] = rows
    .filter((r) => Boolean(r.profileSlug))
    .map((r) => {
      const showAvatar = r.academicVisibilitySettings?.showAvatar ?? true;
      return {
        id: r.id,
        profileSlug: r.profileSlug!,
        fullNameAr: r.fullNameAr,
        fullNameEn: r.fullNameEn,
        academicTitle: r.academicTitle,
        entity: r.entity,
        department: r.department,
        generalSpecialization: r.generalSpecialization,
        specificSpecialization: r.specificSpecialization,
        headline: r.researcherProfile?.headline ?? null,
        hasAvatar: showAvatar && Boolean(r.researcherProfile?.avatarData),
        updatedAt: r.updatedAt,
      };
    });

  return {
    items,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function getPublicDirectoryFilterOptions(): Promise<{
  entities: string[];
  departments: string[];
  academicTitles: string[];
  generalSpecializations: string[];
  specificSpecializations: string[];
}> {
  const rows = await prisma.user.findMany({
    where: {
      role: "RESEARCHER",
      isActive: true,
      cvPublicEnabled: true,
      profileSlug: { not: null },
    },
    select: {
      entity: true,
      department: true,
      academicTitle: true,
      generalSpecialization: true,
      specificSpecialization: true,
    },
    take: 5000,
  });

  const uniq = (values: Array<string | null | undefined>) =>
    Array.from(
      new Set(values.map((v) => v?.trim()).filter((v): v is string => Boolean(v)))
    ).sort((a, b) => a.localeCompare(b, "ar"));

  return {
    entities: uniq(rows.map((r) => r.entity)),
    departments: uniq(rows.map((r) => r.department)),
    academicTitles: uniq(rows.map((r) => r.academicTitle)),
    generalSpecializations: uniq(rows.map((r) => r.generalSpecialization)),
    specificSpecializations: uniq(rows.map((r) => r.specificSpecialization)),
  };
}
