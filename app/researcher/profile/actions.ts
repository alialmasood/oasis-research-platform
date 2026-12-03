"use server";

import { getSessionUser } from "@/lib/middleware";
import { prisma } from "@/lib/db";
import {
  degreesIncludePhd,
  resolveCvNameHonorific,
} from "@/lib/cv/cvNameHonorific";
import {
  AVATAR_UPLOAD_MAX_BYTES,
  compressAvatarToWebp,
  isAllowedAvatarMime,
} from "@/lib/avatarImage";

const CV_GENDER_LABELS: Record<string, string> = {
  MALE: "ذكر",
  FEMALE: "أنثى",
  OTHER: "آخر",
};

export type ProfileData = {
  user: {
    id: string;
    fullNameAr: string | null;
    fullNameEn: string | null;
    email: string;
    phone: string | null;
    academicTitle: string | null;
    /** اللقب المعرّف (+ الدكتور عند الدكتوراه) للعرض */
    nameHonorific: string | null;
    entity: string | null;
    department: string | null;
    generalSpecialization: string | null;
    specificSpecialization: string | null;
    employeeNumber: string | null;
    appointmentYear: number | null;
  };
  /** لبناء اللقب بعد تعديل البيانات في الواجهة */
  hasPhd: boolean;
  profile: {
    avatarUrl: string | null;
  };
  /** الجنس وتاريخ الميلاد من صفحة السيرة الذاتية (المعلومات الشخصية) — للعرض فقط */
  cvPersonal: {
    gender: string | null;
    dateOfBirth: Date | null;
  };
};

export async function getProfile(): Promise<ProfileData | null> {
  const session = await getSessionUser();
  if (!session) return null;

  const user = await prisma.user.findUnique({
    where: { id: session.id },
    select: {
      id: true,
      fullNameAr: true,
      fullNameEn: true,
      email: true,
      phone: true,
      academicTitle: true,
      entity: true,
      department: true,
      generalSpecialization: true,
      specificSpecialization: true,
      employeeNumber: true,
      appointmentYear: true,
      academicDegrees: { select: { degree: true } },
    },
  });

  if (!user) return null;

  const hasPhd = degreesIncludePhd(
    user.academicDegrees.map((d) => ({ degree: String(d.degree) }))
  );
  const nameHonorific = resolveCvNameHonorific({
    academicTitle: user.academicTitle,
    hasPhd,
    locale: "ar",
  });

  let profile = await prisma.researcherProfile.findUnique({
    where: { userId: user.id },
    select: { avatarUrl: true, avatarData: true },
  });

  if (!profile) {
    await prisma.researcherProfile.create({
      data: { userId: user.id },
    });
    profile = { avatarUrl: null, avatarData: null };
  }

  // إرجاع URL الصورة: من DB عبر API أو من الملفات (للتوافق مع الطريقة القديمة)
  const avatarUrl: string | null =
    profile.avatarData != null
      ? `/api/avatar/${user.id}`
      : profile.avatarUrl;

  const profileCv = await prisma.profileCV.findUnique({
    where: { userId: user.id },
    select: { gender: true, dateOfBirth: true },
  });

  const cvPersonal = {
    gender: profileCv?.gender
      ? (CV_GENDER_LABELS[profileCv.gender] ?? profileCv.gender)
      : null,
    dateOfBirth: profileCv?.dateOfBirth ?? null,
  };

  return {
    user: {
      id: user.id,
      fullNameAr: user.fullNameAr,
      fullNameEn: user.fullNameEn,
      email: user.email,
      phone: user.phone,
      academicTitle: user.academicTitle,
      nameHonorific,
      entity: user.entity,
      department: user.department,
      generalSpecialization: user.generalSpecialization,
      specificSpecialization: user.specificSpecialization,
      employeeNumber: user.employeeNumber,
      appointmentYear: user.appointmentYear,
    },
    hasPhd,
    profile: { avatarUrl },
    cvPersonal,
  };
}

export async function uploadAvatar(formData: FormData): Promise<{ error?: string; url?: string }> {
  const session = await getSessionUser();
  if (!session) return { error: "غير مصرح" };

  const file = formData.get("avatar") as File | null;
  if (!file || !(file instanceof File)) return { error: "لم يتم اختيار ملف" };

  if (!isAllowedAvatarMime(file.type)) {
    return { error: "نوع الملف غير مدعوم. استخدم JPG أو PNG أو WebP" };
  }
  if (file.size > AVATAR_UPLOAD_MAX_BYTES) {
    return { error: "حجم الصورة يجب أن يكون أقل من 1 ميجابايت" };
  }

  try {
    const bytes = await file.arrayBuffer();
    const input = Buffer.from(bytes);
    const { buffer, mimeType } = await compressAvatarToWebp(input);
    // Prisma Bytes يتوقع Uint8Array وليس Buffer العام في بعض إصدارات الأنواع
    const avatarData = Uint8Array.from(buffer);

    await prisma.researcherProfile.upsert({
      where: { userId: session.id },
      create: {
        userId: session.id,
        avatarData,
        avatarMimeType: mimeType,
        avatarUrl: null,
      },
      update: {
        avatarData,
        avatarMimeType: mimeType,
        avatarUrl: null,
      },
    });

    return { url: `/api/avatar/${session.id}` };
  } catch (error) {
    console.error("uploadAvatar compress failed:", error);
    return { error: "تعذّر معالجة الصورة. جرّب صورة أوضح بحجم أقل من 1 ميجابايت." };
  }
}

export async function removeAvatar(): Promise<{ error?: string }> {
  const session = await getSessionUser();
  if (!session) return { error: "غير مصرح" };

  await prisma.researcherProfile.updateMany({
    where: { userId: session.id },
    data: { avatarUrl: null, avatarData: null, avatarMimeType: null },
  });

  return {};
}

export type AcademicAffiliationForm = {
  entity: string;
  department: string;
  generalSpecialization: string;
  specificSpecialization: string;
};

export async function updateAcademicAffiliation(
  data: AcademicAffiliationForm
): Promise<{ error?: string }> {
  const session = await getSessionUser();
  if (!session) return { error: "غير مصرح" };

  // الجامعة لا تتغير — نحدّث القسم والكلية/التشكيل والتخصصات فقط
  await prisma.user.update({
    where: { id: session.id },
    data: {
      entity: data.entity || null,
      department: data.department && data.department !== "لا توجد أقسام" ? data.department : null,
      generalSpecialization: data.generalSpecialization || null,
      specificSpecialization: data.specificSpecialization || null,
    },
  });

  return {};
}

export type BasicInfoForm = {
  fullNameAr: string;
  fullNameEn: string;
  academicTitle: string;
  phone: string;
  employeeNumber: string;
  appointmentYear: string;
};

export async function updateBasicInfo(
  data: BasicInfoForm
): Promise<{ error?: string }> {
  const session = await getSessionUser();
  if (!session) return { error: "غير مصرح" };

  const fullNameAr = data.fullNameAr?.trim() ?? "";
  const fullNameEn = data.fullNameEn?.trim() ?? "";

  if (!fullNameAr) {
    return { error: "الاسم الثلاثي بالعربية مطلوب" };
  }
  if (!fullNameEn) {
    return { error: "الاسم الثلاثي بالإنجليزية مطلوب" };
  }
  if (fullNameAr.length > 120 || fullNameEn.length > 120) {
    return { error: "الاسم طويل جداً (الحد الأقصى 120 حرفاً)" };
  }

  const appointmentYear = data.appointmentYear
    ? parseInt(data.appointmentYear, 10)
    : null;
  if (data.appointmentYear && (isNaN(appointmentYear!) || appointmentYear! < 1900 || appointmentYear! > 2100)) {
    return { error: "سنة التعيين غير صالحة" };
  }

  // البريد والجنس وتاريخ الميلاد لا يُحدّثان من هنا — الجنس وتاريخ الميلاد من صفحة السيرة الذاتية
  await prisma.user.update({
    where: { id: session.id },
    data: {
      fullNameAr,
      fullNameEn,
      academicTitle: data.academicTitle || null,
      phone: data.phone || null,
      employeeNumber: data.employeeNumber || null,
      appointmentYear,
    },
  });

  return {};
}
