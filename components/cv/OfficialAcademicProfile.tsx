import Link from "next/link";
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
      <div className="p-4 sm:p-5">{children}</div>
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
    <div className="w-full overflow-x-auto rounded-xl border border-slate-200/80">
      <table className="w-full min-w-[28rem] border-collapse text-sm">
        <thead>
          <tr style={{ backgroundColor: accent }} className="text-white">
            {headers.map((h) => (
              <th
                key={h}
                className={`px-3 py-2.5 font-semibold ${textAlign} whitespace-nowrap`}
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
                  className={`border-t border-slate-100 px-3 py-2.5 align-top text-slate-700 ${textAlign} max-w-[20rem] break-words`}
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
  const displayName = formatCvDisplayName(
    rawName,
    data.identity.nameHonorific,
    locale
  );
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
      className="min-h-screen bg-[radial-gradient(ellipse_at_top,_#e8eef7_0%,_#f1f5f9_45%,_#f8fafc_100%)]"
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
        <div className="relative mx-auto flex w-full max-w-[90rem] flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6 xl:px-10">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/uob-logo.png"
              alt={copy.universityName}
              className="h-12 w-12 rounded-full bg-white object-contain p-1 shadow-lg shadow-black/20"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/ooiissiiss.png"
              alt={copy.platformName}
              className="hidden h-10 w-10 rounded-full bg-white/95 object-contain p-0.5 sm:block"
            />
            <div>
              <p className="text-sm font-extrabold sm:text-base">
                {isEn ? "University of Basrah" : "جامعة البصرة"}
              </p>
              <p className="text-[11px] text-sky-200">
                {isEn
                  ? "University of Basrah · Oasis Research Platform"
                  : "جامعة البصرة · واحة الباحث"}
              </p>
              <p className="text-[10px] text-white/55">
                {isEn
                  ? "Official Academic Researcher Profile"
                  : "الملف الأكاديمي الرسمي للباحث"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href={otherHref}
              hrefLang={otherLocale}
              className="rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold backdrop-blur hover:bg-white/20"
            >
              {otherLocale === "en" ? "English" : "العربية"}
            </Link>
            <Link
              href="/researchers"
              className="rounded-lg border border-teal-300/30 bg-teal-500/20 px-3 py-1.5 text-xs font-semibold text-teal-50 hover:bg-teal-500/30"
            >
              {isEn ? "Researchers" : "دليل الباحثين"}
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[90rem] space-y-6 px-4 py-6 sm:px-6 sm:py-8 xl:px-10">
        {/* بطاقة الباحث */}
        <section className="overflow-hidden rounded-2xl border border-[#1e3a5f]/15 bg-white shadow-[0_12px_40px_-24px_rgba(15,39,68,0.45)]">
          <div className="h-2.5 bg-gradient-to-r from-[#0f2744] via-[#2563EB] to-[#0d9488]" />
          <div className="flex flex-col gap-6 p-5 sm:flex-row sm:items-start sm:p-8">
            {photoSrc ? (
              <div className="mx-auto h-32 w-32 shrink-0 overflow-hidden rounded-2xl border-4 border-white bg-slate-100 shadow-lg ring-2 ring-[#1e3a5f]/15 sm:mx-0 sm:h-36 sm:w-36">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photoSrc}
                  alt={displayName}
                  className="h-full w-full object-cover"
                />
              </div>
            ) : (
              <div
                className="mx-auto flex h-32 w-32 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#1e3a5f] to-[#2563EB] text-4xl font-bold text-white shadow-lg sm:mx-0 sm:h-36 sm:w-36"
                aria-hidden
              >
                {rawName.trim().charAt(0)}
              </div>
            )}

            <div
              className={`min-w-0 flex-1 text-center ${
                isRtl ? "sm:text-right" : "sm:text-left"
              }`}
            >
              {data.identity.academicTitle ? (
                <span className="inline-flex rounded-full bg-sky-50 px-3 py-1 text-xs font-bold text-sky-700 ring-1 ring-sky-200">
                  {data.identity.academicTitle}
                </span>
              ) : null}
              <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-[#0f2744] sm:text-3xl lg:text-4xl">
                {displayName}
              </h1>
              {secondaryName ? (
                <p
                  className="mt-1 text-sm text-slate-500"
                  dir={isEn ? "rtl" : "ltr"}
                >
                  {secondaryName}
                </p>
              ) : null}
              {entityLine ? (
                <p className="mt-3 text-sm font-medium text-slate-700">
                  {entityLine}
                </p>
              ) : null}
              {specs ? (
                <p className="mt-1 text-xs text-teal-700 sm:text-sm">{specs}</p>
              ) : null}

              {(data.identity.email ||
                data.identity.phone ||
                data.personal.dateOfBirth) && (
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                  {data.identity.email ? (
                    <span
                      className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs text-slate-700"
                      dir="ltr"
                    >
                      {data.identity.email}
                    </span>
                  ) : null}
                  {data.identity.phone ? (
                    <span
                      className="rounded-lg bg-amber-50 px-2.5 py-1 text-xs text-amber-800 ring-1 ring-amber-200"
                      dir="ltr"
                    >
                      {isEn ? "Tel:" : "هاتف:"} {data.identity.phone}
                    </span>
                  ) : null}
                  {data.personal.dateOfBirth ? (
                    <span className="rounded-lg bg-sky-50 px-2.5 py-1 text-xs text-sky-800 ring-1 ring-sky-200">
                      {isEn ? "DOB:" : "الميلاد:"}{" "}
                      <span dir="ltr">{data.personal.dateOfBirth}</span>
                    </span>
                  ) : null}
                </div>
              )}

              {data.identity.headline ? (
                <p className="mt-4 text-sm font-semibold text-[#1e3a5f]">
                  {data.identity.headline}
                </p>
              ) : null}
              {data.identity.bio ? (
                <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600 sm:mx-0 mx-auto">
                  {data.identity.bio}
                </p>
              ) : null}

              {hasLinks ? (
                <div className="mt-4 flex flex-wrap justify-center gap-2 sm:justify-start">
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
            className="sticky top-0 z-20 -mx-1 overflow-x-auto rounded-xl border border-slate-200/80 bg-white/90 p-2 shadow-sm backdrop-blur"
          >
            <ul className="flex min-w-max gap-1.5">
              {navItems.map((item) => (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-transparent bg-slate-50 px-3 py-1.5 text-xs font-semibold text-[#1e3a5f] transition hover:border-slate-200 hover:bg-white"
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

        <div className="grid gap-6 lg:grid-cols-2">
          {hasDegrees ? (
            <div className={hasLangSkills || hasExperiences ? "" : "lg:col-span-2"}>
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
            <SectionShell
              id={sectionNavId("languages")}
              title={copy.languagesSkillsSection}
              accent={SECTION_COLORS.languages}
              locale={locale}
            >
              <div className="grid gap-4">
                {data.languages.length > 0 ? (
                  <AcademicTable
                    align={align}
                    accent={SECTION_COLORS.languages}
                    headers={[copy.languageCol, copy.levelCol]}
                    rows={data.languages.map((l) => [l.name, l.level])}
                  />
                ) : null}
                {data.skills.length > 0 ? (
                  <AcademicTable
                    align={align}
                    accent="#059669"
                    headers={[copy.skillCol, copy.levelCol]}
                    rows={data.skills.map((s) => [s.name, s.level])}
                  />
                ) : null}
              </div>
            </SectionShell>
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
            <SectionShell
              key={key}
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
          );
        })}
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
