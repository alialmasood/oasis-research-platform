import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/middleware";
import { loadEntityManagerSession } from "@/lib/auth/entityManager";
import { prisma } from "@/lib/db";
import { resolvePublicUrl } from "@/lib/utils";
import { DeanLayoutClient } from "./_components/DeanLayoutClient";

export default async function DeanLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();

  if (!user) {
    redirect("/login");
  }

  const manager = await loadEntityManagerSession(user.id);
  if (!manager) {
    redirect("/login");
  }

  const profile = await prisma.researcherProfile.findUnique({
    where: { userId: user.id },
    select: { avatarUrl: true, avatarData: true },
  });

  const avatarUrl = profile?.avatarData
    ? `/api/avatar/${user.id}`
    : resolvePublicUrl(profile?.avatarUrl);

  return (
    <DeanLayoutClient
      user={{
        fullName: manager.fullName,
        avatarUrl,
        title: manager.title,
        entity: manager.entity,
      }}
    >
      {children}
    </DeanLayoutClient>
  );
}
