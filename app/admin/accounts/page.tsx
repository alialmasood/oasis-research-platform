import { requireAdminPage } from "@/lib/auth/pageGuards";
import { listEntityAccounts } from "@/lib/admin/entityAccounts";
import { AccountsPageClient } from "./_components/AccountsPageClient";

export default async function AdminAccountsPage() {
  await requireAdminPage();
  const rows = await listEntityAccounts();
  return <AccountsPageClient initialRows={rows} />;
}
