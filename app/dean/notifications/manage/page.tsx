import { requireDeanPage } from "@/lib/auth/pageGuards";
import { ManageNotificationsClient } from "@/app/admin/notifications/manage/ManageNotificationsClient";

export default async function DeanNotificationsManagePage() {
  const manager = await requireDeanPage();
  return <ManageNotificationsClient lockedEntity={manager.entity} />;
}
