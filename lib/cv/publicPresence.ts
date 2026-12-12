import { cache } from "react";
import { prisma } from "@/lib/db";
import { formatNumber } from "@/lib/utils";

/** باحثون فعليون: حساب باحث نشط وليس حساب إدارة */
const REGISTERED_WHERE = {
  role: "RESEARCHER" as const,
  isActive: true,
  NOT: {
    userRoles: {
      some: { role: { name: "ADMIN" } },
    },
  },
};

export type PublicResearchPresence = {
  registeredCount: number;
  publicProfileCount: number;
};

export const getPublicResearchPresence = cache(async (): Promise<PublicResearchPresence> => {
  const [registeredCount, publicProfileCount] = await Promise.all([
    prisma.user.count({ where: REGISTERED_WHERE }),
    prisma.user.count({
      where: {
        ...REGISTERED_WHERE,
        cvPublicEnabled: true,
        profileSlug: { not: null },
      },
    }),
  ]);

  return { registeredCount, publicProfileCount };
});

export function publicPresenceDescription(presence: PublicResearchPresence): string {
  const registered = formatNumber(presence.registeredCount);
  const published = formatNumber(presence.publicProfileCount);
  return `واحة الباحث — منصة جامعة البصرة. سجّل فيها ${registered} باحثاً فعلياً، ويتاح ${published} ملفاً أكاديمياً عاماً للبحث على الإنترنت.`;
}
