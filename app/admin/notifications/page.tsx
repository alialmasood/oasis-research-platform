import { NotificationCenter } from "@/components/notifications/NotificationCenter";

export default function AdminNotificationsPage() {
  return (
    <div className="max-w-5xl mx-auto w-full">
      <NotificationCenter variant="admin" />
    </div>
  );
}
