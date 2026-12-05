"use server";

import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/middleware";
import {
  createDashboardAd,
  createNewsTickerItem,
  deleteDashboardAd,
  deleteNewsTickerItem,
  updateDashboardAd,
  updateNewsTickerItem,
} from "@/lib/announcements/repo";

async function requireAdmin() {
  const user = await getSessionUser();
  if (!user || !user.roles.includes("ADMIN")) {
    return null;
  }
  return user;
}

function revalidateAnnouncementPaths() {
  revalidatePath("/admin/announcements");
  revalidatePath("/researcher/dashboard");
  revalidatePath("/researcher");
}

export async function createNewsAction(formData: FormData) {
  const user = await requireAdmin();
  if (!user) return { error: "غير مصرح" };
  try {
    const item = await createNewsTickerItem({
      title: String(formData.get("title") ?? ""),
      linkUrl: String(formData.get("linkUrl") ?? "") || null,
      priority: Number(formData.get("priority") ?? 0) || 0,
      isActive: formData.get("isActive") !== "false",
      createdBy: user.id,
    });
    revalidateAnnouncementPaths();
    return { ok: true as const, item };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "فشل الحفظ" };
  }
}

export async function updateNewsAction(formData: FormData) {
  const user = await requireAdmin();
  if (!user) return { error: "غير مصرح" };
  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "معرّف غير صالح" };
  try {
    const item = await updateNewsTickerItem(id, {
      title: String(formData.get("title") ?? ""),
      linkUrl: String(formData.get("linkUrl") ?? "") || null,
      priority: Number(formData.get("priority") ?? 0) || 0,
      isActive: formData.get("isActive") !== "false",
    });
    revalidateAnnouncementPaths();
    return { ok: true as const, item };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "فشل التحديث" };
  }
}

export async function deleteNewsAction(id: string) {
  const user = await requireAdmin();
  if (!user) return { error: "غير مصرح" };
  try {
    await deleteNewsTickerItem(id);
    revalidateAnnouncementPaths();
    return { ok: true as const };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "فشل الحذف" };
  }
}

export async function createAdAction(formData: FormData) {
  const user = await requireAdmin();
  if (!user) return { error: "غير مصرح" };
  const file = formData.get("image");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "الصورة مطلوبة" };
  }
  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const item = await createDashboardAd({
      title: String(formData.get("title") ?? ""),
      summary: String(formData.get("summary") ?? ""),
      linkUrl: String(formData.get("linkUrl") ?? "") || null,
      priority: Number(formData.get("priority") ?? 0) || 0,
      isActive: formData.get("isActive") !== "false",
      imageBuffer: buffer,
      createdBy: user.id,
    });
    revalidateAnnouncementPaths();
    return { ok: true as const, item };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "فشل الحفظ" };
  }
}

export async function updateAdAction(formData: FormData) {
  const user = await requireAdmin();
  if (!user) return { error: "غير مصرح" };
  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "معرّف غير صالح" };
  const file = formData.get("image");
  let imageBuffer: Buffer | undefined;
  if (file instanceof File && file.size > 0) {
    imageBuffer = Buffer.from(await file.arrayBuffer());
  }
  try {
    const item = await updateDashboardAd(id, {
      title: String(formData.get("title") ?? ""),
      summary: String(formData.get("summary") ?? ""),
      linkUrl: String(formData.get("linkUrl") ?? "") || null,
      priority: Number(formData.get("priority") ?? 0) || 0,
      isActive: formData.get("isActive") !== "false",
      imageBuffer,
    });
    revalidateAnnouncementPaths();
    return { ok: true as const, item };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "فشل التحديث" };
  }
}

export async function deleteAdAction(id: string) {
  const user = await requireAdmin();
  if (!user) return { error: "غير مصرح" };
  try {
    await deleteDashboardAd(id);
    revalidateAnnouncementPaths();
    return { ok: true as const };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "فشل الحذف" };
  }
}
