import { NotificationCenter } from "@/components/notifications/NotificationCenter";

export default async function ResearcherNotificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string }>;
}) {
  const params = await searchParams;
  return (
    <div className="p-4 md:p-6 lg:p-8 max-w-5xl mx-auto w-full">
      <NotificationCenter initialSection={params.section === "private" ? "private" : "all"} />
    </div>
  );
}
