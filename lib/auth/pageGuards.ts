import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/middleware";
import { getSuperAdminSession } from "@/lib/superAdminAuth";
import { loadEntityManagerSession, type EntityManagerSession } from "@/lib/auth/entityManager";

/**
 * يجب استدعاؤها داخل كل page.tsx يجلب بيانات إدارية.
 * فحص layout.tsx وحده لا يكفي: في التنقل الجزئي (طلبات RSC) يستطيع العميل
 * طلب الصفحة دون أن يُنفَّذ الـ layout، فتُعاد البيانات بلا تحقق من الدور.
 */
export async function requireAdminPage(): Promise<void> {
  const user = await getSessionUser();
  if (!user?.roles.includes("ADMIN")) redirect("/login");
}

export async function requireSuperAdminPage(): Promise<void> {
  if (!(await getSuperAdminSession())) redirect("/super-admin/login");
}

export async function requireDeanPage(): Promise<EntityManagerSession> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const manager = await loadEntityManagerSession(user.id);
  if (!manager) redirect("/login");
  return manager;
}
