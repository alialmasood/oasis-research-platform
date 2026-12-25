import type { CSSProperties, ReactNode } from "react";
import type { FullCvData, CvListItem } from "@/lib/cv/getFullCvData";
import { CV_COPY, type CvLocale } from "@/lib/cv/cvLocale";
import { formatCvDisplayName } from "@/lib/cv/cvNameHonorific";
import {
  CV_ACCENTS,
  CV_SECTION_ORDER,
  doiHref,
  publicationHref,
  splitDoi,
} from "@/lib/cv/cvSections";

export type CvDocumentProps = {
  data: FullCvData;
  /** absolute or path for photo, e.g. /api/avatar/{userId} */
  avatarSrc?: string | null;
  mode?: "export" | "public";
  locale?: CvLocale;
};

/** اتجاه النص من محتواه، ومحاذاته من لغة الوثيقة. */
const MIXED = "break-words [text-align:var(--cv-align)] [unicode-bidi:plaintext]";

function Section({
  title,
  count,
  children,
}: {
  title: string;
  count?: number;
  children: ReactNode;
}) {
  return (
    <section className="cv-section mt-5">
      <h2 className="mb-1 flex items-baseline gap-2 border-b-[1.5px] border-[#1e3a5f] pb-1 text-[12.5pt] font-bold text-[#1e3a5f]">
        {title}
        {count ? (
          <span className="text-[9pt] font-semibold tabular-nums text-[#64748b]">
            ({count})
          </span>
        ) : null}
      </h2>
      {children}
    </section>
  );
}

type Entry = {
  when: string | null;
  title: string;
  subtitle?: string | null;
  description?: string | null;
  side?: string | null;
  link?: { href: string; label: string } | null;
};

function Entries({ rows, wide = false }: { rows: Entry[]; wide?: boolean }) {
  return (
    <ul>
      {rows.map((row, i) => (
        <li
          key={i}
          className={`cv-entry grid gap-x-3 border-b border-[#e2e8f0] py-1.5 last:border-b-0 ${
            wide
              ? "sm:grid-cols-[37mm_minmax(0,1fr)] print:grid-cols-[37mm_minmax(0,1fr)]"
              : "grid-cols-[12mm_minmax(0,1fr)]"
          }`}
        >
          <p className="pt-[1px] text-[9pt] font-bold tabular-nums text-[#2563eb]">
            {row.when ?? "—"}
          </p>
          <div className="min-w-0 text-[9.5pt] leading-[1.55]">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <p
                className={`min-w-0 max-w-full flex-1 basis-[60mm] font-semibold text-[#0f172a] ${MIXED}`}
              >
                {row.title}
              </p>
              {row.side ? (
                <p className="text-[8.5pt] text-[#475569] [unicode-bidi:plaintext]">
                  {row.side}
                </p>
              ) : null}
            </div>
            {row.subtitle ? (
              <p className={`text-[9pt] text-[#475569] ${MIXED}`}>{row.subtitle}</p>
            ) : null}
            {row.description ? (
              <p className={`text-[9pt] text-[#475569] ${MIXED}`}>
                {row.description}
              </p>
            ) : null}
            {row.link ? (
              <p className="text-start text-[8.5pt]">
                <a
                  href={row.link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  dir="ltr"
                  className="break-all text-[#2563eb]"
                >
                  {row.link.label}
                </a>
              </p>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}

function activityEntry(item: CvListItem): Entry {
  const { text, doi } = splitDoi(item.subtitle);
  return {
    when: item.year ? String(item.year) : null,
    title: item.title,
    subtitle: text,
    side: item.meta,
    link: doi ? { href: doiHref(doi), label: `doi.org/${doi}` } : null,
  };
}

function LabelValue({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="cv-entry flex gap-1.5 text-[9.5pt] leading-[1.6]">
      <dt className="shrink-0 font-semibold text-[#1e3a5f]">{label}:</dt>
      <dd className="min-w-0 break-words text-start text-[#334155]">{value}</dd>
    </div>
  );
}

function collectLinks(links: FullCvData["links"], isEn: boolean) {
  if (!links) return [];
  const all: Array<[string, string | null]> = [
    ["ORCID", links.orcid],
    ["Google Scholar", links.googleScholar],
    ["Scopus", links.scopus],
    ["Web of Science", links.webOfScience],
    ["ResearchGate", links.researchGate],
    ["LinkedIn", links.linkedIn],
    ["PubMed", links.pubmed],
    ["GitHub", links.github],
    [isEn ? "Personal website" : "الموقع الشخصي", links.personalWebsite],
    ...links.otherLinks.map((l): [string, string] => [l.label, l.url]),
  ];
  return all.flatMap(([label, url]) =>
    url?.trim() ? [{ label, url: url.trim() }] : []
  );
}

export function CvDocument({
  data,
  avatarSrc,
  mode = "export",
  locale = "ar",
}: CvDocumentProps) {
  const copy = CV_COPY[locale];
  const isEn = locale === "en";
  const {
    identity,
    personal,
    degrees,
    experiences,
    languages,
    skills,
    activities,
    bibliometrics,
    extractedPublications = [],
  } = data;

  const exportDate = new Date().toLocaleDateString(
    isEn ? "en-GB" : "ar-IQ-u-nu-latn",
    { year: "numeric", month: "long", day: "numeric", timeZone: "Asia/Baghdad" }
  );

  const rawName = isEn
    ? identity.fullNameEn || identity.fullNameAr || copy.researcherFallback
    : identity.fullNameAr || identity.fullNameEn || copy.researcherFallback;
  const honorific = identity.nameHonorific?.trim() || null;
  const nameOnly = formatCvDisplayName(rawName, null, locale);

  const entityLine = [identity.department, identity.entity, copy.universityName]
    .filter(Boolean)
    .join(isEn ? ", " : "، ");
  const specs = [identity.generalSpecialization, identity.specificSpecialization]
    .filter((v, i, all) => Boolean(v) && all.indexOf(v) === i)
    .join(" · ");

  // الصفحة العامة: تاريخ الميلاد فقط وعند موافقة صريحة (يأتي منقّى من الخادم).
  const personalEntries = (
    mode === "public"
      ? [[copy.dateOfBirth, personal.dateOfBirth]]
      : [
          [copy.nationality, personal.nationality],
          [copy.dateOfBirth, personal.dateOfBirth],
          [copy.gender, personal.gender],
          [copy.appointmentYear, identity.appointmentYear],
          [copy.province, personal.province],
          [copy.district, personal.district],
          [copy.area, personal.area],
          [copy.address, personal.address],
        ]
  ).filter(([, value]) => Boolean(value));

  const researchLinks = collectLinks(data.links, isEn);
  const photoSrc =
    avatarSrc ||
    identity.avatarSrc ||
    (identity.hasAvatar ? `/api/avatar/${data.userId}` : null);

  const sections = CV_SECTION_ORDER.filter((key) => activities[key]?.length > 0);

  const metrics = [
    [isEn ? "Citations" : "الاستشهادات", bibliometrics?.citations],
    ["h-index", bibliometrics?.hIndex],
    ["i10-index", bibliometrics?.i10Index],
  ].filter((m): m is [string, number] => typeof m[1] === "number");
  const stats: Array<[string, number]> = [
    ...sections
      .slice(0, metrics.length ? 4 : 7)
      .map((key): [string, number] => [
        copy.activitySections[key].title,
        activities[key].length,
      ]),
    ...metrics,
  ];

  const contacts = [
    identity.email,
    identity.phone,
    mode !== "public" && identity.employeeNumber
      ? `${copy.employeeNumber}: ${identity.employeeNumber}`
      : null,
  ].filter((v): v is string => Boolean(v));

  const extractedSection =
    extractedPublications.length > 0 ? (
      <Section
        key="extracted"
        title={copy.extractedPublicationsSection}
        count={extractedPublications.length}
      >
        <Entries
          rows={extractedPublications.map((item) => {
            const href = publicationHref(item);
            return {
              when: item.year != null ? String(item.year) : null,
              title: item.title,
              subtitle: item.venue,
              side: item.sources,
              link: href
                ? { href, label: href.replace(/^https?:\/\/(www\.)?/, "") }
                : null,
            };
          })}
        />
      </Section>
    ) : null;

  return (
    <article
      dir={isEn ? "ltr" : "rtl"}
      style={{ "--cv-align": isEn ? "left" : "right" } as CSSProperties}
      lang={locale}
      className="cv-sheet mx-auto max-w-[210mm] bg-white text-start text-[#0f172a] shadow-lg shadow-slate-900/10 print:max-w-none print:shadow-none"
      data-cv-locale={locale}
    >
      <header className="cv-band border-b-[3px] border-[#c9a227] bg-[#1e3a5f] text-white">
        <div className="flex items-center gap-2.5 px-6 pt-4 sm:px-8 print:px-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/uob-logo.png"
            alt=""
            className="h-10 w-10 shrink-0 rounded-full bg-white object-contain p-0.5"
          />
          <p className="text-[10.5pt] font-bold leading-tight">
            {copy.universityName}
            <span className="block text-[8.5pt] font-normal text-[#bfdbfe]">
              {copy.platformName}
            </span>
          </p>
          <p className="ms-auto text-[10pt] font-semibold text-[#f3dc8b]">
            {copy.cvTitle}
          </p>
        </div>

        <div className="flex items-center gap-4 px-6 py-5 sm:gap-6 sm:px-8 print:gap-6 print:px-6">
          {photoSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={photoSrc}
              alt={copy.photoAlt}
              className="h-[34mm] w-[28mm] shrink-0 rounded-md border-2 border-white bg-white object-cover"
            />
          ) : null}
          <div className="min-w-0 flex-1">
            <h1>
              {honorific ? (
                <span className="block text-[10.5pt] font-semibold text-[#bfdbfe]">
                  {honorific}{" "}
                </span>
              ) : null}
              <span
                className={`block text-[17pt] font-extrabold leading-snug sm:text-[20pt] print:text-[20pt] ${MIXED}`}
              >
                {nameOnly}
              </span>
            </h1>
            {!isEn && identity.fullNameEn && identity.fullNameAr ? (
              <p className="text-start text-[10pt] text-white/80">
                <bdi dir="ltr">{identity.fullNameEn}</bdi>
              </p>
            ) : null}
            {entityLine ? (
              <p className={`mt-1.5 text-[10pt] leading-relaxed ${MIXED}`}>
                {entityLine}
              </p>
            ) : null}
            {specs ? (
              <p className={`text-[9.5pt] text-[#bfdbfe] ${MIXED}`}>{specs}</p>
            ) : null}
            {contacts.length > 0 ? (
              <p className="mt-2 flex flex-wrap gap-x-4 gap-y-0.5 text-[9pt]">
                {contacts.map((c) => (
                  <bdi key={c} className="break-all">
                    {c}
                  </bdi>
                ))}
              </p>
            ) : null}
          </div>
        </div>
      </header>

      <div className="px-6 pb-6 sm:px-8 print:px-0">
        {identity.headline || identity.bio ? (
          <Section title={isEn ? "Profile" : "نبذة"}>
            {identity.headline ? (
              <p
                className={`mt-1.5 text-[10.5pt] font-semibold text-[#1e3a5f] ${MIXED}`}
              >
                {identity.headline}
              </p>
            ) : null}
            {identity.bio ? (
              <p
                className={`mt-1 whitespace-pre-line text-[9.5pt] leading-[1.75] text-[#334155] ${MIXED}`}
              >
                {identity.bio}
              </p>
            ) : null}
          </Section>
        ) : null}

        {stats.length > 0 ? (
          <div className="cv-entry mt-5">
            <dl
              className="cv-band flex flex-wrap rounded-md py-2.5"
              style={{ backgroundColor: CV_ACCENTS.profile.soft }}
            >
              {stats.map(([label, value]) => (
                <div
                  key={label}
                  className="flex min-w-[25%] flex-1 flex-col-reverse items-center justify-end px-1 py-1 sm:min-w-0 print:min-w-0"
                >
                  <dt className="text-center text-[8.5pt] leading-tight text-[#475569]">
                    {label}
                  </dt>
                  <dd className="text-[14pt] font-extrabold tabular-nums leading-tight text-[#1e3a5f]">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
            {metrics.length > 0 ? (
              <p className="mt-1 text-[8pt] text-[#64748b]">
                {isEn
                  ? "Citation metrics source: OpenAlex"
                  : "مصدر مؤشرات الاستشهاد: OpenAlex"}
              </p>
            ) : null}
          </div>
        ) : null}

        {personalEntries.length > 0 ? (
          <Section title={copy.personalSection}>
            <dl className="mt-1.5 grid grid-cols-1 gap-x-6 gap-y-0.5 sm:grid-cols-2 print:grid-cols-2">
              {personalEntries.map(([label, value]) => (
                <LabelValue key={String(label)} label={String(label)} value={value} />
              ))}
            </dl>
          </Section>
        ) : null}

        {degrees.length > 0 ? (
          <Section title={copy.degreesSection}>
            <Entries
              rows={degrees.map((d) => ({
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
          </Section>
        ) : null}

        {experiences.length > 0 ? (
          <Section title={copy.experiencesSection}>
            <Entries
              wide
              rows={experiences.map((e) => ({
                when: e.period,
                title: e.title,
                subtitle: e.organization,
                description: e.description,
              }))}
            />
          </Section>
        ) : null}

        {languages.length > 0 || skills.length > 0 ? (
          <Section title={copy.languagesSkillsSection}>
            <dl className="mt-1.5 space-y-0.5">
              {languages.length > 0 ? (
                <LabelValue
                  label={isEn ? "Languages" : "اللغات"}
                  value={languages
                    .map((l) => (l.level ? `${l.name} (${l.level})` : l.name))
                    .join(isEn ? ", " : "، ")}
                />
              ) : null}
              {skills.length > 0 ? (
                <LabelValue
                  label={isEn ? "Skills" : "المهارات"}
                  value={skills.map((s, i) => (
                    <span key={i}>
                      {i > 0 ? (isEn ? ", " : "، ") : ""}
                      <bdi>{s.name}</bdi>
                      {s.level ? (
                        <>
                          {" "}
                          <bdi dir="ltr">({s.level})</bdi>
                        </>
                      ) : null}
                    </span>
                  ))}
                />
              ) : null}
            </dl>
          </Section>
        ) : null}

        {researchLinks.length > 0 ? (
          <Section title={copy.researchLinksSection}>
            <dl className="mt-1.5 space-y-0.5">
              {researchLinks.map((link) => (
                <LabelValue
                  key={link.url}
                  label={link.label}
                  value={
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      dir="ltr"
                      className="break-all text-[#2563eb]"
                    >
                      {link.url.replace(/^https?:\/\/(www\.)?/, "")}
                    </a>
                  }
                />
              ))}
            </dl>
          </Section>
        ) : null}

        {sections.includes("research") ? null : extractedSection}

        {sections.map((key) => [
          <Section
            key={key}
            title={copy.activitySections[key].title}
            count={activities[key].length}
          >
            <Entries rows={activities[key].map(activityEntry)} />
          </Section>,
          key === "research" ? extractedSection : null,
        ])}

        <footer className="mt-6 flex flex-wrap justify-between gap-2 border-t border-[#cbd5e1] pt-2 text-[8pt] text-[#64748b]">
          <span>
            {copy.universityName} · {copy.platformName}
          </span>
          <span>
            {copy.exportDateLabel}: {exportDate}
          </span>
        </footer>
      </div>
    </article>
  );
}

export default CvDocument;
