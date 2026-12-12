import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { OasisLoginExperience } from "@/components/auth/OasisLoginExperience";
import { AppleEntryHandoff } from "@/components/push/AppleEntryHandoff";
import { resolvePostLoginPath } from "@/lib/auth/postLoginRedirect";
import { getSessionUser } from "@/lib/middleware";
import { getSiteOrigin } from "@/lib/cv/siteUrl";
import {
  getPublicResearchPresence,
  publicPresenceDescription,
} from "@/lib/cv/publicPresence";
import { formatNumber } from "@/lib/utils";

/**
 * الجذر هو بوابة الدخول للـ PWA (start_url=/).
 * إن وُجدت جلسة صالحة نعيد التوجيه للوحة المناسبة — إغلاق المنصة ≠ تسجيل خروج.
 */
export async function generateMetadata(): Promise<Metadata> {
  const presence = await getPublicResearchPresence();
  const origin = getSiteOrigin();
  const description = publicPresenceDescription(presence);
  const title = "واحة الباحث | منصة البحث العلمي - جامعة البصرة";

  return {
    title: { absolute: title },
    description,
    alternates: { canonical: origin },
    openGraph: {
      title,
      description,
      url: origin,
      type: "website",
      locale: "ar_IQ",
      siteName: "واحة الباحث",
    },
  };
}

export default async function HomePage() {
  const user = await getSessionUser();
  if (user) {
    redirect(resolvePostLoginPath(user.roles));
  }

  const presence = await getPublicResearchPresence();
  const origin = getSiteOrigin();
  const description = publicPresenceDescription(presence);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "واحة الباحث",
    alternateName: ["Oasis Research Platform", "منصة البحث العلمي لجامعة البصرة"],
    url: origin,
    description,
    inLanguage: ["ar", "en"],
    publisher: {
      "@type": "CollegeOrUniversity",
      name: "جامعة البصرة",
      url: "https://uobasrah.edu.iq",
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <AppleEntryHandoff>
        <OasisLoginExperience
          presenceNote={`سجّل في واحة الباحث ${formatNumber(presence.registeredCount)} باحثاً فعلياً من جامعة البصرة، ويتاح ${formatNumber(presence.publicProfileCount)} ملفاً أكاديمياً عاماً للبحث.`}
        />
      </AppleEntryHandoff>
    </>
  );
}
