import { requireDeanPage } from "@/lib/auth/pageGuards";
import { NotificationCenter } from "@/components/notifications/NotificationCenter";

export default async function DeanNotificationsPage() {
  await requireDeanPage();
  return (
    <div className="max-w-5xl mx-auto w-full">
      <NotificationCenter variant="admin" />
    </div>
  );
}
