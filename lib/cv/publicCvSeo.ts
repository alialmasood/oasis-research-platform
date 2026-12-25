import type { Metadata } from "next";
import type { FullCvData } from "./getFullCvData";
import type { CvLocale } from "./cvLocale";
import {
  buildPublicCvLocaleAbsoluteUrl,
  toPublicInstitutionalEmail,
} from "./publicAcademicProfile";
import { formatCvDisplayName } from "./cvNameHonorific";
import { splitDoi } from "./cvSections";

const UNI_AR = "جامعة البصرة";
const UNI_EN = "University of Basrah";
const PLATFORM_AR = "واحة الباحث";
const PLATFORM_EN = "Oasis Research Platform";

export function buildPublicCvMetadata(input: {
  data: FullCvData;
  locale: CvLocale;
  origin: string;
  slug: string;
}): Metadata {
  const { data, locale, origin, slug } = input;
  const isEn = locale === "en";
  const rawName = isEn
    ? data.identity.fullNameEn || data.identity.fullNameAr || "Researcher"
    : data.identity.fullNameAr || data.identity.fullNameEn || "باحث";
  const displayName = formatCvDisplayName(
    rawName,
    data.identity.nameHonorific,
    locale
  );
  const specialization =
    [
      data.identity.generalSpecialization,
      data.identity.specificSpecialization,
    ]
      .filter(Boolean)
      .join(" — ") || null;
  const entityLine = [data.identity.entity, data.identity.department]
    .filter(Boolean)
    .join(" — ");

  const title = isEn
    ? [
        displayName,
        "Official Academic Profile",
        specialization || data.identity.academicTitle,
        UNI_EN,
      ]
        .filter(Boolean)
        .join(" | ")
    : [
        displayName,
        "الملف الأكاديمي الرسمي",
        specialization || data.identity.academicTitle,
        `${UNI_AR} – ${PLATFORM_AR}`,
      ]
        .filter(Boolean)
        .join(" | ");

  const description = [
    data.identity.headline,
    data.identity.bio?.slice(0, 160),
    entityLine,
    specialization,
    isEn
      ? `Official academic researcher profile of ${rawName} at the University of Basrah — Oasis Research Platform.`
      : `الملف الأكاديمي الرسمي للباحث ${rawName} في جامعة البصرة — واحة الباحث.`,
  ]
    .filter(Boolean)
    .join(" | ")
    .slice(0, 300);

  const urlAr = buildPublicCvLocaleAbsoluteUrl(origin, slug, "ar");
  const urlEn = buildPublicCvLocaleAbsoluteUrl(origin, slug, "en");
  const canonical = isEn ? urlEn : urlAr;

  const images = data.identity.avatarSrc
    ? [
        {
          url: data.identity.avatarSrc.startsWith("http")
            ? data.identity.avatarSrc
            : `${origin}${data.identity.avatarSrc}`,
        },
      ]
    : undefined;

  return {
    title,
    description,
    authors: [{ name: displayName }],
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
    alternates: {
      canonical,
      languages: {
        ar: urlAr,
        en: urlEn,
        "x-default": urlAr,
      },
    },
    openGraph: {
      title,
      description,
      url: canonical,
      type: "profile",
      locale: isEn ? "en_US" : "ar_IQ",
      alternateLocale: isEn ? ["ar_IQ"] : ["en_US"],
      siteName: isEn
        ? `${PLATFORM_EN} — ${UNI_EN}`
        : `${PLATFORM_AR} — ${UNI_AR}`,
      images,
    },
    twitter: {
      card: "summary",
      title,
      description,
      images: images?.map((i) => i.url),
    },
  };
}

export function buildPublicCvJsonLd(input: {
  data: FullCvData;
  locale: CvLocale;
  origin: string;
  slug: string;
}) {
  const { data, locale, origin, slug } = input;
  const isEn = locale === "en";
  const url = buildPublicCvLocaleAbsoluteUrl(origin, slug, locale);
  const urlAr = buildPublicCvLocaleAbsoluteUrl(origin, slug, "ar");
  const urlEn = buildPublicCvLocaleAbsoluteUrl(origin, slug, "en");

  const name = isEn
    ? data.identity.fullNameEn || data.identity.fullNameAr || "Researcher"
    : data.identity.fullNameAr || data.identity.fullNameEn || "باحث";
  const displayName = formatCvDisplayName(
    name,
    data.identity.nameHonorific,
    locale
  );

  const sameAs = data.links
    ? [
        data.links.orcid,
        data.links.googleScholar,
        data.links.scopus,
        data.links.webOfScience,
        data.links.researchGate,
        data.links.linkedIn,
        data.links.personalWebsite,
        data.links.github,
        data.links.pubmed,
      ].filter((v): v is string => Boolean(v?.trim()))
    : [];

  const publicEmail = toPublicInstitutionalEmail(data.identity.email);

  const university = {
    "@type": "CollegeOrUniversity",
    name: isEn ? UNI_EN : UNI_AR,
    url: "https://uobasrah.edu.iq",
    alternateName: isEn ? UNI_AR : UNI_EN,
  };

  const scholarlyArticles = (data.activities.research ?? [])
    .filter((r) => Boolean(r.title?.trim()))
    .slice(0, 25)
    .map((r) => {
      const doiMatch = r.subtitle?.match(/10\.\d{4,9}\/[-._;()/:A-Z0-9]+/i);
      const article: Record<string, unknown> = {
        "@type": "ScholarlyArticle",
        name: r.title,
        author: { "@type": "Person", name: displayName, url },
      };
      if (r.year) article.datePublished = String(r.year);
      if (doiMatch) {
        article.identifier = doiMatch[0];
        article.sameAs = `https://doi.org/${doiMatch[0]}`;
      }
      const journal = splitDoi(r.subtitle).text;
      if (journal) article.isPartOf = { "@type": "Periodical", name: journal };
      return article;
    });

  const person: Record<string, unknown> = {
    "@type": "Person",
    name: displayName,
    alternateName: isEn
      ? data.identity.fullNameAr || undefined
      : data.identity.fullNameEn || undefined,
    jobTitle: data.identity.academicTitle || undefined,
    description: data.identity.bio || data.identity.headline || undefined,
    image: data.identity.avatarSrc
      ? data.identity.avatarSrc.startsWith("http")
        ? data.identity.avatarSrc
        : `${origin}${data.identity.avatarSrc}`
      : undefined,
    url,
    affiliation: data.identity.entity
      ? { "@type": "Organization", name: data.identity.entity }
      : university,
    worksFor: university,
    alumniOf: data.degrees.length
      ? data.degrees.map((d) => ({
          "@type": "CollegeOrUniversity",
          name: d.university,
        }))
      : undefined,
    knowsAbout: [
      data.identity.generalSpecialization,
      data.identity.specificSpecialization,
    ].filter(Boolean),
    sameAs: sameAs.length ? sameAs : undefined,
  };

  if (publicEmail) {
    person.email = publicEmail;
  }

  if (data.degrees.length) {
    person.hasCredential = data.degrees.map((d) => ({
      "@type": "EducationalOccupationalCredential",
      credentialCategory: d.degree,
      recognizedBy: {
        "@type": "Organization",
        name: d.university,
      },
      about: [d.majorGeneral, d.majorSpecific].filter(Boolean).join(" — ") || undefined,
    }));
  }

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "ProfilePage",
        "@id": `${url}#profilepage`,
        url,
        name: isEn
          ? `Academic profile — ${displayName}`
          : `الملف الأكاديمي — ${displayName}`,
        inLanguage: isEn ? "en" : "ar",
        isPartOf: {
          "@type": "WebSite",
          name: isEn ? PLATFORM_EN : PLATFORM_AR,
          url: origin,
        },
        mainEntity: { "@id": `${url}#person` },
        breadcrumb: {
          "@type": "BreadcrumbList",
          itemListElement: [
            {
              "@type": "ListItem",
              position: 1,
              name: isEn ? UNI_EN : UNI_AR,
              item: origin,
            },
            {
              "@type": "ListItem",
              position: 2,
              name: isEn ? "Researchers" : "دليل الباحثين",
              item: `${origin}/researchers`,
            },
            {
              "@type": "ListItem",
              position: 3,
              name: displayName,
              item: url,
            },
          ],
        },
      },
      {
        ...person,
        "@id": `${url}#person`,
      },
      university,
      ...scholarlyArticles,
      {
        "@type": "WebPage",
        url: urlAr,
        inLanguage: "ar",
        name: data.identity.fullNameAr || displayName,
      },
      {
        "@type": "WebPage",
        url: urlEn,
        inLanguage: "en",
        name: data.identity.fullNameEn || displayName,
      },
    ],
  };
}
