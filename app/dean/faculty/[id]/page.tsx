import { requireDeanPage } from "@/lib/auth/pageGuards";
import { notFound } from "next/navigation";
import { getAdminFacultyDossier } from "@/lib/admin/facultyDossier";
import { getFacultyMemberById } from "@/lib/admin/facultyRepo";
import { FacultyProfileClient } from "@/app/admin/faculty/[id]/_components/FacultyProfileClient";

export default async function DeanFacultyProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const manager = await requireDeanPage();
  const { id } = await params;
  const member = await getFacultyMemberById(id, manager.entity);

  if (!member) {
    notFound();
  }

  const dossier = await getAdminFacultyDossier(id);

  return (
    <FacultyProfileClient
      member={member}
      dossier={dossier}
      portalBase="/dean"
      readOnly
    />
  );
}
