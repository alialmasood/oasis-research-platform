import { requireAdminPage } from "@/lib/auth/pageGuards";
import { ManageNotificationsClient } from "./ManageNotificationsClient";

export default async function AdminNotificationsManagePage() {
  await requireAdminPage();
  return <ManageNotificationsClient />;
}
