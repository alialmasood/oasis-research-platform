import Link from "next/link";
import { Fragment } from "react";
import type { FullCvData, CvListItem } from "@/lib/cv/getFullCvData";
import { CV_COPY, type CvLocale } from "@/lib/cv/cvLocale";
import { formatCvDisplayName } from "@/lib/cv/cvNameHonorific";
import {
  buildPublicCvDocumentPath,
  buildPublicCvLocaleAbsoluteUrl,
  buildPublicCvLocalePath,
} from "@/lib/cv/publicAcademicProfile";
import { buildPublicCvJsonLd } from "@/lib/cv/publicCvSeo";
import { getSiteOrigin } from "@/lib/cv/siteUrl";
import {
  ACTIVITY_SECTION_KEYS,
  SECTION_LABELS,
  type ActivitySectionKey,
} from "@/lib/cv/visibilityPolicy";
import { PublicProfileTools } from "@/components/cv/PublicProfileTools";
import {
  PublicProfileAnalytics,
  type ProfileMetricPoint,
  type ProfileYearPoint,
} from "@/components/cv/PublicProfileAnalytics";
import { InAppBackButton } from "@/components/cv/InAppBackButton";

const EXTRACTED_SECTION_COLOR = "#0d9488";

function publicationHref(item: {
  url: string | null;
  doi: string | null;
}): string | null {
  if (item.doi) {
    const doi = item.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "");
    return `https://doi.org/${doi}`;
  }
  return item.url || null;
}

type Props = {
  data: FullCvData;
  locale: CvLocale;
  slug: string;
};

const SECTION_COLORS: Record<string, string> = {
  degrees: "#1e3a5f",
  experiences: "#2563EB",
  languages: "#0d9488",
  research: "#0369a1",
  journals: "#0284c7",
  conferences: "#0891b2",
  seminars: "#0d9488",
  courses: "#059669",
  workshops: "#65a30d",
  positions: "#b45309",
  assignments: "#c2410c",
  committees: "#a16207",
  supervision: "#1d4ed8",
  reviewing: "#0369a1",
  thanks: "#d97706",
  certificates: "#ea580c",
  volunteering: "#0f766e",
  fieldVisits: "#155e75",
};

/** ترتيب عرض الأقسام الأكاديمي المنطقي */
const SECTION_ORDER: ActivitySectionKey[] = [
  "research",
  "journals",
  "conferences",
  "seminars",
  "courses",
  "workshops",
  "positions",
  "supervision",
  "reviewing",
  "assignments",
  "committees",
  "thanks",
  "certificates",
  "volunteering",
  "fieldVisits",
];

const METRIC_COLORS = [
  "#1e3a5f",
  "#2563EB",
  "#0d9488",
  "#0891b2",
  "#059669",
  "#d97706",
  "#ea580c",
  "#1d4ed8",
  "#0284c7",
  "#65a30d",
];

function buildMetrics(
  data: FullCvData,
  locale: CvLocale
): ProfileMetricPoint[] {
  const defs: Array<{
    key: ActivitySectionKey;
    ar: string;
    en: string;
    n: number;
  }> = [
    { key: "research", ar: "البحوث", en: "Research", n: data.activities.research.length },
    { key: "conferences", ar: "المؤتمرات", en: "Conferences", n: data.activities.conferences.length },
    { key: "seminars", ar: "الندوات", en: "Seminars", n: data.activities.seminars.length },
    { key: "courses", ar: "الدورات", en: "Courses", n: data.activities.courses.length },
    { key: "workshops", ar: "ورش العمل", en: "Workshops", n: data.activities.workshops.length },
    { key: "positions", ar: "المناصب", en: "Positions", n: data.activities.positions.length },
    { key: "committees", ar: "اللجان", en: "Committees", n: data.activities.committees.length },
    { key: "supervision", ar: "الإشراف", en: "Supervision", n: data.activities.supervision.length },
    { key: "reviewing", ar: "التقويم", en: "Reviewing", n: data.activities.reviewing.length },
    { key: "journals", ar: "المجلات", en: "Journals", n: data.activities.journals.length },
    { key: "thanks", ar: "كتب الشكر", en: "Thanks", n: data.activities.thanks.length },
    { key: "certificates", ar: "الشهادات", en: "Certificates", n: data.activities.certificates.length },
    { key: "volunteering", ar: "التطوع", en: "Volunteering", n: data.activities.volunteering.length },
    { key: "fieldVisits", ar: "زيارات ميدانية", en: "Field visits", n: data.activities.fieldVisits.length },
    { key: "assignments", ar: "التكليفات", en: "Assignments", n: data.activities.assignments.length },
  ];

  return defs
    .filter((d) => d.n > 0)
    .map((d, i) => ({
      key: d.key,
      label: locale === "en" ? d.en : d.ar,
      value: d.n,
      color: SECTION_COLORS[d.key] ?? METRIC_COLORS[i % METRIC_COLORS.length],
    }));
}

function buildYearSeries(data: FullCvData): ProfileYearPoint[] {
  const counts = new Map<number, number>();
  const bump = (raw: string | number | null | undefined) => {
    if (raw == null || raw === "") return;
    const y = Number(String(raw).slice(0, 4));
    if (!Number.isFinite(y) || y < 1950 || y > 2100) return;
    counts.set(y, (counts.get(y) ?? 0) + 1);
  };

  for (const key of ACTIVITY_SECTION_KEYS) {
    for (const item of data.activities[key] ?? []) bump(item.year);
  }
  for (const d of data.degrees) bump(d.year);

  return Array.from(counts.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([year, count]) => ({ year: String(year), count }));
}

function sectionNavId(key: string) {
  return `section-${key}`;
}

function SectionShell({
  id,
  title,
  accent,
  count,
  children,
  locale,
}: {
  id: string;
  title: string;
  accent: string;
  count?: number;
  children: React.ReactNode;
  locale: CvLocale;
}) {
  const isEn = locale === "en";
  return (
    <section
      id={id}
      className="scroll-mt-24 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm"
    >
      <div
        className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3.5 sm:px-5"
        style={{
          background: `linear-gradient(${isEn ? "90deg" : "270deg"}, ${accent}14, transparent 70%)`,
          borderInlineStart: `4px solid ${accent}`,
        }}
      >
        <h2 className="text-base font-extrabold text-[#1e3a5f] sm:text-lg">
          {title}
        </h2>
        {typeof count === "number" ? (
          <span
            className="inline-flex min-w-8 items-center justify-center rounded-full px-2.5 py-0.5 text-xs font-bold text-white"
            style={{ backgroundColor: accent }}
            dir="ltr"
          >
            {count}
          </span>
        ) : null}
      </div>
      <div className="min-w-0 p-3 sm:p-5">{children}</div>
    </section>
  );
}

function AcademicTable({
  headers,
  rows,
  align,
  accent,
}: {
  headers: string[];
  rows: Array<Array<string | null | undefined>>;
  align: "right" | "left";
  accent: string;
}) {
  const textAlign = align === "left" ? "text-left" : "text-right";
  return (
    <>
      {/* هاتف: بطاقات عمودية — الحاسوب يبقى جدولاً كما هو */}
      <ul className="space-y-3 sm:hidden">
        {rows.map((row, i) => (
          <li
            key={i}
            className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-sm"
          >
            <div
              className="h-1"
              style={{ backgroundColor: accent }}
              aria-hidden
            />
            <div className="space-y-2.5 p-3">
              {row.map((cell, j) => (
                <div
                  key={j}
                  className={
                    j === 0
                      ? undefined
                      : "border-t border-slate-100 pt-2.5"
                  }
                >
                  <p className="text-[10px] font-semibold text-slate-400">
                    {headers[j]}
                  </p>
                  <p
                    className={`mt-0.5 break-words text-sm ${
                      j === 0
                        ? "font-bold text-[#1e3a5f]"
                        : "text-slate-700"
                    }`}
                  >
                    {cell || "—"}
                  </p>
                </div>
              ))}
            </div>
          </li>
        ))}
      </ul>

      <div className="hidden w-full max-w-full overflow-x-auto overscroll-x-contain rounded-xl border border-slate-200/80 sm:block [-webkit-overflow-scrolling:touch]">
        <table className="w-full min-w-[28rem] border-collapse text-sm">
          <thead>
            <tr style={{ backgroundColor: accent }} className="text-white">
              {headers.map((h) => (
                <th
                  key={h}
                  className={`px-3 py-2.5 text-sm font-semibold ${textAlign} whitespace-nowrap`}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr
                key={i}
                className={i % 2 === 0 ? "bg-white" : "bg-slate-50/90"}
              >
                {row.map((cell, j) => (
                  <td
                    key={j}
                    className={`border-t border-slate-100 px-3 py-2.5 align-top text-sm text-slate-700 ${textAlign} max-w-[20rem] break-words`}
                  >
                    {j === 0 ? (
                      <span className="font-semibold text-[#1e3a5f]">
                        {cell || "—"}
                      </span>
                    ) : (
                      cell || "—"
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function CardGrid({
  items,
  accent,
}: {
  items: CvListItem[];
  accent: string;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((item, i) => (
        <article
          key={`${item.title}-${i}`}
          className="group relative overflow-hidden rounded-xl border border-slate-200/80 bg-gradient-to-br from-white to-slate-50 p-4 shadow-sm transition hover:shadow-md"
        >
          <span
            className="absolute inset-y-0 start-0 w-1"
            style={{ backgroundColor: accent }}
            aria-hidden
          />
          <h3 className="ps-2 text-sm font-bold leading-snug text-[#1e3a5f]">
            {item.title}
          </h3>
          {item.subtitle ? (
            <p className="mt-1 ps-2 text-xs text-slate-600">{item.subtitle}</p>
          ) : null}
          <div className="mt-3 flex flex-wrap gap-2 ps-2 text-[11px]">
            {item.meta ? (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">
                {item.meta}
              </span>
            ) : null}
            {item.year != null ? (
              <span
                className="rounded-full px-2 py-0.5 font-semibold text-white"
                style={{ backgroundColor: accent }}
                dir="ltr"
              >
                {String(item.year)}
              </span>
            ) : null}
          </div>
        </article>
      ))}
    </div>
  );
}

function TimelineList({
  items,
  accent,
}: {
  items: CvListItem[];
  accent: string;
}) {
  return (
    <ol className="relative space-y-0 border-s-2 ps-6" style={{ borderColor: `${accent}55` }}>
      {items.map((item, i) => (
        <li key={`${item.title}-${i}`} className="relative pb-5 last:pb-0">
          <span
            className="absolute -start-[1.45rem] top-1.5 h-3 w-3 rounded-full ring-4 ring-white"
            style={{ backgroundColor: accent }}
          />
          <div className="rounded-xl border border-slate-200/70 bg-white p-3 shadow-sm">
            <p className="text-sm font-bold text-[#1e3a5f]">{item.title}</p>
            {item.subtitle ? (
              <p className="mt-0.5 text-xs text-slate-600">{item.subtitle}</p>
            ) : null}
            <p className="mt-1.5 text-[11px] font-medium text-slate-500">
              {[item.meta, item.year != null ? String(item.year) : null]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}

function ExtractedPublicationsBlock({
  items,
  copy,
  align,
}: {
  items: FullCvData["extractedPublications"];
  copy: (typeof CV_COPY)["ar"];
  align: "right" | "left";
}) {
  return (
    <>
      <ul className="space-y-2 sm:hidden">
        {items.map((item, i) => {
          const href = publicationHref(item);
          return (
            <li
              key={`ex-${i}-${item.title.slice(0, 24)}`}
              className="rounded-xl border border-teal-100 bg-gradient-to-br from-teal-50/50 to-white p-3"
            >
              <p className="text-sm font-bold leading-snug text-[#1e3a5f] break-words" dir="auto">
                {item.title}
              </p>
              {item.venue ? (
                <p className="mt-1 text-[11px] text-slate-500" dir="auto">
                  {item.venue}
                </p>
              ) : null}
              <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] text-slate-600">
                {item.year != null ? (
                  <span
                    className="rounded-full bg-white px-2 py-0.5 font-semibold text-teal-800 ring-1 ring-teal-200"
                    dir="ltr"
                  >
                    {item.year}
                  </span>
                ) : null}
                {item.doi ? (
                  <span className="rounded-full bg-slate-50 px-2 py-0.5 ring-1 ring-slate-200" dir="ltr">
                    {item.doi}
                  </span>
                ) : null}
                {item.sources ? (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5">
                    {item.sources}
                  </span>
                ) : null}
                {item.citedByCount > 0 ? (
                  <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-800" dir="ltr">
                    {copy.extractedCitationsCol}: {item.citedByCount}
                  </span>
                ) : null}
              </div>
              {href ? (
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-block text-[11px] font-semibold text-[#2563EB] underline"
                  dir="ltr"
                >
                  {href}
                </a>
              ) : null}
            </li>
          );
        })}
      </ul>

      <div className="hidden sm:block">
        <AcademicTable
          align={align}
          accent={EXTRACTED_SECTION_COLOR}
          headers={[
            copy.extractedTitleCol,
            copy.extractedVenueCol,
            copy.extractedYearCol,
            copy.extractedDoiCol,
            copy.extractedLinkCol,
          ]}
          rows={items.map((item) => {
            const href = publicationHref(item);
            return [
              item.title,
              item.venue || null,
              item.year != null ? String(item.year) : null,
              item.doi || null,
              href,
            ];
          })}
        />
      </div>
    </>
  );
}

export function OfficialAcademicProfile({ data, locale, slug }: Props) {
  const origin = getSiteOrigin();
  const isRtl = locale === "ar";
  const align = isRtl ? "right" : "left";
  const copy = CV_COPY[locale];
  const isEn = locale === "en";
  const publicUrl = buildPublicCvLocaleAbsoluteUrl(origin, slug, locale);
  const otherLocale: CvLocale = locale === "ar" ? "en" : "ar";
  const otherHref = buildPublicCvLocalePath(slug, otherLocale);
  const documentHref = buildPublicCvDocumentPath(slug, locale);

  const rawName = isEn
    ? data.identity.fullNameEn || data.identity.fullNameAr || "Researcher"
    : data.identity.fullNameAr || data.identity.fullNameEn || "الباحث";
  const namePrefix = data.identity.nameHonorific?.trim() || null;
  const nameOnly = formatCvDisplayName(rawName, null, locale);
  const displayName = formatCvDisplayName(rawName, namePrefix, locale);
  const secondaryName = isEn
    ? data.identity.fullNameAr
    : data.identity.fullNameEn;

  const entityLine = [data.identity.entity, data.identity.department]
    .filter(Boolean)
    .join(" — ");
  const specs = [
    data.identity.generalSpecialization,
    data.identity.specificSpecialization,
  ]
    .filter(Boolean)
    .join(" / ");

  const metrics = buildMetrics(data, locale);
  const byYear = buildYearSeries(data);
  const totalActivities = metrics.reduce((s, m) => s + m.value, 0);
  const jsonLd = buildPublicCvJsonLd({ data, locale, origin, slug });
  const photoSrc = data.identity.avatarSrc;

  const publishedSections = SECTION_ORDER.filter(
    (key) => (data.activities[key]?.length ?? 0) > 0
  );
  const extractedPublications = data.extractedPublications ?? [];
  const hasExtracted = extractedPublications.length > 0;

  const hasDegrees = data.degrees.length > 0;
  const hasExperiences = data.experiences.length > 0;
  const hasLangSkills = data.languages.length > 0 || data.skills.length > 0;
  const hasLinks = Boolean(
    data.links &&
      Object.entries(data.links).some(([k, v]) => {
        if (k === "otherLinks") return Array.isArray(v) && v.length > 0;
        return Boolean(v);
      })
  );

  const navItems: Array<{ id: string; label: string; color: string }> = [];
  if (metrics.length > 0) {
    navItems.push({
      id: sectionNavId("overview"),
      label: isEn ? "Overview" : "نظرة عامة",
      color: "#0d9488",
    });
  }
  if (hasDegrees) {
    navItems.push({
      id: sectionNavId("degrees"),
      label: isEn ? "Qualifications" : "المؤهلات",
      color: SECTION_COLORS.degrees,
    });
  }
  if (hasExperiences) {
    navItems.push({
      id: sectionNavId("experiences"),
      label: isEn ? "Experience" : "الخبرات",
      color: SECTION_COLORS.experiences,
    });
  }
  if (hasLangSkills) {
    navItems.push({
      id: sectionNavId("languages"),
      label: isEn ? "Languages & skills" : "اللغات والمهارات",
      color: SECTION_COLORS.languages,
    });
  }
  for (const key of publishedSections) {
    navItems.push({
      id: sectionNavId(key),
      label: SECTION_LABELS[key][locale],
      color: SECTION_COLORS[key] ?? "#1e3a5f",
    });
    if (key === "research" && hasExtracted) {
      navItems.push({
        id: sectionNavId("extracted"),
        label: copy.extractedPublicationsSection,
        color: EXTRACTED_SECTION_COLOR,
      });
    }
  }
  if (hasExtracted && !publishedSections.includes("research")) {
    navItems.push({
      id: sectionNavId("extracted"),
      label: copy.extractedPublicationsSection,
      color: EXTRACTED_SECTION_COLOR,
    });
  }

  const linkEntries = data.links
    ? (
        [
          ["ORCID", data.links.orcid],
          ["Google Scholar", data.links.googleScholar],
          ["Scopus", data.links.scopus],
          ["Web of Science", data.links.webOfScience],
          ["ResearchGate", data.links.researchGate],
          ["LinkedIn", data.links.linkedIn],
          ["PubMed", data.links.pubmed],
          ["GitHub", data.links.github],
          [isEn ? "Website" : "الموقع", data.links.personalWebsite],
          ...data.links.otherLinks.map((l) => [l.label, l.url] as const),
        ] as Array<[string, string | null]>
      ).filter(([, url]) => Boolean(url))
    : [];

  const linkColors = [
    "#1e3a5f",
    "#2563EB",
    "#0284c7",
    "#0d9488",
    "#059669",
    "#d97706",
    "#ea580c",
    "#1d4ed8",
  ];

  return (
    <div
      className="min-h-screen overflow-x-hidden bg-[radial-gradient(ellipse_at_top,_#e8eef7_0%,_#f1f5f9_45%,_#f8fafc_100%)]"
      dir={isRtl ? "rtl" : "ltr"}
      lang={locale}
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />

      <header className="relative overflow-hidden border-b border-[#1e3a5f]/20 bg-[#0f2744] text-white">
        <div
          className="pointer-events-none absolute inset-0 opacity-40"
          style={{
            background:
              "radial-gradient(circle at 20% 20%, #2563EB55, transparent 45%), radial-gradient(circle at 80% 0%, #0d948855, transparent 40%)",
          }}
        />
        <div className="relative mx-auto flex w-full max-w-[90rem] flex-col gap-3 px-3 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3 sm:px-6 sm:py-4 xl:px-10">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/uob-logo.png"
              alt={copy.universityName}
              className="h-10 w-10 shrink-0 rounded-full bg-white object-contain p-1 shadow-lg shadow-black/20 sm:h-12 sm:w-12"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/ooiissiiss.png"
              alt={copy.platformName}
              className="hidden h-10 w-10 rounded-full bg-white/95 object-contain p-0.5 sm:block"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-extrabold sm:text-base">
                {isEn ? "University of Basrah" : "جامعة البصرة"}
              </p>
              <p className="truncate text-[11px] text-sky-200">
                {isEn
                  ? "Oasis Research Platform"
                  : "واحة الباحث"}
              </p>
              <p className="mt-0.5 hidden text-[10px] text-white/55 sm:block">
                {isEn
                  ? "Official Academic Researcher Profile"
                  : "الملف الأكاديمي الرسمي للباحث"}
              </p>
            </div>
          </div>
          <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto">
            <InAppBackButton
              fallbackHref="/researchers"
              locale={locale}
              labelAr="رجوع"
              labelEn="Back"
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-center text-xs font-semibold text-white backdrop-blur hover:bg-white/20 sm:flex-none sm:py-1.5"
            />
            <Link
              href={otherHref}
              hrefLang={otherLocale}
              className="inline-flex flex-1 items-center justify-center rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-center text-xs font-semibold backdrop-blur hover:bg-white/20 sm:flex-none sm:py-1.5"
            >
              {otherLocale === "en" ? "English" : "العربية"}
            </Link>
            <Link
              href="/researchers"
              className="inline-flex flex-1 items-center justify-center rounded-lg border border-teal-300/30 bg-teal-500/20 px-3 py-2 text-center text-xs font-semibold text-teal-50 hover:bg-teal-500/30 sm:flex-none sm:py-1.5"
            >
              {isEn ? "Researchers" : "دليل الباحثين"}
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[90rem] space-y-4 overflow-x-hidden px-3 py-4 sm:space-y-6 sm:px-6 sm:py-8 xl:px-10">
        {/* بطاقة الباحث */}
        <section className="overflow-hidden rounded-2xl border border-[#1e3a5f]/15 bg-white shadow-[0_12px_40px_-24px_rgba(15,39,68,0.45)]">
          <div className="h-2.5 bg-gradient-to-r from-[#0f2744] via-[#2563EB] to-[#0d9488]" />
          {/* هاتف: صورة بجانب النص بمحاذاة متناسقة | حاسوب: دون تغيير */}
          <div className="flex flex-row items-start gap-3 p-3 sm:gap-6 sm:p-8">
            {photoSrc ? (
              <div className="h-32 w-32 shrink-0 overflow-hidden rounded-xl border-2 border-white bg-slate-100 shadow-md ring-2 ring-[#1e3a5f]/15 sm:h-36 sm:w-36 sm:rounded-2xl sm:border-4 sm:shadow-lg">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photoSrc}
                  alt={displayName}
                  className="h-full w-full object-cover"
                />
              </div>
            ) : (
              <div
                className="flex h-32 w-32 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#1e3a5f] to-[#2563EB] text-3xl font-bold text-white shadow-md sm:h-36 sm:w-36 sm:rounded-2xl sm:text-4xl sm:shadow-lg"
                aria-hidden
              >
                {rawName.trim().charAt(0)}
              </div>
            )}

            <div
              className={`min-w-0 flex-1 self-center text-start sm:self-start ${
                isRtl ? "sm:text-right" : "sm:text-left"
              }`}
            >
              {data.identity.academicTitle ? (
                <span className="hidden max-w-full rounded-full bg-sky-50 px-3 py-1 text-xs font-bold leading-tight text-sky-700 ring-1 ring-sky-200 sm:inline-flex">
                  {data.identity.academicTitle}
                </span>
              ) : null}
              {/* هاتف: اللقب بسطر والاسم بسطر — الحاسوب كما هو */}
              {namePrefix ? (
                <>
                  <p className="mt-1.5 break-words text-[13px] font-bold leading-snug text-[#1e3a5f] sm:hidden">
                    {namePrefix}
                  </p>
                  <h1 className="mt-0.5 break-words text-[17px] font-extrabold leading-snug tracking-tight text-[#0f2744] sm:hidden">
                    {nameOnly}
                  </h1>
                  <h1 className="mt-2 hidden text-2xl font-extrabold tracking-tight text-[#0f2744] sm:block sm:text-3xl lg:text-4xl">
                    {displayName}
                  </h1>
                </>
              ) : (
                <h1 className="mt-1.5 break-words text-[17px] font-extrabold leading-snug tracking-tight text-[#0f2744] sm:mt-2 sm:text-3xl sm:leading-tight lg:text-4xl">
                  {displayName}
                </h1>
              )}
              {secondaryName ? (
                <p
                  className="mt-1 hidden break-words text-sm leading-snug text-slate-500 sm:block"
                  dir={isEn ? "rtl" : "ltr"}
                >
                  {secondaryName}
                </p>
              ) : null}
              {entityLine ? (
                <p className="mt-2 break-words text-xs font-medium leading-snug text-slate-700 sm:mt-3 sm:text-sm">
                  {entityLine}
                </p>
              ) : null}
              {specs ? (
                <p className="mt-1 break-words text-[11px] leading-snug text-teal-700 sm:text-sm">
                  {specs}
                </p>
              ) : null}

              {(data.identity.email ||
                data.identity.phone ||
                data.personal.dateOfBirth) && (
                <div className="mt-2.5 flex flex-wrap items-center justify-start gap-1.5 sm:mt-3 sm:gap-2">
                  {data.identity.email ? (
                    <span
                      className="max-w-full break-all rounded-md bg-slate-100 px-2 py-0.5 text-[10px] text-slate-700 sm:rounded-lg sm:px-2.5 sm:py-1 sm:text-xs"
                      dir="ltr"
                    >
                      {data.identity.email}
                    </span>
                  ) : null}
                  {data.identity.phone ? (
                    <span
                      className="rounded-md bg-amber-50 px-2 py-0.5 text-[10px] text-amber-800 ring-1 ring-amber-200 sm:rounded-lg sm:px-2.5 sm:py-1 sm:text-xs"
                      dir="ltr"
                    >
                      {isEn ? "Tel:" : "هاتف:"} {data.identity.phone}
                    </span>
                  ) : null}
                  {data.personal.dateOfBirth ? (
                    <span className="rounded-md bg-sky-50 px-2 py-0.5 text-[10px] text-sky-800 ring-1 ring-sky-200 sm:rounded-lg sm:px-2.5 sm:py-1 sm:text-xs">
                      {isEn ? "DOB:" : "الميلاد:"}{" "}
                      <span dir="ltr">{data.personal.dateOfBirth}</span>
                    </span>
                  ) : null}
                </div>
              )}

              {data.identity.headline ? (
                <p className="mt-3 break-words text-xs font-semibold leading-snug text-[#1e3a5f] sm:mt-4 sm:text-sm">
                  {data.identity.headline}
                </p>
              ) : null}
              {data.identity.bio ? (
                <p className="mt-2 max-w-3xl break-words text-xs leading-relaxed text-slate-600 sm:text-sm">
                  {data.identity.bio}
                </p>
              ) : null}

              {/* روابط الحاسوب فقط هنا — الهاتف في صف كامل أسفل البطاقة */}
              {hasLinks ? (
                <div className="mt-4 hidden flex-wrap justify-start gap-2 sm:flex">
                  {linkEntries.map(([label, url], i) => (
                    <a
                      key={`${label}-${url}`}
                      href={url!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-full px-3 py-1 text-[11px] font-bold text-white shadow-sm transition hover:opacity-90"
                      style={{
                        backgroundColor: linkColors[i % linkColors.length],
                      }}
                    >
                      {label}
                    </a>
                  ))}
                </div>
              ) : null}
            </div>
          </div>

          {hasLinks ? (
            <div
              className="grid w-full grid-cols-3 gap-1.5 border-t border-slate-100 px-3 py-2.5 sm:hidden"
              dir="ltr"
            >
              {linkEntries.map(([label, url], i) => (
                <a
                  key={`m-${label}-${url}`}
                  href={url!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="truncate rounded-full px-2 py-1.5 text-center text-[10px] font-bold leading-none text-white shadow-sm"
                  style={{
                    backgroundColor: linkColors[i % linkColors.length],
                  }}
                >
                  {label}
                </a>
              ))}
            </div>
          ) : null}

          {metrics.length > 0 ? (
            <div className="grid grid-cols-2 gap-px border-t border-slate-100 bg-slate-100 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
              {metrics.slice(0, 10).map((m) => (
                <div
                  key={m.key}
                  className="bg-white px-3 py-3.5 text-center transition hover:bg-slate-50"
                >
                  <p
                    className="text-xl font-black tabular-nums sm:text-2xl"
                    style={{ color: m.color }}
                    dir="ltr"
                  >
                    {m.value}
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium text-slate-500">
                    {m.label}
                  </p>
                </div>
              ))}
            </div>
          ) : null}
        </section>

        <PublicProfileTools
          publicUrl={publicUrl}
          documentHref={documentHref}
          locale={locale}
          researcherName={displayName}
        />

        {navItems.length > 0 ? (
          <nav
            aria-label={isEn ? "Profile sections" : "أقسام الملف"}
            className="sticky top-0 z-20 -mx-0 max-w-full overflow-x-auto overscroll-x-contain rounded-xl border border-slate-200/80 bg-white/95 p-2 shadow-sm backdrop-blur [-webkit-overflow-scrolling:touch]"
          >
            <ul className="flex min-w-max gap-1.5">
              {navItems.map((item) => (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-transparent bg-slate-50 px-3 py-1.5 text-xs font-semibold text-[#1e3a5f] transition hover:border-slate-200 hover:bg-white"
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: item.color }}
                      aria-hidden
                    />
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}

        {metrics.length > 0 ? (
          <PublicProfileAnalytics
            locale={locale}
            metrics={metrics}
            byYear={byYear}
            totalActivities={totalActivities}
          />
        ) : null}

        <div className="grid min-w-0 gap-6 lg:grid-cols-2">
          {hasDegrees ? (
            <div
              className={`min-w-0 ${
                hasLangSkills || hasExperiences ? "" : "lg:col-span-2"
              }`}
            >
              <SectionShell
                id={sectionNavId("degrees")}
                title={copy.degreesSection}
                accent={SECTION_COLORS.degrees}
                count={data.degrees.length}
                locale={locale}
              >
                <AcademicTable
                  align={align}
                  accent={SECTION_COLORS.degrees}
                  headers={[
                    copy.degreeCol,
                    copy.universityCol,
                    copy.countryCol,
                    copy.majorCol,
                    copy.graduationYearCol,
                  ]}
                  rows={data.degrees.map((d) => [
                    d.degree,
                    d.university,
                    d.country,
                    [d.majorGeneral, d.majorSpecific].filter(Boolean).join(" / "),
                    String(d.year),
                  ])}
                />
              </SectionShell>
            </div>
          ) : null}

          {hasLangSkills ? (
            <div className="min-w-0">
              <SectionShell
                id={sectionNavId("languages")}
                title={copy.languagesSkillsSection}
                accent={SECTION_COLORS.languages}
                locale={locale}
              >
                <div className="space-y-4">
                  {data.languages.length > 0 ? (
                    <div className="overflow-hidden rounded-xl border border-teal-200/70 bg-gradient-to-br from-teal-50/50 to-white">
                      <div className="flex items-center justify-between gap-2 border-b border-teal-100 px-3.5 py-2.5">
                        <h3 className="text-sm font-extrabold text-teal-800">
                          {isEn ? "Languages" : "اللغات"}
                        </h3>
                        <span className="rounded-full bg-teal-600 px-2 py-0.5 text-[10px] font-bold text-white">
                          {data.languages.length}
                        </span>
                      </div>
                      <ul className="divide-y divide-teal-50/80">
                        {data.languages.map((l, i) => (
                          <li
                            key={`${l.name}-${i}`}
                            className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                          >
                            <span className="min-w-0 break-words text-sm font-semibold text-[#1e3a5f]">
                              {l.name}
                            </span>
                            <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-teal-700 ring-1 ring-teal-200">
                              {l.level || "—"}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {data.skills.length > 0 ? (
                    <div className="overflow-hidden rounded-xl border border-emerald-200/70 bg-gradient-to-br from-emerald-50/50 to-white">
                      <div className="flex items-center justify-between gap-2 border-b border-emerald-100 px-3.5 py-2.5">
                        <h3 className="text-sm font-extrabold text-emerald-800">
                          {isEn ? "Skills" : "المهارات"}
                        </h3>
                        <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                          {data.skills.length}
                        </span>
                      </div>
                      <ul className="divide-y divide-emerald-50/80">
                        {data.skills.map((s, i) => (
                          <li
                            key={`${s.name}-${i}`}
                            className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                          >
                            <span className="min-w-0 break-words text-sm font-semibold text-[#1e3a5f]">
                              {s.name}
                            </span>
                            <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                              {s.level || "—"}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              </SectionShell>
            </div>
          ) : null}
        </div>

        {hasExperiences ? (
          <SectionShell
            id={sectionNavId("experiences")}
            title={copy.experiencesSection}
            accent={SECTION_COLORS.experiences}
            count={data.experiences.length}
            locale={locale}
          >
            <TimelineList
              accent={SECTION_COLORS.experiences}
              items={data.experiences.map((e) => ({
                title: e.title,
                subtitle: e.organization || undefined,
                meta: e.period,
                year: null,
              }))}
            />
          </SectionShell>
        ) : null}

        {publishedSections.map((key) => {
          const items = data.activities[key];
          const sectionCopy = copy.activitySections[key];
          const accent = SECTION_COLORS[key] ?? "#1e3a5f";
          const useCards =
            key === "thanks" ||
            key === "certificates" ||
            key === "volunteering";
          const useTimeline = key === "positions";

          return (
            <Fragment key={key}>
              <SectionShell
                id={sectionNavId(key)}
                title={SECTION_LABELS[key][locale]}
                accent={accent}
                count={items.length}
                locale={locale}
              >
                {useCards ? (
                  <CardGrid items={items} accent={accent} />
                ) : useTimeline ? (
                  <TimelineList items={items} accent={accent} />
                ) : (
                  <AcademicTable
                    align={align}
                    accent={accent}
                    headers={[...sectionCopy.headers]}
                    rows={items.map((item) => [
                      item.title,
                      item.subtitle,
                      item.meta,
                      item.year != null ? String(item.year) : null,
                    ])}
                  />
                )}
              </SectionShell>

              {key === "research" && hasExtracted ? (
                <SectionShell
                  id={sectionNavId("extracted")}
                  title={copy.extractedPublicationsSection}
                  accent={EXTRACTED_SECTION_COLOR}
                  count={extractedPublications.length}
                  locale={locale}
                >
                  <ExtractedPublicationsBlock
                    items={extractedPublications}
                    copy={copy}
                    align={align}
                  />
                </SectionShell>
              ) : null}
            </Fragment>
          );
        })}

        {hasExtracted && !publishedSections.includes("research") ? (
          <SectionShell
            id={sectionNavId("extracted")}
            title={copy.extractedPublicationsSection}
            accent={EXTRACTED_SECTION_COLOR}
            count={extractedPublications.length}
            locale={locale}
          >
            <ExtractedPublicationsBlock
              items={extractedPublications}
              copy={copy}
              align={align}
            />
          </SectionShell>
        ) : null}
      </main>

      <footer className="mt-10 border-t border-[#1e3a5f]/20 bg-[#0a1c30] text-white">
        <div className="mx-auto flex w-full max-w-[90rem] flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6 xl:px-10">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/uob-logo.png"
              alt=""
              className="h-10 w-10 rounded-full bg-white object-contain p-1"
            />
            <div>
              <p className="text-sm font-bold">
                {isEn ? "University of Basrah" : "جامعة البصرة"}
              </p>
              <p className="text-xs text-teal-200">
                {isEn ? "Oasis Research Platform" : "واحة الباحث"}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3 text-xs text-sky-100">
            <a
              href="https://uobasrah.edu.iq"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:underline"
            >
              uobasrah.edu.iq
            </a>
            <Link href="/researchers" className="hover:underline">
              {isEn ? "Researchers directory" : "دليل الباحثين"}
            </Link>
            <Link href="/about" className="hover:underline">
              {isEn ? "About" : "حول المنصة"}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
