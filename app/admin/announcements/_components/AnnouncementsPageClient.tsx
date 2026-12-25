"use client";

import { confirmDialog } from "@/components/ui/feedback";
import { useMemo, useState, useTransition } from "react";
import { Megaphone, ImageIcon, Pencil, Trash2, Plus, Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import type { DashboardAdDto, NewsTickerDto } from "@/lib/announcements/repo";
import {
  createAdAction,
  createNewsAction,
  deleteAdAction,
  deleteNewsAction,
  updateAdAction,
  updateNewsAction,
} from "../actions";

type Props = {
  initialNews: NewsTickerDto[];
  initialAds: DashboardAdDto[];
};

const emptyNews = {
  title: "",
  linkUrl: "",
  priority: "0",
  isActive: true,
};

const emptyAd = {
  title: "",
  summary: "",
  linkUrl: "",
  priority: "0",
  isActive: true,
};

export function AnnouncementsPageClient({ initialNews, initialAds }: Props) {
  const [news, setNews] = useState(initialNews);
  const [ads, setAds] = useState(initialAds);
  const [newsForm, setNewsForm] = useState(emptyNews);
  const [editingNewsId, setEditingNewsId] = useState<string | null>(null);
  const [adForm, setAdForm] = useState(emptyAd);
  const [editingAdId, setEditingAdId] = useState<string | null>(null);
  const [adImage, setAdImage] = useState<File | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const sortedNews = useMemo(
    () =>
      [...news].sort(
        (a, b) => b.priority - a.priority || b.createdAt.localeCompare(a.createdAt)
      ),
    [news]
  );
  const sortedAds = useMemo(
    () =>
      [...ads].sort(
        (a, b) => b.priority - a.priority || b.createdAt.localeCompare(a.createdAt)
      ),
    [ads]
  );

  const resetNewsForm = () => {
    setNewsForm(emptyNews);
    setEditingNewsId(null);
  };

  const resetAdForm = () => {
    setAdForm(emptyAd);
    setEditingAdId(null);
    setAdImage(null);
  };

  const submitNews = () => {
    const fd = new FormData();
    if (editingNewsId) fd.set("id", editingNewsId);
    fd.set("title", newsForm.title);
    fd.set("linkUrl", newsForm.linkUrl);
    fd.set("priority", newsForm.priority);
    fd.set("isActive", newsForm.isActive ? "true" : "false");

    startTransition(async () => {
      const res = editingNewsId
        ? await updateNewsAction(fd)
        : await createNewsAction(fd);
      if ("error" in res && res.error) {
        setMessage(res.error);
        return;
      }
      if ("item" in res && res.item) {
        setNews((prev) => {
          const rest = prev.filter((n) => n.id !== res.item!.id);
          return [res.item!, ...rest];
        });
        resetNewsForm();
        setMessage(editingNewsId ? "تم تحديث الخبر." : "تم إضافة الخبر.");
      }
    });
  };

  const submitAd = () => {
    const fd = new FormData();
    if (editingAdId) fd.set("id", editingAdId);
    fd.set("title", adForm.title);
    fd.set("summary", adForm.summary);
    fd.set("linkUrl", adForm.linkUrl);
    fd.set("priority", adForm.priority);
    fd.set("isActive", adForm.isActive ? "true" : "false");
    if (adImage) fd.set("image", adImage);

    startTransition(async () => {
      const res = editingAdId ? await updateAdAction(fd) : await createAdAction(fd);
      if ("error" in res && res.error) {
        setMessage(res.error);
        return;
      }
      if ("item" in res && res.item) {
        setAds((prev) => {
          const rest = prev.filter((a) => a.id !== res.item!.id);
          return [res.item!, ...rest];
        });
        resetAdForm();
        setMessage(editingAdId ? "تم تحديث الإعلان." : "تم إضافة الإعلان.");
      }
    });
  };

  return (
    <div className="space-y-8" dir="rtl">
      <div>
        <h1 className="text-lg md:text-2xl font-bold text-navy">إدارة الإعلانات</h1>
        <p className="mt-1 text-sm text-slate-500">
          إدارة الشريط الإخباري وإعلانات لوحة تحكم الباحث
        </p>
      </div>

      {message ? (
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
          {message}
        </div>
      ) : null}

      {/* قسم الشريط الإخباري */}
      <section className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="flex items-center gap-2 border-b border-slate-100 bg-gradient-to-l from-[#0b3a6e]/10 to-white px-4 py-3">
          <Megaphone className="h-4 w-4 text-[#1556a0]" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              إعلانات الشريط الإخباري
            </h2>
            <p className="text-xs text-slate-500">
              تظهر أعلى صفحات الباحث بعد الحفظ مباشرة
            </p>
          </div>
        </div>

        <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <form
            className="space-y-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3"
            onSubmit={(e) => {
              e.preventDefault();
              submitNews();
            }}
          >
            <p className="text-xs font-semibold text-slate-700">
              {editingNewsId ? "تعديل خبر" : "إضافة خبر جديد"}
            </p>
            <div className="space-y-1.5">
              <Label htmlFor="news-title">نص الخبر</Label>
              <Input
                id="news-title"
                value={newsForm.title}
                onChange={(e) =>
                  setNewsForm((s) => ({ ...s, title: e.target.value }))
                }
                placeholder="مثال: إطلاق منصة واحة الباحث…"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="news-link">رابط (اختياري)</Label>
              <Input
                id="news-link"
                dir="ltr"
                value={newsForm.linkUrl}
                onChange={(e) =>
                  setNewsForm((s) => ({ ...s, linkUrl: e.target.value }))
                }
                placeholder="https://…"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <Label htmlFor="news-priority">الأولوية</Label>
                <Input
                  id="news-priority"
                  type="number"
                  value={newsForm.priority}
                  onChange={(e) =>
                    setNewsForm((s) => ({ ...s, priority: e.target.value }))
                  }
                />
              </div>
              <label className="flex items-end gap-2 pb-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={newsForm.isActive}
                  onChange={(e) =>
                    setNewsForm((s) => ({ ...s, isActive: e.target.checked }))
                  }
                />
                نشط
              </label>
            </div>
            <div className="flex gap-2">
              <Button type="submit" disabled={pending} className="gap-1.5">
                <Plus className="h-3.5 w-3.5" />
                {editingNewsId ? "حفظ التعديل" : "إضافة"}
              </Button>
              {editingNewsId ? (
                <Button type="button" variant="outline" onClick={resetNewsForm}>
                  إلغاء
                </Button>
              ) : null}
            </div>
          </form>

          <div className="space-y-2">
            {sortedNews.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">
                لا توجد أخبار بعد.
              </p>
            ) : (
              sortedNews.map((item) => (
                <article
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-white p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900">
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        أولوية {item.priority}
                        {item.isActive ? " · نشط" : " · متوقف"}
                      </p>
                      {item.linkUrl ? (
                        <a
                          href={item.linkUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-blue-700 mt-1"
                          dir="ltr"
                        >
                          <Link2 className="h-3 w-3" />
                          {item.linkUrl}
                        </a>
                      ) : null}
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8"
                        onClick={() => {
                          setEditingNewsId(item.id);
                          setNewsForm({
                            title: item.title,
                            linkUrl: item.linkUrl ?? "",
                            priority: String(item.priority),
                            isActive: item.isActive,
                          });
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-red-600"
                        disabled={pending}
                        onClick={async () => {
                          if (!(await confirmDialog("حذف هذا الخبر؟"))) return;
                          startTransition(async () => {
                            const res = await deleteNewsAction(item.id);
                            if ("error" in res && res.error) {
                              setMessage(res.error);
                              return;
                            }
                            setNews((prev) =>
                              prev.filter((n) => n.id !== item.id)
                            );
                            if (editingNewsId === item.id) resetNewsForm();
                            setMessage("تم حذف الخبر.");
                          });
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </article>
              ))
            )}
          </div>
        </div>
      </section>

      {/* قسم إعلانات اللوحة */}
      <section className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="flex items-center gap-2 border-b border-slate-100 bg-gradient-to-l from-orange-50 to-white px-4 py-3">
          <ImageIcon className="h-4 w-4 text-orange-700" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              إدارة إعلانات لوحة التحكم
            </h2>
            <p className="text-xs text-slate-500">
              تظهر في بطاقة الإعلانات على هاتف الباحث (الصورة تُضغط تلقائياً إلى
              WebP)
            </p>
          </div>
        </div>

        <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <form
            className="space-y-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3"
            onSubmit={(e) => {
              e.preventDefault();
              submitAd();
            }}
          >
            <p className="text-xs font-semibold text-slate-700">
              {editingAdId ? "تعديل إعلان" : "إنشاء إعلان جديد"}
            </p>
            <div className="space-y-1.5">
              <Label htmlFor="ad-title">العنوان</Label>
              <Input
                id="ad-title"
                value={adForm.title}
                onChange={(e) =>
                  setAdForm((s) => ({ ...s, title: e.target.value }))
                }
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ad-summary">الملخص</Label>
              <Textarea
                id="ad-summary"
                value={adForm.summary}
                onChange={(e) =>
                  setAdForm((s) => ({ ...s, summary: e.target.value }))
                }
                rows={3}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ad-image">
                الصورة {editingAdId ? "(اختياري عند التعديل)" : ""}
              </Label>
              <Input
                id="ad-image"
                type="file"
                accept="image/*"
                onChange={(e) => setAdImage(e.target.files?.[0] ?? null)}
                required={!editingAdId}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ad-link">رابط (اختياري)</Label>
              <Input
                id="ad-link"
                dir="ltr"
                value={adForm.linkUrl}
                onChange={(e) =>
                  setAdForm((s) => ({ ...s, linkUrl: e.target.value }))
                }
                placeholder="https://…"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <Label htmlFor="ad-priority">الأولوية</Label>
                <Input
                  id="ad-priority"
                  type="number"
                  value={adForm.priority}
                  onChange={(e) =>
                    setAdForm((s) => ({ ...s, priority: e.target.value }))
                  }
                />
              </div>
              <label className="flex items-end gap-2 pb-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={adForm.isActive}
                  onChange={(e) =>
                    setAdForm((s) => ({ ...s, isActive: e.target.checked }))
                  }
                />
                نشط
              </label>
            </div>
            <div className="flex gap-2">
              <Button type="submit" disabled={pending} className="gap-1.5">
                <Plus className="h-3.5 w-3.5" />
                {editingAdId ? "حفظ التعديل" : "إضافة"}
              </Button>
              {editingAdId ? (
                <Button type="button" variant="outline" onClick={resetAdForm}>
                  إلغاء
                </Button>
              ) : null}
            </div>
          </form>

          <div className="space-y-2">
            {sortedAds.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">
                لا توجد إعلانات بعد.
              </p>
            ) : (
              sortedAds.map((item) => (
                <article
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-white p-3 flex gap-3"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`${item.imageUrl}?v=${item.updatedAt}`}
                    alt=""
                    className="h-16 w-24 rounded-lg object-cover border border-slate-100 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900">
                      {item.title}
                    </p>
                    <p className="text-xs text-slate-500 line-clamp-2 mt-0.5">
                      {item.summary}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      أولوية {item.priority}
                      {item.isActive ? " · نشط" : " · متوقف"}
                    </p>
                  </div>
                  <div className="flex flex-col gap-1 shrink-0">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8"
                      onClick={() => {
                        setEditingAdId(item.id);
                        setAdForm({
                          title: item.title,
                          summary: item.summary,
                          linkUrl: item.linkUrl ?? "",
                          priority: String(item.priority),
                          isActive: item.isActive,
                        });
                        setAdImage(null);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-red-600"
                      disabled={pending}
                      onClick={async () => {
                        if (!(await confirmDialog("حذف هذا الإعلان؟"))) return;
                        startTransition(async () => {
                          const res = await deleteAdAction(item.id);
                          if ("error" in res && res.error) {
                            setMessage(res.error);
                            return;
                          }
                          setAds((prev) => prev.filter((a) => a.id !== item.id));
                          if (editingAdId === item.id) resetAdForm();
                          setMessage("تم حذف الإعلان.");
                        });
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </article>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
