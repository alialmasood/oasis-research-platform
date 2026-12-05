"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { ExternalLink, Loader2, BookOpen } from "lucide-react";
import {
  formatPublicationSources,
  type ExtractedPublication,
} from "@/lib/research/extractedPublicationsShared";
import { useSilentRefresh } from "@/lib/useSilentRefresh";

function publicationHref(item: ExtractedPublication): string | null {
  if (item.doi) {
    const doi = item.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "");
    return `https://doi.org/${doi}`;
  }
  return item.openAlexUrl || item.url || null;
}

export function ExtractedPublicationsPanel({
  onCountChange,
}: {
  onCountChange?: (count: number) => void;
}) {
  const [items, setItems] = useState<ExtractedPublication[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadItems = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const res = await fetch("/api/researcher/extracted-publications", {
          credentials: "include",
          cache: "no-store",
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.error || "تعذر جلب منشورات البيانات البحثية");
        }
        const next = Array.isArray(data.items) ? data.items : [];
        setItems(next);
        setError(null);
        onCountChange?.(next.length);
      } catch (e) {
        if (!silent) {
          setError(
            e instanceof Error ? e.message : "تعذر جلب منشورات البيانات البحثية"
          );
          onCountChange?.(0);
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [onCountChange]
  );

  useEffect(() => {
    void loadItems(false);
  }, [loadItems]);

  useSilentRefresh(() => loadItems(true), { intervalMs: 45_000 });

  if (!loading && !error && items.length === 0) return null;

  return (
    <Card className="min-w-0 max-w-full overflow-hidden rounded-xl border-teal-100 bg-white shadow-sm md:shadow-lg">
      <CardContent className="p-3 md:p-6">
        <div className="mb-3 flex items-start justify-between gap-2 md:mb-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                <BookOpen className="h-4 w-4" />
              </span>
              <h2 className="min-w-0 text-sm font-semibold leading-snug text-slate-800 md:text-base">
                منشورات من البيانات البحثية
              </h2>
            </div>
            <p className="mt-1 text-[11px] leading-snug text-slate-500 md:text-xs">
              منشورات مرتبطة بهويتك البحثية من المصادر الخارجية — منفصلة عن
              الأبحاث المدخلة يدوياً.
            </p>
          </div>
          {!loading && items.length > 0 ? (
            <span className="shrink-0 rounded-full bg-teal-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
              {items.length}
            </span>
          ) : null}
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            جاري جلب منشورات البيانات البحثية...
          </div>
        ) : error ? (
          <p className="rounded-lg border border-amber-100 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            {error}
          </p>
        ) : (
          <>
            {/* هاتف: بطاقات */}
            <ul className="space-y-2 md:hidden">
              {items.map((item, i) => {
                const href = publicationHref(item);
                const sources = formatPublicationSources(item.sources, "ar");
                return (
                  <li
                    key={`${item.title}-${item.year ?? "y"}-${i}`}
                    className="rounded-xl border border-teal-100 bg-gradient-to-br from-teal-50/40 to-white p-3"
                  >
                    <p className="text-sm font-semibold leading-snug text-[#1e3a5f] break-words" dir="auto">
                      {item.title}
                    </p>
                    {item.venue ? (
                      <p className="mt-1 text-[11px] text-slate-500" dir="auto">
                        {item.venue}
                      </p>
                    ) : null}
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                      {item.year != null ? (
                        <span className="rounded-full bg-white px-2 py-0.5 font-bold text-teal-800 ring-1 ring-teal-200" dir="ltr">
                          {item.year}
                        </span>
                      ) : null}
                      {item.doi ? (
                        <span className="rounded-full bg-slate-50 px-2 py-0.5 text-slate-600 ring-1 ring-slate-200" dir="ltr">
                          {item.doi}
                        </span>
                      ) : null}
                      {sources ? (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">
                          {sources}
                        </span>
                      ) : null}
                      {item.citedByCount > 0 ? (
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-800 ring-1 ring-amber-100" dir="ltr">
                          Citations: {item.citedByCount}
                        </span>
                      ) : null}
                    </div>
                    {href ? (
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB]"
                      >
                        <ExternalLink className="h-3 w-3" />
                        فتح المنشور
                      </a>
                    ) : null}
                  </li>
                );
              })}
            </ul>

            {/* حاسوب: جدول */}
            <div className="hidden overflow-x-auto rounded-xl border border-teal-100 md:block">
              <table className="w-full min-w-[40rem] border-collapse text-sm">
                <thead>
                  <tr className="bg-teal-700 text-white">
                    <th className="px-3 py-2.5 text-right font-semibold">العنوان</th>
                    <th className="px-3 py-2.5 text-right font-semibold">المجلة</th>
                    <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">السنة</th>
                    <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">DOI</th>
                    <th className="px-3 py-2.5 text-right font-semibold">الرابط</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, i) => {
                    const href = publicationHref(item);
                    return (
                      <tr
                        key={`d-${item.title}-${item.year ?? "y"}-${i}`}
                        className={i % 2 === 0 ? "bg-white" : "bg-teal-50/40"}
                      >
                        <td className="border-t border-teal-50 px-3 py-2.5 align-top font-semibold text-[#1e3a5f] break-words" dir="auto">
                          {item.title}
                        </td>
                        <td className="border-t border-teal-50 px-3 py-2.5 align-top text-slate-600" dir="auto">
                          {item.venue || "—"}
                        </td>
                        <td className="border-t border-teal-50 px-3 py-2.5 align-top text-slate-700 whitespace-nowrap" dir="ltr">
                          {item.year ?? "—"}
                        </td>
                        <td className="border-t border-teal-50 px-3 py-2.5 align-top text-slate-600 whitespace-nowrap" dir="ltr">
                          {item.doi || "—"}
                        </td>
                        <td className="border-t border-teal-50 px-3 py-2.5 align-top">
                          {href ? (
                            <a
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[#2563EB] hover:underline"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              فتح
                            </a>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
