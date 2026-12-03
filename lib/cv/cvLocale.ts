export type CvLocale = "ar" | "en";

export function isCvLocale(value: string | null | undefined): value is CvLocale {
  return value === "ar" || value === "en";
}

/** نصوص واجهة وثيقة السيرة — نفس البنية للعربية والإنجليزية */
export type CvDocumentCopy = {
  universityName: string;
  platformName: string;
  cvTitle: string;
  publicBadge: string;
  employeeNumber: string;
  personalSection: string;
  degreesSection: string;
  experiencesSection: string;
  languagesSkillsSection: string;
  languageCol: string;
  levelCol: string;
  skillCol: string;
  researchLinksSection: string;
  linkTypeCol: string;
  linkUrlCol: string;
  extractedPublicationsSection: string;
  extractedTitleCol: string;
  extractedVenueCol: string;
  extractedYearCol: string;
  extractedDoiCol: string;
  extractedSourcesCol: string;
  extractedCitationsCol: string;
  extractedLinkCol: string;
  exportDateLabel: string;
  ongoing: string;
  yearUnit: string;
  monthUnit: string;
  dayUnit: string;
  completedOn: string;
  additionalLink: string;
  researcherFallback: string;
  photoAlt: string;
  nationality: string;
  province: string;
  district: string;
  area: string;
  address: string;
  dateOfBirth: string;
  gender: string;
  appointmentYear: string;
  degreeCol: string;
  universityCol: string;
  countryCol: string;
  majorCol: string;
  graduationYearCol: string;
  jobTitleCol: string;
  organizationCol: string;
  periodCol: string;
  descriptionCol: string;
  activitySections: Record<
    | "research"
    | "conferences"
    | "positions"
    | "seminars"
    | "courses"
    | "workshops"
    | "assignments"
    | "thanks"
    | "committees"
    | "certificates"
    | "journals"
    | "supervision"
    | "reviewing"
    | "volunteering"
    | "fieldVisits",
    { title: string; headers: [string, string, string, string] }
  >;
};

export const CV_COPY: Record<CvLocale, CvDocumentCopy> = {
  ar: {
    universityName: "جامعة البصرة",
    platformName: "واحة الباحث",
    cvTitle: "السيرة الذاتية",
    publicBadge: "صفحة عامة",
    employeeNumber: "الرقم الوظيفي",
    personalSection: "البيانات الشخصية",
    degreesSection: "المؤهلات العلمية",
    experiencesSection: "الخبرات",
    languagesSkillsSection: "اللغات والمهارات",
    languageCol: "اللغة",
    levelCol: "المستوى",
    skillCol: "المهارة",
    researchLinksSection: "الروابط البحثية",
    linkTypeCol: "نوع الرابط",
    linkUrlCol: "الرابط الكامل",
    extractedPublicationsSection: "منشورات مستخرجة من المصادر البحثية",
    extractedTitleCol: "العنوان",
    extractedVenueCol: "المجلة / الجهة",
    extractedYearCol: "السنة",
    extractedDoiCol: "DOI",
    extractedSourcesCol: "المصدر",
    extractedCitationsCol: "الاستشهادات",
    extractedLinkCol: "الرابط",
    exportDateLabel: "تاريخ التصدير",
    ongoing: "مستمر",
    yearUnit: "سنة",
    monthUnit: "شهر",
    dayUnit: "يوم",
    completedOn: "إنجاز",
    additionalLink: "رابط إضافي",
    researcherFallback: "باحث",
    photoAlt: "صورة شخصية",
    nationality: "الجنسية",
    province: "المحافظة",
    district: "القضاء",
    area: "المنطقة",
    address: "العنوان",
    dateOfBirth: "تاريخ الميلاد",
    gender: "الجنس",
    appointmentYear: "سنة التعيين",
    degreeCol: "الدرجة",
    universityCol: "الجامعة",
    countryCol: "البلد",
    majorCol: "التخصص",
    graduationYearCol: "سنة التخرج",
    jobTitleCol: "المسمى الوظيفي",
    organizationCol: "الجهة",
    periodCol: "الفترة",
    descriptionCol: "الوصف",
    activitySections: {
      research: {
        title: "البحوث",
        headers: ["العنوان", "الناشر / DOI", "السنة", "الحالة"],
      },
      conferences: {
        title: "المؤتمرات",
        headers: ["العنوان", "الجهة / المكان", "السنة", "المشاركة"],
      },
      positions: {
        title: "المناصب",
        headers: ["المنصب", "الجهة", "السنة", "المدة"],
      },
      seminars: {
        title: "الندوات",
        headers: ["العنوان", "الجهة / المكان", "السنة", "المشاركة"],
      },
      courses: {
        title: "الدورات",
        headers: ["العنوان", "الجهة / المكان", "السنة", "المشاركة"],
      },
      workshops: {
        title: "ورش العمل",
        headers: ["العنوان", "الجهة / المكان", "السنة", "المشاركة"],
      },
      assignments: {
        title: "التكليفات",
        headers: ["موضوع التكليف", "الحالة", "السنة", "ملاحظات"],
      },
      thanks: {
        title: "كتب الشكر",
        headers: ["الجهة المانحة", "التوجيه", "السنة", "المشاركة"],
      },
      committees: {
        title: "اللجان",
        headers: ["عنوان اللجنة", "الدور", "السنة", "ملاحظات"],
      },
      certificates: {
        title: "الشهادات",
        headers: ["عنوان الشهادة", "الجهة المانحة", "السنة", ""],
      },
      journals: {
        title: "المجلات",
        headers: ["اسم المجلة", "الدور", "السنة", "الفترة"],
      },
      supervision: {
        title: "الإشراف",
        headers: ["اسم الطالب", "عنوان الرسالة", "السنة", "التفاصيل"],
      },
      reviewing: {
        title: "التقويم العلمي",
        headers: ["العنوان", "النوع", "السنة", "الحالة"],
      },
      volunteering: {
        title: "التطوع",
        headers: ["العنوان", "الجهة / الموقع", "السنة", "الدور"],
      },
      fieldVisits: {
        title: "الزيارات الميدانية",
        headers: ["العنوان", "النوع", "السنة", "ملاحظات"],
      },
    },
  },
  en: {
    universityName: "University of Basrah",
    platformName: "Oasis Research Platform",
    cvTitle: "Curriculum Vitae",
    publicBadge: "Public profile",
    employeeNumber: "Employee No.",
    personalSection: "Personal Information",
    degreesSection: "Academic Qualifications",
    experiencesSection: "Experience",
    languagesSkillsSection: "Languages & Skills",
    languageCol: "Language",
    levelCol: "Level",
    skillCol: "Skill",
    researchLinksSection: "Research Profiles",
    linkTypeCol: "Profile",
    linkUrlCol: "Full URL",
    extractedPublicationsSection: "Publications from research sources",
    extractedTitleCol: "Title",
    extractedVenueCol: "Journal / Venue",
    extractedYearCol: "Year",
    extractedDoiCol: "DOI",
    extractedSourcesCol: "Source",
    extractedCitationsCol: "Citations",
    extractedLinkCol: "Link",
    exportDateLabel: "Export date",
    ongoing: "Present",
    yearUnit: "yr",
    monthUnit: "mo",
    dayUnit: "d",
    completedOn: "Completed",
    additionalLink: "Additional link",
    researcherFallback: "Researcher",
    photoAlt: "Profile photo",
    nationality: "Nationality",
    province: "Province",
    district: "District",
    area: "Area",
    address: "Address",
    dateOfBirth: "Date of birth",
    gender: "Gender",
    appointmentYear: "Appointment year",
    degreeCol: "Degree",
    universityCol: "University",
    countryCol: "Country",
    majorCol: "Specialization",
    graduationYearCol: "Year",
    jobTitleCol: "Title",
    organizationCol: "Organization",
    periodCol: "Period",
    descriptionCol: "Description",
    activitySections: {
      research: {
        title: "Research",
        headers: ["Title", "Publisher / DOI", "Year", "Status"],
      },
      conferences: {
        title: "Conferences",
        headers: ["Title", "Organizer / Venue", "Year", "Role"],
      },
      positions: {
        title: "Positions",
        headers: ["Position", "Organization", "Year", "Duration"],
      },
      seminars: {
        title: "Seminars",
        headers: ["Title", "Organizer / Venue", "Year", "Role"],
      },
      courses: {
        title: "Courses",
        headers: ["Title", "Organizer / Venue", "Year", "Role"],
      },
      workshops: {
        title: "Workshops",
        headers: ["Title", "Organizer / Venue", "Year", "Role"],
      },
      assignments: {
        title: "Assignments",
        headers: ["Assignment", "Status", "Year", "Notes"],
      },
      thanks: {
        title: "Letters of Appreciation",
        headers: ["Issuing body", "Subject", "Year", "Role"],
      },
      committees: {
        title: "Committees",
        headers: ["Committee", "Role", "Year", "Notes"],
      },
      certificates: {
        title: "Certificates",
        headers: ["Certificate", "Issuer", "Year", ""],
      },
      journals: {
        title: "Journals",
        headers: ["Journal", "Role", "Year", "Period"],
      },
      supervision: {
        title: "Supervision",
        headers: ["Student", "Thesis title", "Year", "Details"],
      },
      reviewing: {
        title: "Scientific Reviewing",
        headers: ["Title", "Type", "Year", "Status"],
      },
      volunteering: {
        title: "Volunteering",
        headers: ["Title", "Organization / Location", "Year", "Role"],
      },
      fieldVisits: {
        title: "Field Visits",
        headers: ["Title", "Type", "Year", "Notes"],
      },
    },
  },
};

export const GENDER_EN: Record<string, string> = {
  MALE: "Male",
  FEMALE: "Female",
  OTHER: "Other",
  ذكر: "Male",
  أنثى: "Female",
};

export const ASSIGNMENT_STATUS_EN: Record<string, string> = {
  COMPLETED: "Completed",
  IN_PROGRESS: "In progress",
};

export const COMMITTEE_ROLE_EN: Record<string, string> = {
  MEMBER: "Committee member",
  CHAIRPERSON: "Committee chair",
};

export const PARTICIPATION_EN: Record<string, string> = {
  PRESENTER: "Presenter",
  PARTICIPANT: "Participant",
  ATTENDEE: "Attendee",
  RESEARCHER: "Researcher",
};

export const RESEARCH_STATUS_EN: Record<string, string> = {
  PLANNED: "Planned",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
  DRAFT: "Draft",
};

export const PUBLISH_STATUS_EN: Record<string, string> = {
  PUBLISHED: "Published",
  ACCEPTED: "Accepted",
  UNDER_REVIEW: "Under review",
  NOT_PUBLISHED: "Not published",
};

export const JOURNAL_ROLE_EN: Record<string, string> = {
  EDITOR_IN_CHIEF: "Editor-in-Chief",
  ASSOCIATE_EDITOR: "Associate Editor",
  EDITOR: "Editor",
  REVIEWER: "Reviewer",
  MEMBER: "Editorial board member",
  BOARD_MEMBER: "Editorial board member",
  EDITORIAL_BOARD: "Editorial board member",
};

export const DEGREE_TYPE_EN: Record<string, string> = {
  PHD: "PhD",
  MASTERS: "Master's",
  BACHELORS: "Bachelor's",
  HIGHER_DIPLOMA: "Higher Diploma",
  DIPLOMA: "Diploma",
  BOARD: "Board",
};

export const PROJECT_STATUS_EN: Record<string, string> = {
  COMPLETED: "Completed",
  IN_PROGRESS: "In progress",
};

export const REVIEWING_TYPE_EN: Record<string, string> = {
  RESEARCHES: "Research papers",
  SCIENTIFIC_ARTICLES: "Scientific articles",
  THESES: "Theses & dissertations",
  PATENTS: "Patents",
  SCIENTIFIC_CONSULTATIONS: "Scientific consultations",
};

export const REVIEWING_STATUS_EN: Record<string, string> = {
  PLANNED: "Planned",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
};

export const VOLUNTEERING_ROLE_EN: Record<string, string> = {
  COORDINATOR: "Coordinator",
  LEADER: "Leader",
  PARTICIPANT: "Participant",
  MEMBER: "Member",
  VOLUNTEER: "Volunteer",
};

export const FIELD_VISIT_TYPE_EN: Record<string, string> = {
  FIELD_VISIT_SUPERVISION: "Student supervision field visit",
  VOLUNTARY_INSIDE_MINISTRY: "Voluntary work within the ministry",
  SERVICE_OUTSIDE_MINISTRY: "External service / consultation",
};

export const THANKS_PARTICIPATION_EN: Record<string, string> = {
  PRESENTER: "Presenter",
  PARTICIPANT: "Participant",
};

export const LANG_LEVEL_EN: Record<string, string> = {
  BEGINNER: "Beginner",
  INTERMEDIATE: "Intermediate",
  ADVANCED: "Advanced",
  NATIVE: "Native",
};

export const DEGREE_LABELS_EN: Record<string, string> = {
  BACHELORS: "Bachelor's",
  DIPLOMA: "Diploma",
  HIGHER_DIPLOMA: "Higher Diploma",
  MASTERS: "Master's",
  PHD: "PhD",
  BOARD: "Board",
};

export function localeLabel(
  value: string | null | undefined,
  map: Record<string, string>
): string | undefined {
  if (!value) return undefined;
  if (map[value]) return map[value];
  return map[value] ?? value;
}
