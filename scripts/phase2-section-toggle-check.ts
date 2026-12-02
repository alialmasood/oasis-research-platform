import "dotenv/config";
import { prisma } from "../lib/db";
import { getPublicAcademicProfileBySlug } from "../lib/cv/publicAcademicProfile";
import { defaultSections } from "../lib/cv/visibilityPolicy";

async function main() {
  const u = await prisma.user.findFirst({
    where: {
      cvPublicEnabled: true,
      profileSlug: { not: null },
      role: "RESEARCHER",
      isActive: true,
      OR: [
        { research: { some: {} } },
        { seminars: { some: {} } },
        { courses: { some: {} } },
        { workshops: { some: {} } },
        { positions: { some: {} } },
        { academicDegrees: { some: {} } },
      ],
    },
    select: {
      id: true,
      profileSlug: true,
      _count: {
        select: {
          research: true,
          seminars: true,
          courses: true,
          workshops: true,
          positions: true,
          academicDegrees: true,
        },
      },
    },
  });

  if (!u?.profileSlug) {
    console.log("NO_USER_WITH_CONTENT");
    return;
  }

  console.log("user", u.profileSlug, u._count);

  const sectionsOn = defaultSections();
  await prisma.academicVisibilitySettings.upsert({
    where: { userId: u.id },
    update: { sections: sectionsOn, showAvatar: true, showInstitutionalEmail: true },
    create: {
      userId: u.id,
      sections: sectionsOn,
      showAvatar: true,
      showInstitutionalEmail: true,
    },
  });

  const on = await getPublicAcademicProfileBySlug(u.profileSlug, "ar");
  const pickKey = (["research", "seminars", "courses", "workshops", "positions"] as const).find(
    (k) => (on?.activities[k].length ?? 0) > 0
  );
  const degreesOn = on?.degrees.length ?? 0;
  console.log("pickKey", pickKey, "degreesOn", degreesOn);

  const sectionsOff = {
    ...sectionsOn,
    research: false,
    seminars: false,
    courses: false,
    workshops: false,
    positions: false,
    academicCv: false,
  };
  await prisma.academicVisibilitySettings.update({
    where: { userId: u.id },
    data: { sections: sectionsOff },
  });
  const off = await getPublicAcademicProfileBySlug(u.profileSlug, "ar");
  console.log("activitiesOff", {
    research: off?.activities.research.length,
    seminars: off?.activities.seminars.length,
    degrees: off?.degrees.length,
  });

  await prisma.user.update({
    where: { id: u.id },
    data: { cvPublicEnabled: false },
  });
  const disabled = await getPublicAcademicProfileBySlug(u.profileSlug, "ar");
  console.log("masterOff", disabled === null);

  await prisma.user.update({
    where: { id: u.id },
    data: { cvPublicEnabled: true },
  });
  await prisma.academicVisibilitySettings.update({
    where: { userId: u.id },
    data: { sections: sectionsOn },
  });

  const restored = await getPublicAcademicProfileBySlug(u.profileSlug, "ar");
  console.log("restoredDegrees", restored?.degrees.length);

  const pass =
    (degreesOn > 0 || Boolean(pickKey)) &&
    (off?.activities.research.length ?? -1) === 0 &&
    (off?.activities.seminars.length ?? -1) === 0 &&
    (off?.degrees.length ?? -1) === 0 &&
    disabled === null &&
    ((restored?.degrees.length ?? 0) === degreesOn ||
      (pickKey ? (restored?.activities[pickKey].length ?? 0) > 0 : true));

  console.log(pass ? "SECTION_TOGGLE_PASS" : "SECTION_TOGGLE_FAIL");
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
