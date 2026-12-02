"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/middleware";
import { ensureUserProfileSlug } from "@/lib/cv/slug";
import {
  ACADEMIC_SECTION_KEYS,
  PERSONAL_SENSITIVE_PUBLICATION_ENABLED,
  defaultSections,
  parseSections,
  resolveVisibility,
  sanitizeVisibilityUpdate,
  VisibilityValidationError,
  type SectionsRecord,
} from "@/lib/cv/visibilityPolicy";

export type VisibilitySettingsDTO = {
  cvPublicEnabled: boolean;
  profileSlug: string | null;
  institutionalEmail: string;
  sections: SectionsRecord;
  showAvatar: boolean;
  showInstitutionalEmail: boolean;
  phoneConsent: boolean;
  phoneConsentAt: string | null;
  phoneConsentRevokedAt: string | null;
  dateOfBirthConsent: boolean;
  dateOfBirthConsentAt: string | null;
  dateOfBirthConsentRevokedAt: string | null;
  /** هل سياسة الجامعة تسمح بنشر الهاتف/تاريخ الميلاد */
  sensitivePublicationEnabled: boolean;
};

export type SaveVisibilityResult =
  | { success: true; data: VisibilitySettingsDTO }
  | { success: false; error: string };

const sectionsShape = Object.fromEntries(
  ACADEMIC_SECTION_KEYS.map((k) => [k, z.boolean()])
) as Record<(typeof ACADEMIC_SECTION_KEYS)[number], z.ZodBoolean>;

const saveSchema = z
  .object({
    cvPublicEnabled: z.boolean(),
    sections: z.object(sectionsShape).strict(),
    showAvatar: z.boolean(),
    showInstitutionalEmail: z.boolean(),
    phoneConsent: z.boolean().optional(),
    dateOfBirthConsent: z.boolean().optional(),
  })
  .strict();

export type SaveVisibilityPayload = z.infer<typeof saveSchema>;

async function requireResearcherId(): Promise<string | null> {
  const session = await getSessionUser();
  if (!session) return null;
  if (!session.roles.includes("RESEARCHER")) return null;
  return session.id;
}

type SettingsRow = {
  sections: unknown;
  showAvatar: boolean;
  showInstitutionalEmail: boolean;
  phoneConsent: boolean;
  phoneConsentAt: Date | null;
  phoneConsentRevokedAt: Date | null;
  dateOfBirthConsent: boolean;
  dateOfBirthConsentAt: Date | null;
  dateOfBirthConsentRevokedAt: Date | null;
};

function toDto(
  user: { cvPublicEnabled: boolean; profileSlug: string | null; email: string },
  row: SettingsRow | null
): VisibilitySettingsDTO {
  const resolved = resolveVisibility(row, user.cvPublicEnabled);
  return {
    cvPublicEnabled: user.cvPublicEnabled,
    profileSlug: user.profileSlug,
    institutionalEmail: user.email,
    sections: resolved.sections,
    showAvatar: resolved.showAvatar,
    showInstitutionalEmail: resolved.showInstitutionalEmail,
    phoneConsent: resolved.phoneConsent,
    phoneConsentAt: row?.phoneConsentAt?.toISOString() ?? null,
    phoneConsentRevokedAt: row?.phoneConsentRevokedAt?.toISOString() ?? null,
    dateOfBirthConsent: resolved.dateOfBirthConsent,
    dateOfBirthConsentAt: row?.dateOfBirthConsentAt?.toISOString() ?? null,
    dateOfBirthConsentRevokedAt:
      row?.dateOfBirthConsentRevokedAt?.toISOString() ?? null,
    sensitivePublicationEnabled: PERSONAL_SENSITIVE_PUBLICATION_ENABLED,
  };
}

export async function getVisibilitySettingsForCurrentUser(): Promise<VisibilitySettingsDTO | null> {
  const userId = await requireResearcherId();
  if (!userId) return null;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { cvPublicEnabled: true, profileSlug: true, email: true },
  });
  if (!user) return null;

  const row = await prisma.academicVisibilitySettings.upsert({
    where: { userId },
    update: {},
    create: {
      userId,
      sections: defaultSections(),
      showAvatar: true,
      showInstitutionalEmail: true,
      phoneConsent: false,
      dateOfBirthConsent: false,
    },
  });

  return toDto(user, row as SettingsRow);
}

function revalidatePublicPaths(slug: string | null): void {
  if (slug) {
    revalidatePath(`/cv/${slug}`);
    revalidatePath(`/cv/${slug}/en`);
    revalidatePath(`/cv/${slug}/document`);
    revalidatePath(`/cv/${slug}/document/en`);
  }
  revalidatePath("/researchers");
  revalidatePath("/sitemap.xml");
}

export async function saveVisibilitySettings(
  payload: unknown
): Promise<SaveVisibilityResult> {
  const userId = await requireResearcherId();
  if (!userId) return { success: false, error: "غير مصرح لك بتنفيذ هذا الإجراء" };

  const parsed = saveSchema.safeParse(payload);
  if (!parsed.success) {
    return { success: false, error: "بيانات الإعدادات غير صالحة" };
  }

  let clean: ReturnType<typeof sanitizeVisibilityUpdate>;
  try {
    clean = sanitizeVisibilityUpdate(parsed.data);
  } catch (e) {
    if (e instanceof VisibilityValidationError) {
      return { success: false, error: e.message };
    }
    return { success: false, error: "بيانات الإعدادات غير صالحة" };
  }

  try {
    const existing = await prisma.academicVisibilitySettings.findUnique({
      where: { userId },
    });
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { cvPublicEnabled: true, profileSlug: true, email: true },
    });
    if (!user) return { success: false, error: "المستخدم غير موجود" };

    const now = new Date();
    const mergedSections: SectionsRecord = {
      ...parseSections(existing?.sections),
      ...(clean.sections ?? {}),
    };

    // الموافقات: لا تُفعَّل أبداً ما دامت السياسة غير مفعّلة
    const nextPhone = clean.phoneConsent === true;
    const prevPhone = existing?.phoneConsent === true;
    const nextDob = clean.dateOfBirthConsent === true;
    const prevDob = existing?.dateOfBirthConsent === true;

    const consentData: {
      phoneConsent: boolean;
      phoneConsentAt?: Date;
      phoneConsentRevokedAt?: Date | null;
      dateOfBirthConsent: boolean;
      dateOfBirthConsentAt?: Date;
      dateOfBirthConsentRevokedAt?: Date | null;
    } = {
      phoneConsent: nextPhone,
      dateOfBirthConsent: nextDob,
    };

    if (nextPhone && !prevPhone) {
      consentData.phoneConsentAt = now;
      consentData.phoneConsentRevokedAt = null;
    } else if (!nextPhone && prevPhone) {
      consentData.phoneConsentRevokedAt = now;
    }
    if (nextDob && !prevDob) {
      consentData.dateOfBirthConsentAt = now;
      consentData.dateOfBirthConsentRevokedAt = null;
    } else if (!nextDob && prevDob) {
      consentData.dateOfBirthConsentRevokedAt = now;
    }

    const enablingPublic = clean.cvPublicEnabled === true;
    let slug = user.profileSlug;
    if (enablingPublic) {
      slug = (await ensureUserProfileSlug(userId)) ?? slug;
    }

    const [updatedUser, row] = await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: { cvPublicEnabled: clean.cvPublicEnabled ?? user.cvPublicEnabled },
        select: { cvPublicEnabled: true, profileSlug: true, email: true },
      }),
      prisma.academicVisibilitySettings.upsert({
        where: { userId },
        update: {
          sections: mergedSections,
          showAvatar: clean.showAvatar ?? existing?.showAvatar ?? true,
          showInstitutionalEmail:
            clean.showInstitutionalEmail ?? existing?.showInstitutionalEmail ?? true,
          ...consentData,
        },
        create: {
          userId,
          sections: mergedSections,
          showAvatar: clean.showAvatar ?? true,
          showInstitutionalEmail: clean.showInstitutionalEmail ?? true,
          ...consentData,
        },
      }),
    ]);

    revalidatePublicPaths(updatedUser.profileSlug ?? slug);
    revalidatePath("/researcher/settings");

    return { success: true, data: toDto(updatedUser, row as SettingsRow) };
  } catch (error) {
    console.error("[saveVisibilitySettings]", error);
    return { success: false, error: "تعذّر حفظ الإعدادات. حاول مرة أخرى." };
  }
}
