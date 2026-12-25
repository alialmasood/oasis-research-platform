import type { ActivitySectionKey } from "./visibilityPolicy";

/** ترتيب عرض أقسام السيرة — موحّد بين الصفحة العامة والوثيقة المطبوعة. */
export const CV_SECTION_ORDER: ActivitySectionKey[] = [
  "research",
  "journals",
  "reviewing",
  "supervision",
  "conferences",
  "seminars",
  "workshops",
  "courses",
  "positions",
  "assignments",
  "committees",
  "certificates",
  "thanks",
  "volunteering",
  "fieldVisits",
];

export type CvAccent = { solid: string; soft: string; text: string };

/** لكل مجموعة لون واحد ذو معنى ثابت بدل لون مختلف لكل قسم. */
export const CV_ACCENTS = {
  profile: { solid: "#1e3a5f", soft: "#eef2f8", text: "#1e3a5f" },
  research: { solid: "#2563eb", soft: "#eff6ff", text: "#1d4ed8" },
  events: { solid: "#0d9488", soft: "#f0fdfa", text: "#0f766e" },
  service: { solid: "#c9a227", soft: "#fdf8e7", text: "#7a5c06" },
} satisfies Record<string, CvAccent>;

export const CV_SECTION_ACCENT: Record<ActivitySectionKey, CvAccent> = {
  research: CV_ACCENTS.research,
  journals: CV_ACCENTS.research,
  reviewing: CV_ACCENTS.research,
  supervision: CV_ACCENTS.research,
  conferences: CV_ACCENTS.events,
  seminars: CV_ACCENTS.events,
  workshops: CV_ACCENTS.events,
  courses: CV_ACCENTS.events,
  positions: CV_ACCENTS.service,
  assignments: CV_ACCENTS.service,
  committees: CV_ACCENTS.service,
  certificates: CV_ACCENTS.service,
  thanks: CV_ACCENTS.service,
  volunteering: CV_ACCENTS.service,
  fieldVisits: CV_ACCENTS.service,
};

const DOI_RE = /10\.\d{4,9}\/[^\s·]+/;

/** يفصل DOI عن بقية النص كي يُعرض رابطاً وباتجاه صحيح داخل النص العربي. */
export function splitDoi(text: string | null | undefined): {
  text: string | null;
  doi: string | null;
} {
  if (!text) return { text: null, doi: null };
  const doi = text.match(DOI_RE)?.[0] ?? null;
  if (!doi) return { text, doi: null };
  const rest = text
    .replace(/(https?:\/\/)?((dx\.)?doi\.org\/)?10\.\d{4,9}\/[^\s·]+/i, "")
    .replace(/^[\s·]+|[\s·]+$/g, "");
  return { text: rest || null, doi };
}

export function doiHref(doi: string): string {
  return `https://doi.org/${doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")}`;
}

/** رابط المنشور: DOI أولاً لأنه دائم، ثم رابط المصدر. */
export function publicationHref(item: {
  url: string | null;
  doi: string | null;
}): string | null {
  return item.doi ? doiHref(item.doi) : item.url || null;
}
