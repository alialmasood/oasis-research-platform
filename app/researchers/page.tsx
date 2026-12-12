import Link from "next/link";
import type { Metadata } from "next";
import { getSiteOrigin } from "@/lib/cv/siteUrl";
import { buildPublicCvPath } from "@/lib/cv/slug";
import {
  getPublicDirectoryFilterOptions,
  listPublicDirectoryResearchers,
} from "@/lib/cv/publicAcademicProfile";
import {
  getPublicResearchPresence,
  publicPresenceDescription,
} from "@/lib/cv/publicPresence";
import { formatNumber } from "@/lib/utils";

/** حيّ: إيقاف الظهور العالمي ينعكس فوراً في الدليل */
export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

function hasActiveFilters(params: {
  q: string;
  entity: string;
  department: string;
  academicTitle: string;
  generalSpecialization: string;
  specificSpecialization: string;
}): boolean {
  return Boolean(
    params.q ||
      params.entity ||
      params.department ||
      params.academicTitle ||
      params.generalSpecialization ||
      params.specificSpecialization
  );
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: SearchParams;
}): Promise<Metadata> {
  const origin = getSiteOrigin();
  const presence = await getPublicResearchPresence();
  const sp = await searchParams;
  const filtered = hasActiveFilters({
    q: first(sp.q),
    entity: first(sp.entity),
    department: first(sp.department),
    academicTitle: first(sp.academicTitle),
    generalSpecialization: first(sp.generalSpecialization),
    specificSpecialization: first(sp.specificSpecialization),
  });

  return {
    title: { absolute: "دليل الباحثين في واحة الباحث | جامعة البصرة" },
    description: publicPresenceDescription(presence),
    robots: filtered
      ? { index: false, follow: true }
      : { index: true, follow: true },
    alternates: { canonical: `${origin}/researchers` },
    openGraph: {
      title: "دليل الباحثين في واحة الباحث",
      description: publicPresenceDescription(presence),
      url: `${origin}/researchers`,
      type: "website",
      locale: "ar_IQ",
    },
  };
}

function buildPageHref(
  base: Record<string, string>,
  page: number
): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(base)) {
    if (v) params.set(k, v);
  }
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  return qs ? `/researchers?${qs}` : "/researchers";
}

export default async function PublicResearchersDirectoryPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const sp = await searchParams;
  const filters = {
    q: first(sp.q).trim(),
    entity: first(sp.entity).trim(),
    department: first(sp.department).trim(),
    academicTitle: first(sp.academicTitle).trim(),
    generalSpecialization: first(sp.generalSpecialization).trim(),
    specificSpecialization: first(sp.specificSpecialization).trim(),
  };
  const page = Math.max(1, Number.parseInt(first(sp.page) || "1", 10) || 1);

  const [options, result, presence] = await Promise.all([
    getPublicDirectoryFilterOptions(),
    listPublicDirectoryResearchers({ ...filters, page, pageSize: 24 }),
    getPublicResearchPresence(),
  ]);

  const filterBase = { ...filters };

  return (
    <div className="min-h-screen bg-slate-50" dir="rtl">
      <header className="border-b border-slate-200 bg-[#1e3a5f] text-white">
        <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
          <p className="text-sm text-blue-200">جامعة البصرة · واحة الباحث</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">
            دليل الباحثين والتدريسيين
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-blue-100">
            سجّل في واحة الباحث{" "}
            <span dir="ltr">{formatNumber(presence.registeredCount)}</span> باحثاً فعلياً.
            الملفات الأكاديمية العامة المتاحة للبحث:{" "}
            <span dir="ltr">{formatNumber(presence.publicProfileCount)}</span>.
          </p>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
        <form
          method="get"
          action="/researchers"
          className="mb-5 grid gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:grid-cols-2 lg:grid-cols-3"
        >
          <label className="block text-[11px] text-slate-500 sm:col-span-2 lg:col-span-3">
            بحث بالاسم أو التخصص أو الاهتمامات
            <input
              name="q"
              defaultValue={filters.q}
              placeholder="مثال: كيمياء · Basrah · Organic"
              className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-900"
            />
          </label>

          <FilterSelect
            name="entity"
            label="الكلية / التشكيل"
            value={filters.entity}
            options={options.entities}
          />
          <FilterSelect
            name="department"
            label="القسم"
            value={filters.department}
            options={options.departments}
          />
          <FilterSelect
            name="academicTitle"
            label="اللقب العلمي"
            value={filters.academicTitle}
            options={options.academicTitles}
          />
          <FilterSelect
            name="generalSpecialization"
            label="التخصص العام"
            value={filters.generalSpecialization}
            options={options.generalSpecializations}
          />
          <FilterSelect
            name="specificSpecialization"
            label="التخصص الدقيق"
            value={filters.specificSpecialization}
            options={options.specificSpecializations}
          />

          <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-1">
            <button
              type="submit"
              className="rounded-md bg-[#1e3a5f] px-4 py-2 text-sm font-semibold text-white hover:bg-[#254a75]"
            >
              تطبيق
            </button>
            <Link
              href="/researchers"
              className="rounded-md border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
            >
              مسح
            </Link>
          </div>
        </form>

        <p className="mb-3 text-xs text-slate-500">
          {result.total} باحث منشور
          {result.totalPages > 1
            ? ` · الصفحة ${result.page} من ${result.totalPages}`
            : null}
        </p>

        {result.items.length === 0 ? (
          <p className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            لا يوجد باحثون مطابقون لخيارات البحث الحالية.
          </p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {result.items.map((r) => {
              const name = r.fullNameAr || r.fullNameEn || "باحث";
              const href = buildPublicCvPath(r.profileSlug);
              const specs = [r.generalSpecialization, r.specificSpecialization]
                .filter(Boolean)
                .join(" — ");
              return (
                <li key={r.id}>
                  <Link
                    href={href}
                    className="flex gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm transition hover:border-blue-300 hover:shadow-md"
                  >
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100 text-lg font-bold text-[#1e3a5f]">
                      {r.hasAvatar ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={`/api/avatar/${r.id}`}
                          alt={name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        name.trim().charAt(0)
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      {r.academicTitle ? (
                        <p className="text-[11px] font-medium text-blue-700">
                          {r.academicTitle}
                        </p>
                      ) : null}
                      <h2 className="truncate text-sm font-semibold text-slate-900">
                        {name}
                      </h2>
                      {r.fullNameEn && r.fullNameAr ? (
                        <p
                          className="truncate text-[11px] text-slate-500"
                          dir="ltr"
                        >
                          {r.fullNameEn}
                        </p>
                      ) : null}
                      <p className="mt-0.5 truncate text-[11px] text-slate-600">
                        {[r.entity, r.department].filter(Boolean).join(" · ") ||
                          "—"}
                      </p>
                      {specs ? (
                        <p className="truncate text-[10px] text-slate-500">
                          {specs}
                        </p>
                      ) : null}
                      {r.headline ? (
                        <p className="mt-1 line-clamp-2 text-[10px] text-slate-500">
                          {r.headline}
                        </p>
                      ) : null}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}

        {result.totalPages > 1 ? (
          <nav
            className="mt-6 flex flex-wrap items-center justify-center gap-2"
            aria-label="ترقيم الصفحات"
          >
            {result.page > 1 ? (
              <Link
                rel="prev"
                href={buildPageHref(filterBase, result.page - 1)}
                className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
              >
                السابق
              </Link>
            ) : null}
            {Array.from({ length: result.totalPages }, (_, i) => i + 1)
              .filter((p) => {
                // روابط HTML حقيقية لاكتشاف الصفحات من محركات البحث
                if (result.totalPages <= 12) return true;
                return (
                  p === 1 ||
                  p === result.totalPages ||
                  Math.abs(p - result.page) <= 2
                );
              })
              .map((p) => (
                <Link
                  key={p}
                  href={buildPageHref(filterBase, p)}
                  aria-current={p === result.page ? "page" : undefined}
                  className={`rounded-md border px-2.5 py-1.5 text-xs ${
                    p === result.page
                      ? "border-[#1e3a5f] bg-[#1e3a5f] text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {p}
                </Link>
              ))}
            {result.page < result.totalPages ? (
              <Link
                rel="next"
                href={buildPageHref(filterBase, result.page + 1)}
                className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
              >
                التالي
              </Link>
            ) : null}
          </nav>
        ) : null}

        <p className="mt-8 text-center text-xs text-slate-400">
          المشاهدة عامة · التعديل متاح لصاحب الحساب فقط بعد تسجيل الدخول
        </p>
      </main>
    </div>
  );
}

function FilterSelect({
  name,
  label,
  value,
  options,
}: {
  name: string;
  label: string;
  value: string;
  options: string[];
}) {
  return (
    <label className="block text-[11px] text-slate-500">
      {label}
      <select
        name={name}
        defaultValue={value}
        className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2 py-2 text-sm text-slate-900"
      >
        <option value="">الكل</option>
        {options.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </select>
    </label>
  );
}
