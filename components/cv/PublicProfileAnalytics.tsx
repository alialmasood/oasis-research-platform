import type { CvLocale } from "@/lib/cv/cvLocale";

export type ProfileMetricPoint = {
  key: string;
  label: string;
  value: number;
  color: string;
};

export type ProfileYearPoint = {
  year: string;
  count: number;
};

type Props = {
  id: string;
  locale: CvLocale;
  metrics: ProfileMetricPoint[];
  byYear: ProfileYearPoint[];
};

/** يملأ السنوات الخالية حتى لا يبدو الخط الزمني متصلاً وهو متقطع. */
function lastYears(byYear: ProfileYearPoint[], max = 12): ProfileYearPoint[] {
  if (byYear.length === 0) return [];
  const counts = new Map(byYear.map((p) => [Number(p.year), p.count]));
  const last = Math.max(...counts.keys());
  const first = Math.max(Math.min(...counts.keys()), last - max + 1);
  return Array.from({ length: last - first + 1 }, (_, i) => ({
    year: String(first + i),
    count: counts.get(first + i) ?? 0,
  }));
}

/** مخططات HTML/CSS خالصة: تظهر فوراً، وتُطبع، وتقرؤها محركات البحث. */
export function PublicProfileAnalytics({ id, locale, metrics, byYear }: Props) {
  const isEn = locale === "en";
  const sorted = [...metrics].sort((a, b) => b.value - a.value);
  const maxMetric = Math.max(1, ...sorted.map((m) => m.value));
  const years = lastYears(byYear);
  const maxYear = Math.max(1, ...years.map((y) => y.count));

  return (
    <section id={id} className="grid scroll-mt-20 gap-4 lg:grid-cols-2">
      <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <h2 className="text-base font-bold text-[#1e3a5f] sm:text-lg">
          {isEn ? "Activity by type" : "النشاط حسب النوع"}
        </h2>
        <ul className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">
          {sorted.map((m) => (
            <li key={m.key}>
              <div className="mb-1 flex items-baseline justify-between gap-2 text-[13px]">
                <span className="text-slate-600">{m.label}</span>
                <span className="font-bold tabular-nums text-[#1e3a5f]">
                  {m.value}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.max(3, (m.value / maxMetric) * 100)}%`,
                    backgroundColor: m.color,
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      </div>

      {years.length > 0 ? (
        <div className="flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <h2 className="text-base font-bold text-[#1e3a5f] sm:text-lg">
            {isEn ? "Activity by year" : "النشاط عبر السنوات"}
          </h2>
          <ol
            dir="ltr"
            className="mt-4 flex min-h-44 flex-1 items-stretch gap-1.5 border-b border-slate-200 sm:gap-2.5"
          >
            {years.map((y) => (
              <li
                key={y.year}
                className="flex min-w-0 flex-1 flex-col items-center justify-end"
              >
                <span className="mb-1 text-xs font-semibold tabular-nums text-slate-600">
                  {y.count || ""}
                </span>
                <span
                  className="w-full max-w-9 rounded-t bg-[#2563eb]"
                  style={{ height: `${(y.count / maxYear) * 78}%` }}
                  aria-hidden
                />
                <span className="sr-only">
                  {y.year}: {y.count}
                </span>
              </li>
            ))}
          </ol>
          <div dir="ltr" aria-hidden className="mt-1.5 flex gap-1.5 sm:gap-2.5">
            {years.map((y) => (
              <span
                key={y.year}
                className="min-w-0 flex-1 text-center text-xs tabular-nums text-slate-500"
              >
                <span className="sm:hidden">{`’${y.year.slice(2)}`}</span>
                <span className="hidden sm:inline">{y.year}</span>
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
