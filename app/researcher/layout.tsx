import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/middleware";
import { ResearcherLayoutClient } from "./_components/ResearcherLayoutClient";
import { getResearcherActivityCounts } from "@/lib/researcherActivityCounts";
import { prisma } from "@/lib/db";
import { resolvePublicUrl } from "@/lib/utils";
import {
  degreesIncludePhd,
  resolveCvNameHonorific,
} from "@/lib/cv/cvNameHonorific";
import { isCompleteTripleArabicName } from "@/lib/fullNameAr";

export default async function ResearcherLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();

  if (!user) {
    redirect("/login");
  }

  if (!user.roles.includes("RESEARCHER")) {
    redirect("/login");
  }

  const activityCounts = await getResearcherActivityCounts(user.id);
  const [profile, affiliation] = await Promise.all([
    prisma.researcherProfile.findUnique({
      where: { userId: user.id },
      select: { avatarUrl: true, avatarData: true },
    }),
    prisma.user.findUnique({
      where: { id: user.id },
      select: {
        entity: true,
        fullNameAr: true,
        fullNameEn: true,
        academicTitle: true,
        academicDegrees: { select: { degree: true } },
      },
    }),
  ]);

  const avatarUrl = profile?.avatarData
    ? `/api/avatar/${user.id}`
    : resolvePublicUrl(profile?.avatarUrl);

  const fullName =
    affiliation?.fullNameAr ||
    affiliation?.fullNameEn ||
    user.fullName;

  const hasPhd = degreesIncludePhd(
    (affiliation?.academicDegrees ?? []).map((d) => ({
      degree: String(d.degree),
    }))
  );
  const nameHonorific = resolveCvNameHonorific({
    academicTitle: affiliation?.academicTitle,
    hasPhd,
    locale: "ar",
  });

  const needsTripleNameCompletion = !isCompleteTripleArabicName(
    affiliation?.fullNameAr
  );
  const needsAvatarUpload = !(
    Boolean(profile?.avatarData) || Boolean(profile?.avatarUrl?.trim())
  );

  return (
    <ResearcherLayoutClient
      user={{
        ...user,
        fullName,
        nameHonorific,
        /** التشكيل/الكلية من الانتماء الأكاديمي (تسجيل الحساب) */
        entity: affiliation?.entity ?? null,
        avatarUrl,
      }}
      activityCounts={activityCounts}
      needsTripleNameCompletion={needsTripleNameCompletion}
      needsAvatarUpload={needsAvatarUpload}
    >
      {children}
    </ResearcherLayoutClient>
  );
}
