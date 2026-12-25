import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/middleware";
import { ResearcherLayoutClient } from "./_components/ResearcherLayoutClient";
import { EMPTY_RESEARCHER_ACTIVITY_COUNTS } from "@/lib/researcherActivityCounts";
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

  // استعلام واحد خفيف للهيكل فقط — العدّادات والأخبار تُحمَّل من العميل بعد الرسم
  const shell = await prisma.user.findUnique({
    where: { id: user.id },
    select: {
      entity: true,
      department: true,
      departmentRelation: { select: { name: true } },
      fullNameAr: true,
      fullNameEn: true,
      academicTitle: true,
      academicDegrees: { select: { degree: true } },
      researcherProfile: {
        select: { avatarUrl: true, avatarData: true },
      },
    },
  });

  const profile = shell?.researcherProfile;
  const avatarUrl = profile?.avatarData
    ? `/api/avatar/${user.id}`
    : resolvePublicUrl(profile?.avatarUrl);

  const fullName =
    shell?.fullNameAr || shell?.fullNameEn || user.fullName;

  const hasPhd = degreesIncludePhd(
    (shell?.academicDegrees ?? []).map((d) => ({
      degree: String(d.degree),
    }))
  );
  const nameHonorific = resolveCvNameHonorific({
    academicTitle: shell?.academicTitle,
    hasPhd,
    locale: "ar",
  });

  const needsTripleNameCompletion = !isCompleteTripleArabicName(
    shell?.fullNameAr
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
        entity: shell?.entity ?? null,
        department:
          shell?.department?.trim() ||
          shell?.departmentRelation?.name?.trim() ||
          null,
        avatarUrl,
      }}
      activityCounts={EMPTY_RESEARCHER_ACTIVITY_COUNTS}
      needsTripleNameCompletion={needsTripleNameCompletion}
      needsAvatarUpload={needsAvatarUpload}
    >
      {children}
    </ResearcherLayoutClient>
  );
}
