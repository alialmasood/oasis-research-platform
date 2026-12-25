import { requireAdminPage } from "@/lib/auth/pageGuards";
import { notFound } from "next/navigation";
import { getAdminFacultyDossier } from "@/lib/admin/facultyDossier";
import { getFacultyMemberById } from "@/lib/admin/facultyRepo";
import { FacultyProfileClient } from "./_components/FacultyProfileClient";

export default async function AdminFacultyProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdminPage();
  const { id } = await params;
  const member = await getFacultyMemberById(id);

  if (!member) {
    notFound();
  }

  const dossier = await getAdminFacultyDossier(id);

  return <FacultyProfileClient member={member} dossier={dossier} />;
}
