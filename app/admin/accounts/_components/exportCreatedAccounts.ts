import {
  createdAccountsExcelRows,
  type CreatedEntityAccount,
} from "@/lib/admin/entityAccountsShared";

export async function exportCreatedAccountsExcel(accounts: CreatedEntityAccount[]) {
  const XLSX = await import("xlsx");
  const worksheet = XLSX.utils.json_to_sheet(createdAccountsExcelRows(accounts));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "حسابات التشكيلات");
  XLSX.writeFile(workbook, "حسابات-التشكيلات.xlsx");
}
