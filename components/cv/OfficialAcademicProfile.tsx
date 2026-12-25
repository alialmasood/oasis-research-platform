import type { CSSProperties } from "react";
import Link from "next/link";
import { ExternalLink, Mail, Phone, CalendarDays } from "lucide-react";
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
  CV_ACCENTS,
  CV_SECTION_ACCENT,
  CV_SECTION_ORDER,
  doiHref,
  publicationHref,
  splitDoi,
  type CvAccent,
} from "@/lib/cv/cvSections";
import { HtmlLocale } from "@/components/cv/HtmlLocale";
import { InAppBackButton } from "@/components/cv/InAppBackButton";
import { ProfileSectionNav } from "@/components/cv/ProfileSectionNav";
import { PublicProfileTools } from "@/components/cv/PublicProfileTools";
import {
  PublicProfileAnalytics,
  type ProfileYearPoint,
} from "@/components/cv/PublicProfileAnalytics";

type Props = {
  data: FullCvData;
  locale: CvLocale;
  slug: string;
};

function buildYearSeries(data: FullCvData): ProfileYearPoint[] {
  const counts = new Map<number, number>();
  for (const key of CV_SECTION_ORDER) {
    for (const item of data.activities[key] ?? []) {
      const y = Number(String(item.year ?? "").slice(0, 4));
      if (y >= 1950 && y <= 2100) counts.set(y, (counts.get(y) ?? 0) + 1);
    }
  }
  return Array.from(counts, ([year, count]) => ({ year: String(year), count }));
}

const sectionId = (key: string) => `section-${key}`;

/**
 * نص قد يكون بلغة غير لغة الصفحة: اتجاهه من محتواه، ومحاذاته من الصفحة.
 */
const MIXED = "break-words [text-align:var(--cv-align)] [unicode-bidi:plaintext]";

function SectionShell({
  id,
  title,
  accent,
  count,
  children,
}: {
  id: string;
  title: string;
  accent: CvAccent;
  count?: number;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className="min-w-0 scroll-mt-20 rounded-2xl border border-slate-200 bg-white shadow-sm"
    >
      <div className="flex items-center gap-2.5 border-b border-slate-100 px-4 py-3.5 sm:px-6 sm:py-4">
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: accent.solid }}
          aria-hidden
        />
        <h2 className="text-base font-bold text-[#1e3a5f] sm:text-lg">{title}</h2>
        {typeof count === "number" ? (
          <span
            className="ms-auto rounded-full px-2.5 py-0.5 text-[13px] font-bold tabular-nums"
            style={{ backgroundColor: accent.soft, color: accent.text }}
          >
            {count}
          </span>
        ) : null}
      </div>
      <div className="px-4 sm:px-6">{children}</div>
    </section>
  );
}

type RecordRow = {
  /** سنة أو فترة */
  when: string | null;
  title: string;
  subtitle?: string | null;
  description?: string | null;
  badge?: string | null;
  link?: { href: string; label: string } | null;
};

/** صف سجل موحّد: السنة، ثم التفاصيل، ثم الحالة — يعمل باللغتين وعلى الهاتف. */
function RecordList({ rows, accent }: { rows: RecordRow[]; accent: CvAccent }) {
  return (
    <ul className="divide-y divide-slate-100">
      {rows.map((row, i) => (
        <li
          key={i}
          className="grid gap-x-5 gap-y-1 py-3.5 sm:grid-cols-[5.5rem_minmax(0,1fr)_auto]"
        >
          <p
            className="text-[13px] font-bold tabular-nums sm:pt-0.5"
            style={{ color: accent.text }}
          >
            {row.when ?? "—"}
          </p>
          <div className="min-w-0">
            <p
              className={`text-[15px] font-semibold leading-relaxed text-[#0f2744] ${MIXED}`}
            >
              {row.title}
            </p>
            {row.subtitle ? (
              <p className={`text-sm leading-relaxed text-slate-600 ${MIXED}`}>
                {row.subtitle}
              </p>
            ) : null}
            {row.description ? (
              <p
                className={`mt-1 max-w-3xl text-sm leading-relaxed text-slate-500 ${MIXED}`}
              >
                {row.description}
              </p>
            ) : null}
            {row.link ? (
              <a
                href={row.link.href}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-0.5 inline-flex max-w-full items-center gap-1 text-[13px] font-medium text-[#2563eb] hover:underline"
              >
                <span dir="ltr" className="break-all">
                  {row.link.label}
                </span>
                <ExternalLink className="h-3 w-3 shrink-0" aria-hidden />
              </a>
            ) : null}
          </div>
          {row.badge ? (
            <span className="h-fit w-fit rounded-md bg-slate-100 px-2 py-0.5 text-[13px] font-medium text-slate-600 [unicode-bidi:plaintext] sm:max-w-56">
              {row.badge}
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function activityRow(item: CvListItem): RecordRow {
  const { text, doi } = splitDoi(item.subtitle);
  return {
    when: item.year ? String(item.year) : null,
    title: item.title,
    subtitle: text,
    badge: item.meta,
    link: doi ? { href: doiHref(doi), label: doi } : null,
  };
}

function LevelList({
  title,
  items,
}: {
  title: string;
  items: Array<{ name: string; level: string }>;
}) {
  if (items.length === 0) return null;
  return (
    <div className="py-4">
      <h3 className="text-sm font-bold text-slate-500">{title}</h3>
      <ul className="mt-2 space-y-2.5">
        {items.map((item, i) => {
          const score = item.level.match(/^([1-5])\/5$/)?.[1];
          return (
            <li key={i} className="flex items-center justify-between gap-3">
              <span
                className={`min-w-0 text-[15px] font-medium text-[#0f2744] ${MIXED}`}
              >
                {item.name}
              </span>
              {score ? (
                <span
                  className="flex shrink-0 gap-1"
                  role="img"
                  aria-label={item.level}
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <span
                      key={n}
                      className={`h-2 w-4 rounded-full ${
                        n <= Number(score) ? "bg-[#1e3a5f]" : "bg-slate-200"
                      }`}
                    />
                  ))}
                </span>
              ) : (
                <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-[13px] font-medium text-slate-600">
                  {item.level || "—"}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const HEADER_BUTTON =
  "inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/20 px-3 py-2 text-[13px] font-semibold text-white transition hover:bg-white/10";

export function OfficialAcademicProfile({ data, locale, slug }: Props) {
  const origin = getSiteOrigin();
  const isEn = locale === "en";
  const copy = CV_COPY[locale];
  const { identity } = data;
  const publicUrl = buildPublicCvLocaleAbsoluteUrl(origin, slug, locale);
  const otherLocale: CvLocale = isEn ? "ar" : "en";

  const rawName = isEn
    ? identity.fullNameEn || identity.fullNameAr || "Researcher"
    : identity.fullNameAr || identity.fullNameEn || "الباحث";
  const honorific = identity.nameHonorific?.trim() || null;
  const nameOnly = formatCvDisplayName(rawName, null, locale);
  const displayName = formatCvDisplayName(rawName, honorific, locale);
  const secondaryName = isEn ? null : identity.fullNameEn;

  const entityLine = [identity.department, identity.entity, copy.universityName]
    .filter(Boolean)
    .join(isEn ? ", " : "، ");
  const specs = [
    identity.generalSpecialization,
    identity.specificSpecialization,
  ]
    .filter((v, i, all) => Boolean(v) && all.indexOf(v) === i)
    .join(" · ");

  const jsonLd = buildPublicCvJsonLd({ data, locale, origin, slug });
  const sections = CV_SECTION_ORDER.filter(
    (key) => (data.activities[key]?.length ?? 0) > 0
  );
  const metrics = sections.map((key) => ({
    key,
    label: copy.activitySections[key].title,
    value: data.activities[key].length,
    color: CV_SECTION_ACCENT[key].solid,
  }));
  const extracted = data.extractedPublications ?? [];
  const hasDegrees = data.degrees.length > 0;
  const hasExperiences = data.experiences.length > 0;
  const hasLangSkills = data.languages.length > 0 || data.skills.length > 0;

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
          [isEn ? "Website" : "الموقع الشخصي", data.links.personalWebsite],
          ...data.links.otherLinks.map((l) => [l.label, l.url] as const),
        ] as Array<[string, string | null]>
      ).filter((entry): entry is [string, string] => Boolean(entry[1]))
    : [];

  const navItems = [
    metrics.length > 0 && {
      id: sectionId("overview"),
      label: isEn ? "Overview" : "نظرة عامة",
      color: CV_ACCENTS.profile.solid,
    },
    hasDegrees && {
      id: sectionId("degrees"),
      label: isEn ? "Qualifications" : "المؤهلات",
      color: CV_ACCENTS.profile.solid,
    },
    hasLangSkills && {
      id: sectionId("languages"),
      label: copy.languagesSkillsSection,
      color: CV_ACCENTS.profile.solid,
    },
    hasExperiences && {
      id: sectionId("experiences"),
      label: copy.experiencesSection,
      color: CV_ACCENTS.profile.solid,
    },
    extracted.length > 0 &&
      !sections.includes("research") && {
        id: sectionId("extracted"),
        label: isEn ? "Indexed publications" : "منشورات مفهرسة",
        color: CV_ACCENTS.research.solid,
      },
    ...sections.flatMap((key) => [
      {
        id: sectionId(key),
        label: copy.activitySections[key].title,
        color: CV_SECTION_ACCENT[key].solid,
      },
      key === "research" &&
        extracted.length > 0 && {
          id: sectionId("extracted"),
          label: isEn ? "Indexed publications" : "منشورات مفهرسة",
          color: CV_ACCENTS.research.solid,
        },
    ]),
  ].filter((item) => item !== false);

  const extractedSection =
    extracted.length > 0 ? (
      <SectionShell
        key="extracted"
        id={sectionId("extracted")}
        title={copy.extractedPublicationsSection}
        accent={CV_ACCENTS.research}
        count={extracted.length}
      >
        <RecordList
          accent={CV_ACCENTS.research}
          rows={extracted.map((item) => {
            const href = publicationHref(item);
            return {
              when: item.year != null ? String(item.year) : null,
              title: item.title,
              subtitle: item.venue,
              badge:
                [
                  item.sources,
                  item.citedByCount > 0
                    ? `${copy.extractedCitationsCol}: ${item.citedByCount}`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ") || null,
              link: href ? { href, label: item.doi || href } : null,
            };
          })}
        />
      </SectionShell>
    ) : null;

  const headlineStats = metrics.slice(0, 6);

  return (
    <div
      className="min-h-screen overflow-x-clip bg-slate-50 text-start"
      dir={isEn ? "ltr" : "rtl"}
      style={{ "--cv-align": isEn ? "left" : "right" } as CSSProperties}
      lang={locale}
    >
      <HtmlLocale locale={locale} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />

      <header className="bg-[#0f2744] pb-28 text-white sm:pb-32">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/uob-logo.png"
              alt=""
              className="h-11 w-11 shrink-0 rounded-full bg-white object-contain p-1"
            />
            <div className="min-w-0">
              <p className="text-base font-bold leading-tight">
                {copy.universityName}
              </p>
              <p className="mt-0.5 text-[13px] text-sky-200">
                {copy.platformName}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 print:hidden">
            <InAppBackButton
              fallbackHref="/researchers"
              locale={locale}
              className={HEADER_BUTTON}
            />
            <Link href="/researchers" className={`${HEADER_BUTTON} max-sm:hidden`}>
              {isEn ? "Researchers" : "دليل الباحثين"}
            </Link>
            <Link
              href={buildPublicCvLocalePath(slug, otherLocale)}
              hrefLang={otherLocale}
              lang={otherLocale}
              className="inline-flex items-center justify-center rounded-lg bg-white px-3 py-2 text-[13px] font-bold text-[#0f2744] transition hover:bg-sky-50"
            >
              {isEn ? "العربية" : "English"}
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto -mt-24 w-full max-w-6xl space-y-4 px-3 pb-10 sm:-mt-28 sm:space-y-5 sm:px-6">
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg shadow-slate-900/5">
          <div className="h-1 bg-[#c9a227]" aria-hidden />
          <div className="flex flex-col gap-5 p-5 sm:flex-row sm:gap-7 sm:p-8">
            {identity.avatarSrc ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={identity.avatarSrc}
                alt={displayName}
                className="h-32 w-32 shrink-0 rounded-2xl border border-slate-200 bg-slate-100 object-cover sm:h-44 sm:w-40"
              />
            ) : (
              <div
                className="flex h-28 w-28 shrink-0 items-center justify-center rounded-2xl bg-[#1e3a5f] text-4xl font-bold text-white sm:h-40 sm:w-40 sm:text-5xl"
                aria-hidden
              >
                {nameOnly.charAt(0)}
              </div>
            )}

            <div className="min-w-0 flex-1">
              <h1>
                {honorific ? (
                  <span className="block text-sm font-bold text-[#2563eb] sm:text-base">
                    {honorific}{" "}
                  </span>
                ) : null}
                <span
                  className={`mt-0.5 block text-2xl font-extrabold leading-snug text-[#0f2744] sm:text-4xl sm:leading-tight ${MIXED}`}
                >
                  {nameOnly}
                </span>
              </h1>
              {secondaryName ? (
                <p className="mt-1 text-[15px] text-slate-500 text-start">
                  <bdi dir="ltr">{secondaryName}</bdi>
                </p>
              ) : null}
              {entityLine ? (
                <p
                  className={`mt-3 text-[15px] font-semibold leading-relaxed text-slate-700 ${MIXED}`}
                >
                  {entityLine}
                </p>
              ) : null}
              {specs ? (
                <p className={`text-[15px] leading-relaxed text-slate-600 ${MIXED}`}>
                  {specs}
                </p>
              ) : null}

              {identity.email || identity.phone || data.personal.dateOfBirth ? (
                <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-slate-600">
                  {identity.email ? (
                    <li>
                      <a
                        href={`mailto:${identity.email}`}
                        className="inline-flex items-center gap-1.5 hover:text-[#2563eb]"
                      >
                        <Mail className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                        <span dir="ltr" className="break-all">
                          {identity.email}
                        </span>
                      </a>
                    </li>
                  ) : null}
                  {identity.phone ? (
                    <li className="inline-flex items-center gap-1.5">
                      <Phone className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                      <span dir="ltr">{identity.phone}</span>
                    </li>
                  ) : null}
                  {data.personal.dateOfBirth ? (
                    <li className="inline-flex items-center gap-1.5">
                      <CalendarDays
                        className="h-4 w-4 shrink-0 text-slate-400"
                        aria-hidden
                      />
                      {copy.dateOfBirth}: {data.personal.dateOfBirth}
                    </li>
                  ) : null}
                </ul>
              ) : null}

              {identity.headline ? (
                <p
                  className={`mt-4 text-[15px] font-bold leading-relaxed text-[#1e3a5f] ${MIXED}`}
                >
                  {identity.headline}
                </p>
              ) : null}
              {identity.bio ? (
                <p
                  className={`mt-1 max-w-3xl whitespace-pre-line text-[15px] leading-7 text-slate-600 ${MIXED}`}
                >
                  {identity.bio}
                </p>
              ) : null}

              {linkEntries.length > 0 ? (
                <div className="mt-4 flex flex-wrap gap-2">
                  {linkEntries.map(([label, url]) => (
                    <a
                      key={`${label}-${url}`}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#1e3a5f]/20 bg-white px-3 py-1.5 text-[13px] font-semibold text-[#1e3a5f] transition hover:border-[#2563eb] hover:bg-blue-50 hover:text-[#2563eb]"
                    >
                      {label}
                      <ExternalLink className="h-3 w-3 shrink-0 opacity-60" aria-hidden />
                    </a>
                  ))}
                </div>
              ) : null}
            </div>
          </div>

          {headlineStats.length > 0 ? (
            <dl className="flex flex-wrap border-t border-slate-100 bg-slate-50/70">
              {headlineStats.map((m) => (
                <div
                  key={m.key}
                  className="flex min-w-[33%] flex-1 flex-col-reverse items-center justify-end px-2 py-4 sm:min-w-0"
                >
                  <dt className="text-center text-[13px] text-slate-600">
                    {m.label}
                  </dt>
                  <dd className="text-2xl font-extrabold tabular-nums text-[#1e3a5f]">
                    {m.value}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
        </section>

        <PublicProfileTools
          publicUrl={publicUrl}
          documentHref={buildPublicCvDocumentPath(slug, locale)}
          locale={locale}
          researcherName={displayName}
        />

        {navItems.length > 1 ? (
          <ProfileSectionNav
            items={navItems}
            label={isEn ? "Profile sections" : "أقسام الملف"}
            isRtl={!isEn}
          />
        ) : null}

        {metrics.length > 0 ? (
          <PublicProfileAnalytics
            id={sectionId("overview")}
            locale={locale}
            metrics={metrics}
            byYear={buildYearSeries(data)}
          />
        ) : null}

        {hasDegrees || hasLangSkills ? (
          <div
            className={`grid min-w-0 items-start gap-4 sm:gap-5 ${
              hasDegrees && hasLangSkills ? "lg:grid-cols-[3fr_2fr]" : ""
            }`}
          >
            {hasDegrees ? (
              <SectionShell
                id={sectionId("degrees")}
                title={copy.degreesSection}
                accent={CV_ACCENTS.profile}
              >
                <RecordList
                  accent={CV_ACCENTS.profile}
                  rows={data.degrees.map((d) => ({
                    when: String(d.year),
                    title: [
                      d.degree,
                      [d.majorGeneral, d.majorSpecific]
                        .filter((v, i, all) => Boolean(v) && all.indexOf(v) === i)
                        .join(" / "),
                    ]
                      .filter(Boolean)
                      .join(" — "),
                    subtitle: [d.university, d.country]
                      .filter(Boolean)
                      .join(isEn ? ", " : "، "),
                  }))}
                />
              </SectionShell>
            ) : null}
            {hasLangSkills ? (
              <SectionShell
                id={sectionId("languages")}
                title={copy.languagesSkillsSection}
                accent={CV_ACCENTS.profile}
              >
                <div className="divide-y divide-slate-100">
                  <LevelList
                    title={isEn ? "Languages" : "اللغات"}
                    items={data.languages}
                  />
                  <LevelList
                    title={isEn ? "Skills" : "المهارات"}
                    items={data.skills}
                  />
                </div>
              </SectionShell>
            ) : null}
          </div>
        ) : null}

        {hasExperiences ? (
          <SectionShell
            id={sectionId("experiences")}
            title={copy.experiencesSection}
            accent={CV_ACCENTS.profile}
          >
            <RecordList
              accent={CV_ACCENTS.profile}
              rows={data.experiences.map((e) => ({
                when: e.period,
                title: e.title,
                subtitle: e.organization,
                description: e.description,
              }))}
            />
          </SectionShell>
        ) : null}

        {sections.includes("research") ? null : extractedSection}

        {sections.map((key) => [
          <SectionShell
            key={key}
            id={sectionId(key)}
            title={copy.activitySections[key].title}
            accent={CV_SECTION_ACCENT[key]}
            count={data.activities[key].length}
          >
            <RecordList
              accent={CV_SECTION_ACCENT[key]}
              rows={data.activities[key].map(activityRow)}
            />
          </SectionShell>,
          key === "research" ? extractedSection : null,
        ])}
      </main>

      <footer className="bg-[#0f2744] text-white print:hidden">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="text-sm">
            <span className="font-bold">{copy.universityName}</span>
            <span className="mx-2 text-white/40">·</span>
            <span className="text-sky-200">{copy.platformName}</span>
          </p>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-sky-100">
            <a
              href="https://uobasrah.edu.iq"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:underline"
              dir="ltr"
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
