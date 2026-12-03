import type { ReactNode } from "react";
import type { FullCvData, CvListItem } from "@/lib/cv/getFullCvData";
import { CV_COPY, type CvLocale } from "@/lib/cv/cvLocale";
import { formatCvDisplayName } from "@/lib/cv/cvNameHonorific";

export type CvDocumentProps = {
  data: FullCvData;
  /** absolute or path for photo, e.g. /api/avatar/{userId} */
  avatarSrc?: string | null;
  /** show "صفحة عامة" watermark/footer note */
  mode?: "export" | "public";
  /** لغة عرض الوثيقة — نفس التصميم والألوان */
  locale?: CvLocale;
};

type ResearchLinkKey = Exclude<keyof NonNullable<FullCvData["links"]>, "otherLinks">;

const LINK_KEYS: ResearchLinkKey[] = [
  "googleScholar",
  "researchGate",
  "webOfScience",
  "scopus",
  "orcid",
  "linkedIn",
  "pubmed",
  "github",
  "personalWebsite",
];

const LINK_LABELS_STATIC: Record<ResearchLinkKey, string> = {
  googleScholar: "Google Scholar",
  researchGate: "ResearchGate",
  webOfScience: "Web of Science",
  scopus: "Scopus",
  orcid: "ORCID",
  linkedIn: "LinkedIn",
  pubmed: "PubMed",
  github: "GitHub",
  personalWebsite: "Website",
};

function Section({
  title,
  children,
  align,
}: {
  title: string;
  children: ReactNode;
  align: "right" | "left";
}) {
  return (
    <section className="mb-5 break-inside-avoid">
      <h2
        className={`mb-2 flex items-center gap-2 border-b border-[#1e3a5f]/20 pb-1.5 text-[13pt] font-bold text-[#1e3a5f] ${
          align === "left" ? "flex-row" : ""
        }`}
      >
        <span
          className="inline-block h-4 w-1 shrink-0 rounded-sm bg-[#2563EB]"
          aria-hidden
        />
        {title}
      </h2>
      {children}
    </section>
  );
}

function CvTable({
  headers,
  rows,
  align,
}: {
  headers: string[];
  rows: Array<Array<string | null | undefined>>;
  align: "right" | "left";
}) {
  const activeHeaders = headers
    .map((h, i) => ({ h, i }))
    .filter(({ h }) => Boolean(h));
  const textAlign = align === "left" ? "text-left" : "text-right";

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-[8.5pt] sm:text-[9pt]">
        <thead>
          <tr className="bg-[#1e3a5f] text-white">
            {activeHeaders.map(({ h, i }) => (
              <th
                key={`${h}-${i}`}
                className={`border border-[#1e3a5f] px-2 py-1.5 font-semibold ${textAlign}`}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, ri) => (
            <tr
              key={ri}
              className={ri % 2 === 0 ? "bg-white" : "bg-[#f8fafc]"}
            >
              {activeHeaders.map(({ i }) => {
                const cell = row[i] ?? "—";
                const isUrl = typeof cell === "string" && /^https?:\/\//i.test(cell);
                return (
                  <td
                    key={`${ri}-${i}`}
                    className={`border border-[#1e3a5f]/15 px-2 py-1.5 align-top text-[#0f172a] ${textAlign} ${
                      isUrl ? "break-all" : ""
                    }`}
                    dir={isUrl ? "ltr" : undefined}
                  >
                    {isUrl ? (
                      <a
                        href={cell}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#2563EB] underline print:text-[#0f172a] print:no-underline"
                      >
                        {cell}
                      </a>
                    ) : (
                      cell || "—"
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ActivityTable({
  items,
  headers,
  align,
}: {
  items: CvListItem[];
  headers: [string, string, string, string];
  align: "right" | "left";
}) {
  return (
    <CvTable
      align={align}
      headers={headers}
      rows={items.map((item) => [
        item.title,
        item.subtitle || "—",
        item.year != null && item.year !== "" ? String(item.year) : "—",
        item.meta || "—",
      ])}
    />
  );
}

function PersonalRow({
  label,
  value,
}: {
  label: string;
  value: string | null | undefined;
}) {
  if (!value) return null;
  return (
    <div className="flex gap-2 text-[9.5pt]">
      <span className="shrink-0 font-semibold text-[#1e3a5f]">{label}:</span>
      <span className="text-[#334155]">{value}</span>
    </div>
  );
}

function collectResearchLinks(
  links: FullCvData["links"],
  personalWebsiteLabel: string,
  additionalLinkLabel: string
) {
  if (!links) return [] as Array<{ label: string; url: string }>;
  const out: Array<{ label: string; url: string }> = [];
  for (const key of LINK_KEYS) {
    const url = links[key];
    if (typeof url === "string" && url.trim()) {
      const label =
        key === "personalWebsite" ? personalWebsiteLabel : LINK_LABELS_STATIC[key];
      out.push({ label, url: url.trim() });
    }
  }
  for (const o of links.otherLinks ?? []) {
    if (o.url?.trim()) {
      out.push({ label: o.label || additionalLinkLabel, url: o.url.trim() });
    }
  }
  return out;
}

export function CvDocument({
  data,
  avatarSrc,
  mode = "export",
  locale = "ar",
}: CvDocumentProps) {
  const copy = CV_COPY[locale];
  const isRtl = locale === "ar";
  const align = isRtl ? "right" : "left";
  const {
    identity,
    personal,
    degrees,
    experiences,
    languages,
    skills,
    links,
    activities,
    extractedPublications = [],
  } = data;

  const exportDate = new Date().toLocaleDateString(locale === "en" ? "en-GB" : "ar-IQ", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const rawPrimaryName =
    locale === "en"
      ? identity.fullNameEn || copy.researcherFallback
      : identity.fullNameAr || identity.fullNameEn || copy.researcherFallback;

  // اللقب العلمي (+ الدكتور عند وجود دكتوراه) ثم الاسم الكامل — بلا سيد/ماجستير
  const namePrefix = identity.nameHonorific?.trim() || null;
  const primaryName = formatCvDisplayName(
    rawPrimaryName,
    namePrefix,
    locale
  );
  // الاسم الصافي للعرض بسطر منفصل على الهاتف
  const nameOnly = formatCvDisplayName(rawPrimaryName, null, locale);

  // النسخة الإنجليزية لا تعرض أي اسم عربي ثانوي
  const secondaryName =
    locale === "en"
      ? null
      : identity.fullNameEn && identity.fullNameAr
        ? identity.fullNameEn
        : null;

  const entityLine = [identity.entity, identity.department]
    .filter(Boolean)
    .join(" · ");

  const specs = [identity.generalSpecialization, identity.specificSpecialization]
    .filter(Boolean)
    .join(" — ");

  const researchLinks = collectResearchLinks(
    links,
    locale === "en" ? "Personal website" : "الموقع الشخصي",
    copy.additionalLink
  );

  // الصفحة العامة: محظور ما عدا تاريخ الميلاد عند موافقة صريحة فقط (يأتي منفّى من الخادم)
  const personalEntries: Array<[string, string | null | undefined]> =
    mode === "public"
      ? [[copy.dateOfBirth, personal.dateOfBirth]]
      : [
          [copy.nationality, personal.nationality],
          [copy.province, personal.province],
          [copy.district, personal.district],
          [copy.area, personal.area],
          [copy.address, personal.address],
          [copy.dateOfBirth, personal.dateOfBirth],
          [copy.gender, personal.gender],
          [
            copy.appointmentYear,
            identity.appointmentYear != null
              ? String(identity.appointmentYear)
              : null,
          ],
        ];
  const hasPersonal = personalEntries.some(([, v]) => Boolean(v));
  // الهاتف العام يظهر فقط إن مرّره الخادم بعد الموافقة الصريحة
  const showPhone = Boolean(identity.phone);
  const showEmployeeNumber =
    mode !== "public" && Boolean(identity.employeeNumber);
  const showEmail = Boolean(identity.email);

  const hasLanguages = languages.length > 0;
  const hasSkills = skills.length > 0;

  const photoSrc =
    avatarSrc ||
    identity.avatarSrc ||
    (identity.hasAvatar ? `/api/avatar/${data.userId}` : null);

  const activityEntries = Object.entries(copy.activitySections) as Array<
    [
      keyof FullCvData["activities"],
      { title: string; headers: [string, string, string, string] },
    ]
  >;

  return (
    <article
      dir={isRtl ? "rtl" : "ltr"}
      lang={locale}
      className="cv-sheet mx-auto max-w-[210mm] bg-white text-[#0f172a] print:max-w-none"
      data-cv-locale={locale}
    >
      <div className="relative overflow-hidden border border-[#1e3a5f]/15 print:border-0">
        <header className="relative border-b-2 border-[#2563EB] bg-[#1e3a5f] px-5 py-5 text-white sm:px-7">
          {mode === "public" ? (
            <span
              className={`absolute top-2 text-[8pt] font-medium tracking-wide text-white/50 ${
                isRtl ? "left-3" : "right-3"
              }`}
            >
              {copy.publicBadge}
            </span>
          ) : null}

          {/* شريط جامعة البصرة */}
          <div
            className={`mb-4 flex items-center gap-3 border-b border-white/20 pb-3 ${
              isRtl ? "" : "flex-row"
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/uob-logo.png"
              alt={copy.universityName}
              className="h-11 w-11 shrink-0 rounded-full bg-white/95 object-contain p-1 shadow-sm sm:h-12 sm:w-12"
            />
            <div className={`min-w-0 ${isRtl ? "text-right" : "text-left"}`}>
              <p className="text-[11pt] font-extrabold leading-tight tracking-tight sm:text-[12pt]">
                {copy.universityName}
              </p>
              <p className="mt-0.5 text-[8.5pt] font-medium text-[#93c5fd]">
                {copy.platformName}
                <span className="mx-1.5 text-white/40">·</span>
                {copy.cvTitle}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-4 sm:gap-5">
            {photoSrc ? (
              <div className="h-[32mm] w-[32mm] shrink-0 overflow-hidden rounded-lg border-2 border-white/50 bg-white shadow-sm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photoSrc}
                  alt={primaryName || copy.photoAlt}
                  className="h-full w-full object-cover"
                  crossOrigin="anonymous"
                />
              </div>
            ) : (
              <div
                className="flex h-[32mm] w-[32mm] shrink-0 items-center justify-center rounded-lg border-2 border-white/30 bg-white/10 text-[16pt] font-bold text-white/70"
                aria-hidden
              >
                {rawPrimaryName.trim().charAt(0)}
              </div>
            )}

            <div className={`min-w-0 flex-1 ${isRtl ? "text-right" : "text-left"}`}>
              {/* هاتف: اللقب بسطر والاسم بسطر — شاشات أوسع/طباعة: سطر واحد */}
              {namePrefix ? (
                <>
                  <p className="mb-0.5 text-[10pt] font-semibold leading-snug text-[#93c5fd] sm:hidden print:hidden">
                    {namePrefix}
                  </p>
                  <h1 className="text-[15pt] font-extrabold leading-tight tracking-tight sm:hidden print:hidden">
                    {nameOnly}
                  </h1>
                  <h1 className="hidden text-[16pt] font-extrabold leading-tight tracking-tight sm:block sm:text-[18pt] print:block">
                    {primaryName}
                  </h1>
                </>
              ) : (
                <h1 className="text-[16pt] font-extrabold leading-tight tracking-tight sm:text-[18pt]">
                  {primaryName}
                </h1>
              )}
              {secondaryName ? (
                <p
                  className="mt-0.5 text-[10pt] font-medium text-white/80"
                  dir={locale === "en" ? "rtl" : "ltr"}
                >
                  {secondaryName}
                </p>
              ) : null}
              {entityLine ? (
                <p className="mt-1.5 text-[9.5pt] text-white/85">{entityLine}</p>
              ) : null}
              {specs ? (
                <p className="mt-1 text-[9pt] text-[#93c5fd]">{specs}</p>
              ) : null}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 border-t border-white/20 pt-3 text-[8.5pt] text-white/90">
            {showEmail ? (
              <span dir="ltr" className="inline-flex items-center gap-1">
                <span aria-hidden className="opacity-70">
                  ✉
                </span>
                {identity.email}
              </span>
            ) : null}
            {showPhone ? (
              <span dir="ltr" className="inline-flex items-center gap-1">
                <span aria-hidden className="opacity-70">
                  ☎
                </span>
                {identity.phone}
              </span>
            ) : null}
            {showEmployeeNumber ? (
              <span className="inline-flex items-center gap-1">
                <span className="opacity-70">{copy.employeeNumber}:</span>
                {identity.employeeNumber}
              </span>
            ) : null}
          </div>
        </header>

        <div className="px-5 py-5 sm:px-7">
          {(identity.headline || identity.bio) && (
            <div className="mb-5 rounded-sm border border-[#1e3a5f]/12 bg-[#f8fafc] px-3 py-2.5">
              {identity.headline ? (
                <p className="text-[10.5pt] font-semibold text-[#1e3a5f]">
                  {identity.headline}
                </p>
              ) : null}
              {identity.bio ? (
                <p
                  className={`text-[9.5pt] leading-relaxed text-[#475569] ${
                    identity.headline ? "mt-1" : ""
                  }`}
                >
                  {identity.bio}
                </p>
              ) : null}
            </div>
          )}

          {hasPersonal ? (
            <Section title={copy.personalSection} align={align}>
              <div className="grid grid-cols-1 gap-x-4 gap-y-1.5 sm:grid-cols-2">
                {personalEntries.map(([label, value]) => (
                  <PersonalRow key={label} label={label} value={value} />
                ))}
              </div>
            </Section>
          ) : null}

          {degrees.length > 0 ? (
            <Section title={copy.degreesSection} align={align}>
              <CvTable
                align={align}
                headers={[
                  copy.degreeCol,
                  copy.universityCol,
                  copy.countryCol,
                  copy.majorCol,
                  copy.graduationYearCol,
                ]}
                rows={degrees.map((d) => [
                  d.degree,
                  d.university,
                  d.country,
                  [d.majorGeneral, d.majorSpecific].filter(Boolean).join(" — ") || "—",
                  String(d.year),
                ])}
              />
            </Section>
          ) : null}

          {experiences.length > 0 ? (
            <Section title={copy.experiencesSection} align={align}>
              <CvTable
                align={align}
                headers={[
                  copy.jobTitleCol,
                  copy.organizationCol,
                  copy.periodCol,
                  copy.descriptionCol,
                ]}
                rows={experiences.map((e) => [
                  e.title,
                  e.organization || "—",
                  e.period,
                  e.description || "—",
                ])}
              />
            </Section>
          ) : null}

          {(hasLanguages || hasSkills) && (
            <Section title={copy.languagesSkillsSection} align={align}>
              <div
                className={`grid gap-4 ${
                  hasLanguages && hasSkills ? "sm:grid-cols-2" : "grid-cols-1"
                }`}
              >
                {hasLanguages ? (
                  <CvTable
                    align={align}
                    headers={[copy.languageCol, copy.levelCol]}
                    rows={languages.map((l) => [l.name, l.level])}
                  />
                ) : null}
                {hasSkills ? (
                  <CvTable
                    align={align}
                    headers={[copy.skillCol, copy.levelCol]}
                    rows={skills.map((s) => [s.name, s.level])}
                  />
                ) : null}
              </div>
            </Section>
          )}

          {researchLinks.length > 0 ? (
            <Section title={copy.researchLinksSection} align={align}>
              <CvTable
                align={align}
                headers={[copy.linkTypeCol, copy.linkUrlCol]}
                rows={researchLinks.map((link) => [link.label, link.url])}
              />
            </Section>
          ) : null}

          {activityEntries.map(([key, section]) => {
            const items = activities[key];
            if (!items || items.length === 0) return null;
            return (
              <Section key={key} title={section.title} align={align}>
                <ActivityTable items={items} headers={section.headers} align={align} />
              </Section>
            );
          })}

          {extractedPublications.length > 0 ? (
            <Section title={copy.extractedPublicationsSection} align={align}>
              {/* هاتف (شاشة): بطاقات */}
              <ul className="space-y-2 sm:hidden print:hidden">
                {extractedPublications.map((item, i) => {
                  const href =
                    item.url ||
                    (item.doi
                      ? `https://doi.org/${item.doi.replace(
                          /^https?:\/\/(dx\.)?doi\.org\//i,
                          ""
                        )}`
                      : null);
                  return (
                    <li
                      key={`ex-${i}-${item.title.slice(0, 24)}`}
                      className="rounded-lg border border-[#0d9488]/25 bg-gradient-to-br from-[#f0fdfa] to-white p-2.5"
                    >
                      <p
                        className="text-[10pt] font-bold leading-snug text-[#1e3a5f] break-words"
                        dir="auto"
                      >
                        {item.title}
                      </p>
                      {item.venue ? (
                        <p className="mt-1 text-[8pt] text-[#64748b]" dir="auto">
                          {item.venue}
                        </p>
                      ) : null}
                      <div className="mt-1.5 flex flex-wrap gap-1.5 text-[8pt] text-[#475569]">
                        {item.year != null ? (
                          <span className="rounded bg-white px-1.5 py-0.5 ring-1 ring-[#99f6e4]" dir="ltr">
                            {item.year}
                          </span>
                        ) : null}
                        {item.doi ? (
                          <span className="rounded bg-white px-1.5 py-0.5 ring-1 ring-slate-200" dir="ltr">
                            {item.doi}
                          </span>
                        ) : null}
                        {item.sources ? (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5">
                            {item.sources}
                          </span>
                        ) : null}
                        {item.citedByCount > 0 ? (
                          <span className="rounded bg-amber-50 px-1.5 py-0.5" dir="ltr">
                            {copy.extractedCitationsCol}: {item.citedByCount}
                          </span>
                        ) : null}
                      </div>
                      {href ? (
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1.5 inline-block text-[8pt] font-semibold text-[#2563EB] underline"
                          dir="ltr"
                        >
                          {href}
                        </a>
                      ) : null}
                    </li>
                  );
                })}
              </ul>

              {/* حاسوب + طباعة: جدول */}
              <div className="hidden sm:block print:block">
                <CvTable
                  align={align}
                  headers={[
                    copy.extractedTitleCol,
                    copy.extractedVenueCol,
                    copy.extractedYearCol,
                    copy.extractedDoiCol,
                    copy.extractedLinkCol,
                  ]}
                  rows={extractedPublications.map((item) => {
                    const href =
                      item.url ||
                      (item.doi
                        ? `https://doi.org/${item.doi.replace(
                            /^https?:\/\/(dx\.)?doi\.org\//i,
                            ""
                          )}`
                        : null);
                    return [
                      item.title,
                      item.venue || "—",
                      item.year != null ? String(item.year) : "—",
                      item.doi || "—",
                      href,
                    ];
                  })}
                />
              </div>
            </Section>
          ) : null}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1e3a5f]/20 bg-[#f8fafc] px-5 py-2.5 text-[8pt] text-[#64748b] sm:px-7">
          <span>
            {copy.universityName} · {copy.platformName}
            {mode === "public" ? ` · ${copy.publicBadge}` : ""}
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
