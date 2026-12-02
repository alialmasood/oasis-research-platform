import "dotenv/config";
import { prisma } from "../lib/db";
import { getPublicAcademicProfileBySlug } from "../lib/cv/publicAcademicProfile";
import {
  PERSONAL_SENSITIVE_PUBLICATION_ENABLED,
  resolveVisibility,
  sanitizeVisibilityUpdate,
} from "../lib/cv/visibilityPolicy";

async function main() {
  console.log(
    "PERSONAL_SENSITIVE_PUBLICATION_ENABLED",
    PERSONAL_SENSITIVE_PUBLICATION_ENABLED
  );

  const forced = sanitizeVisibilityUpdate({
    phoneConsent: true,
    dateOfBirthConsent: true,
  });
  console.log("consentSanitized", forced);
  if (forced.phoneConsent !== true || forced.dateOfBirthConsent !== true) {
    throw new Error("Expected consents to be accepted when policy enabled");
  }

  const u = await prisma.user.findFirst({
    where: {
      cvPublicEnabled: true,
      profileSlug: { not: null },
      role: "RESEARCHER",
      isActive: true,
    },
    select: {
      id: true,
      profileSlug: true,
      email: true,
      phone: true,
      dateOfBirth: true,
    },
  });

  if (!u?.profileSlug) {
    console.log("NO_PUBLIC_USER");
    return;
  }

  console.log("SLUG", u.profileSlug);

  await prisma.academicVisibilitySettings.upsert({
    where: { userId: u.id },
    update: {},
    create: {
      userId: u.id,
      sections: {},
      showAvatar: true,
      showInstitutionalEmail: true,
      phoneConsent: false,
      dateOfBirthConsent: false,
    },
  });

  const data = await getPublicAcademicProfileBySlug(u.profileSlug, "ar");
  if (!data) {
    console.log("NULL_PROFILE");
    return;
  }

  const json = JSON.stringify(data);
  const checks = {
    phoneNull: data.identity.phone === null,
    dobNull: data.personal.dateOfBirth === null,
    genderNull: data.personal.gender === null,
    empNull: data.identity.employeeNumber === null,
    addressNull: data.personal.address === null,
    noStudentNameKey: !json.includes("studentName"),
    emailOk:
      !data.identity.email ||
      data.identity.email.toLowerCase().endsWith("@uobasrah.edu.iq"),
    supervisionSample: data.activities.supervision.slice(0, 3).map((s) => s.title),
    researchCount: data.activities.research.length,
  };
  console.log(JSON.stringify(checks, null, 2));

  // إيقاف قسم الأبحاث يجب أن يفرّغها
  await prisma.academicVisibilitySettings.update({
    where: { userId: u.id },
    data: {
      sections: {
        ...resolveVisibility(null, true).sections,
        research: false,
      },
    },
  });
  const filtered = await getPublicAcademicProfileBySlug(u.profileSlug, "ar");
  console.log("researchOffCount", filtered?.activities.research.length ?? null);

  // استعادة الافتراضي
  await prisma.academicVisibilitySettings.update({
    where: { userId: u.id },
    data: { sections: resolveVisibility(null, true).sections },
  });

  const allPass =
    checks.phoneNull &&
    checks.dobNull &&
    checks.genderNull &&
    checks.empNull &&
    checks.addressNull &&
    checks.noStudentNameKey &&
    checks.emailOk &&
    (filtered?.activities.research.length ?? -1) === 0;

  console.log(allPass ? "PRIVACY_PASS" : "PRIVACY_FAIL");
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
