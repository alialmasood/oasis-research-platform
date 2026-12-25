import { requireDeanPage } from "@/lib/auth/pageGuards";
import { getFacultyPageData } from "@/lib/admin/facultyRepo";
import { parseFacultyListFilters } from "@/lib/admin/facultyListUrl";
import { FacultyPageClient } from "@/app/admin/faculty/_components/FacultyPageClient";

export default async function DeanFacultyPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const manager = await requireDeanPage();
  const params = await searchParams;
  const filters = parseFacultyListFilters(params);
  const data = await getFacultyPageData(filters, manager.entity);

  return (
    <FacultyPageClient
      data={data}
      portalBase="/dean"
      readOnly
      lockEntity
    />
  );
}
