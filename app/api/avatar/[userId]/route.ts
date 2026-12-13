import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/middleware";

/**
 * يعيد بيانات الصورة الشخصية من قاعدة البيانات
 * GET /api/avatar/[userId]
 *
 * عام فقط إذا كان الباحث منشوراً ونشطاً وسمح بنشر الصورة، أو لصاحب الجلسة نفسه.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  const { userId } = await params;
  if (!userId) {
    return NextResponse.json({ error: "معرف المستخدم مطلوب" }, { status: 400 });
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      isActive: true,
      cvPublicEnabled: true,
      academicVisibilitySettings: {
        select: { showAvatar: true },
      },
      researcherProfile: {
        select: { avatarData: true, avatarMimeType: true },
      },
    },
  });

  if (!user?.researcherProfile?.avatarData) {
    return new NextResponse(null, { status: 404 });
  }

  const showAvatar = user.academicVisibilitySettings?.showAvatar ?? true;
  const isPublicAvatar =
    user.isActive && user.cvPublicEnabled && showAvatar === true;

  if (!isPublicAvatar) {
    const session = await getSessionUser();
    const isOwner = session?.id === user.id;
    const isAdmin = session?.roles.includes("ADMIN") ?? false;
    if (!isOwner && !isAdmin) {
      return new NextResponse(null, { status: 404 });
    }
  }

  const mimeType = user.researcherProfile.avatarMimeType ?? "image/jpeg";
  const buffer = Buffer.from(user.researcherProfile.avatarData);

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type": mimeType,
      "Cache-Control": isPublicAvatar
        ? "public, max-age=60, s-maxage=60, stale-while-revalidate=30"
        : "private, no-store",
    },
  });
}
