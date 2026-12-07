"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";

export type SourceMetricTriplet = {
  hIndex: number | null;
  citations: number | null;
  publications: number | null;
};

export type OrcidDashboardMetrics = {
  works: number | null;
  withDoi: number | null;
  statusLabel: string | null;
};

export type ScopusDashboardMetrics = SourceMetricTriplet & {
  citingDocuments: number | null;
  statusLabel: string | null;
};

export type ScholarDashboardMetrics = SourceMetricTriplet & {
  i10: number | null;
  statusLabel: string | null;
};

export type DashboardSourceMetrics = {
  orcid: OrcidDashboardMetrics;
  scopus: ScopusDashboardMetrics;
  googleScholar: ScholarDashboardMetrics;
};

const EMPTY_TRIPLET: SourceMetricTriplet = {
  hIndex: null,
  citations: null,
  publications: null,
};

export const EMPTY_SOURCE_METRICS: DashboardSourceMetrics = {
  orcid: { works: null, withDoi: null, statusLabel: null },
  scopus: {
    ...EMPTY_TRIPLET,
    citingDocuments: null,
    statusLabel: null,
  },
  googleScholar: {
    ...EMPTY_TRIPLET,
    i10: null,
    statusLabel: null,
  },
};

function fmt(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return new Intl.NumberFormat("en-US").format(v);
}

type DesktopMetric = { label: string; value: string };

function DesktopMetricCell({
  label,
  value,
  accentText,
}: {
  label: string;
  value: string;
  accentText: string;
}) {
  return (
    <div className="min-w-0 text-center px-1">
      <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-slate-500 leading-none">
        {label}
      </p>
      <p
        className={cn(
          "mt-1.5 text-lg font-semibold tabular-nums leading-none tracking-tight",
          accentText
        )}
      >
        {value}
      </p>
    </div>
  );
}

function DesktopSourceCard({
  title,
  subtitle,
  statusLabel,
  accentBar,
  accentBadge,
  accentText,
  metrics,
}: {
  title: string;
  subtitle: string;
  statusLabel: string | null;
  accentBar: string;
  accentBadge: string;
  accentText: string;
  metrics: DesktopMetric[];
}) {
  return (
    <article className="group relative min-w-0 h-full overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-shadow hover:shadow-[0_4px_14px_rgba(15,23,42,0.06)]">
      <span
        className={cn("absolute inset-y-0 start-0 w-[3px]", accentBar)}
        aria-hidden
      />
      <div className="flex h-full flex-col gap-3 px-3.5 py-3.5 ps-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold tracking-wide text-white",
                  accentBadge
                )}
              >
                {title}
              </span>
              {statusLabel ? (
                <span className="truncate text-[10px] font-medium text-slate-400">
                  {statusLabel}
                </span>
              ) : null}
            </div>
            <p className="mt-1.5 text-[11px] leading-snug text-slate-500">
              {subtitle}
            </p>
          </div>
        </div>
        <div
          className={cn(
            "mt-auto grid gap-2 border-t border-slate-100 pt-3",
            metrics.length >= 4 ? "grid-cols-4" : "grid-cols-3"
          )}
        >
          {metrics.map((m) => (
            <DesktopMetricCell
              key={m.label}
              label={m.label}
              value={m.value}
              accentText={accentText}
            />
          ))}
        </div>
      </div>
    </article>
  );
}

function MobileMetricChip({
  label,
  value,
  valueClass,
}: {
  label: string;
  value: string;
  valueClass: string;
}) {
  return (
    <div className="inline-flex items-baseline gap-1 min-w-0">
      <span className="text-[9px] text-slate-500 whitespace-nowrap">
        {label}
      </span>
      <span
        className={cn(
          "text-[13px] font-black tabular-nums leading-none",
          valueClass
        )}
      >
        {value}
      </span>
    </div>
  );
}

function MobileSourceRow({
  brandBar,
  brandBg,
  brandBadge,
  brandText,
  title,
  statusLabel,
  metrics,
}: {
  brandBar: string;
  brandBg: string;
  brandBadge: string;
  brandText: string;
  title: string;
  statusLabel: string | null;
  metrics: Array<{ label: string; value: string }>;
}) {
  return (
    <div className={cn("relative flex items-stretch gap-0 px-2.5 py-1.5", brandBg)}>
      <span
        className={cn(
          "absolute inset-y-1 start-0 w-0.5 rounded-e-full",
          brandBar
        )}
        aria-hidden
      />
      <div className="shrink-0 flex flex-col items-start justify-center gap-0.5 min-w-[4.25rem] ps-1.5 pe-2">
        <span
          className={cn(
            "inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-white",
            brandBadge
          )}
        >
          {title}
        </span>
        {statusLabel ? (
          <span className="text-[8px] text-slate-500 px-0.5 leading-none">
            {statusLabel}
          </span>
        ) : null}
      </div>
      <span
        className="w-px self-stretch my-0.5 bg-slate-300/80 shrink-0"
        aria-hidden
      />
      <div className="min-w-0 flex-1 flex flex-wrap items-center justify-start gap-x-3 gap-y-0.5 ps-2.5">
        {metrics.map((m) => (
          <MobileMetricChip
            key={m.label}
            label={m.label}
            value={m.value}
            valueClass={brandText}
          />
        ))}
      </div>
    </div>
  );
}

export function SourceMetricsStrip({
  metrics,
  className,
}: {
  metrics: DashboardSourceMetrics;
  className?: string;
}) {
  return (
    <div className={cn("w-full min-w-0", className)}>
      {/* هاتف فقط: بطاقة واحدة بثلاثة أسطر بعرض الشاشة */}
      <Link
        href="/researcher/research-data"
        className="md:hidden block w-full overflow-hidden rounded-none border-y border-x-0 border-slate-200/90 bg-white shadow-sm active:scale-[0.995] transition-transform"
      >
        <MobileSourceRow
          brandBar="bg-[#A6CE39]"
          brandBg="bg-[#A6CE39]/10"
          brandBadge="bg-[#A6CE39]"
          brandText="text-[#4d6414]"
          title="ORCID"
          statusLabel={metrics.orcid.statusLabel}
          metrics={[
            { label: "الأعمال", value: fmt(metrics.orcid.works) },
            { label: "DOI", value: fmt(metrics.orcid.withDoi) },
          ]}
        />
        <div className="h-px bg-slate-100" aria-hidden />
        <MobileSourceRow
          brandBar="bg-[#E9711C]"
          brandBg="bg-[#E9711C]/08"
          brandBadge="bg-[#E9711C]"
          brandText="text-[#9a4a10]"
          title="Scopus"
          statusLabel={metrics.scopus.statusLabel}
          metrics={[
            { label: "h-index", value: fmt(metrics.scopus.hIndex) },
            { label: "Citations", value: fmt(metrics.scopus.citations) },
            { label: "Docs", value: fmt(metrics.scopus.publications) },
            { label: "Citing", value: fmt(metrics.scopus.citingDocuments) },
          ]}
        />
        <div className="h-px bg-slate-100" aria-hidden />
        <MobileSourceRow
          brandBar="bg-[#4285F4]"
          brandBg="bg-[#4285F4]/08"
          brandBadge="bg-[#4285F4]"
          brandText="text-[#1f4fb8]"
          title="Scholar"
          statusLabel={metrics.googleScholar.statusLabel}
          metrics={[
            { label: "h-index", value: fmt(metrics.googleScholar.hIndex) },
            { label: "Citations", value: fmt(metrics.googleScholar.citations) },
            { label: "Pubs", value: fmt(metrics.googleScholar.publications) },
            { label: "i10", value: fmt(metrics.googleScholar.i10) },
          ]}
        />
      </Link>

      {/* حاسوب فقط: ORCID + Scopus + Scholar بمظهر رسمي */}
      <div className="hidden md:block">
        <div className="mb-2 flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">
              Research Profiles
            </p>
            <p className="mt-0.5 text-sm font-semibold text-slate-800">
              المؤشرات البحثية
            </p>
          </div>
          <Link
            href="/researcher/research-data"
            className="shrink-0 text-[11px] font-medium text-[#1556a0] hover:text-[#0b3a6e] hover:underline underline-offset-2"
          >
            عرض التفاصيل
          </Link>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <DesktopSourceCard
            title="ORCID"
            subtitle="الهوية البحثية المعتمدة"
            statusLabel={metrics.orcid.statusLabel}
            accentBar="bg-[#A6CE39]"
            accentBadge="bg-[#A6CE39]"
            accentText="text-[#4d6414]"
            metrics={[
              { label: "Works", value: fmt(metrics.orcid.works) },
              { label: "With DOI", value: fmt(metrics.orcid.withDoi) },
              {
                label: "Coverage",
                value:
                  metrics.orcid.works != null &&
                  metrics.orcid.works > 0 &&
                  metrics.orcid.withDoi != null
                    ? `${Math.round(
                        (metrics.orcid.withDoi / metrics.orcid.works) * 100
                      )}%`
                    : "—",
              },
            ]}
          />
          <DesktopSourceCard
            title="Scopus"
            subtitle="مؤشرات Elsevier الرسمية"
            statusLabel={metrics.scopus.statusLabel}
            accentBar="bg-[#E9711C]"
            accentBadge="bg-[#E9711C]"
            accentText="text-[#9a4a10]"
            metrics={[
              { label: "h-index", value: fmt(metrics.scopus.hIndex) },
              { label: "Citations", value: fmt(metrics.scopus.citations) },
              { label: "Documents", value: fmt(metrics.scopus.publications) },
              { label: "Citing", value: fmt(metrics.scopus.citingDocuments) },
            ]}
          />
          <DesktopSourceCard
            title="Scholar"
            subtitle="Google Scholar metrics"
            statusLabel={metrics.googleScholar.statusLabel}
            accentBar="bg-[#4285F4]"
            accentBadge="bg-[#4285F4]"
            accentText="text-[#1f4fb8]"
            metrics={[
              { label: "h-index", value: fmt(metrics.googleScholar.hIndex) },
              {
                label: "Citations",
                value: fmt(metrics.googleScholar.citations),
              },
              {
                label: "Pubs",
                value: fmt(metrics.googleScholar.publications),
              },
              { label: "i10", value: fmt(metrics.googleScholar.i10) },
            ]}
          />
        </div>
      </div>
    </div>
  );
}
