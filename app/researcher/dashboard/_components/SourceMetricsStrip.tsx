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

const DESKTOP_SOURCES = [
  {
    key: "scopus" as const,
    label: "Scopus",
    shortLabel: "Scopus",
    accent: "border-orange-200 bg-orange-50/70",
    badge: "bg-orange-600 text-white",
    value: "text-orange-950",
    muted: "text-orange-800/70",
    pubsLabel: "Documents",
  },
  {
    key: "googleScholar" as const,
    label: "Google Scholar",
    shortLabel: "Scholar",
    accent: "border-sky-200 bg-sky-50/70",
    badge: "bg-sky-600 text-white",
    value: "text-sky-950",
    muted: "text-sky-800/70",
    pubsLabel: "Publications",
  },
] as const;

function MetricCell({
  label,
  value,
  valueClass,
  mutedClass,
  compact,
}: {
  label: string;
  value: string;
  valueClass: string;
  mutedClass: string;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "min-w-0",
        compact ? "text-center" : "text-center md:text-start"
      )}
    >
      <p
        className={cn(
          "leading-none",
          compact ? "text-[9px]" : "text-[10px] md:text-[11px]",
          mutedClass
        )}
      >
        {label}
      </p>
      <p
        className={cn(
          "mt-0.5 font-black tabular-nums leading-none",
          compact ? "text-xs" : "text-sm md:text-base mt-1",
          valueClass
        )}
      >
        {value}
      </p>
    </div>
  );
}

function SourceCard({
  src,
  data,
  compact,
}: {
  src: (typeof DESKTOP_SOURCES)[number];
  data: SourceMetricTriplet;
  compact?: boolean;
}) {
  return (
    <article
      className={cn(
        "rounded-xl border shadow-sm min-w-0 h-full",
        compact ? "px-2 py-2" : "px-2.5 py-2.5 md:px-3 md:py-3",
        src.accent
      )}
    >
      <div
        className={cn("flex items-center gap-2", compact ? "mb-1.5" : "mb-2.5")}
      >
        <span
          className={cn(
            "inline-flex items-center rounded-md px-1.5 py-0.5 font-semibold tracking-wide",
            compact ? "text-[10px]" : "text-[10px] md:text-[11px] px-2",
            src.badge
          )}
        >
          <span className="md:hidden">{src.shortLabel}</span>
          <span className="hidden md:inline">{src.label}</span>
        </span>
      </div>
      <div className={cn("grid grid-cols-3", compact ? "gap-1" : "gap-2")}>
        <MetricCell
          label="H-Index"
          value={fmt(data.hIndex)}
          valueClass={src.value}
          mutedClass={src.muted}
          compact={compact}
        />
        <MetricCell
          label="Citations"
          value={fmt(data.citations)}
          valueClass={src.value}
          mutedClass={src.muted}
          compact={compact}
        />
        <MetricCell
          label={src.pubsLabel}
          value={fmt(data.publications)}
          valueClass={src.value}
          mutedClass={src.muted}
          compact={compact}
        />
      </div>
    </article>
  );
}

function MobileMetric({
  label,
  value,
  valueClass,
}: {
  label: string;
  value: string;
  valueClass: string;
}) {
  return (
    <div className="min-w-0 text-center">
      <p className="text-[9px] leading-none text-slate-500">{label}</p>
      <p
        className={cn(
          "mt-0.5 text-[13px] font-black tabular-nums leading-none",
          valueClass
        )}
      >
        {value}
      </p>
    </div>
  );
}

function MobileSourceCard({
  href,
  brandBorder,
  brandBg,
  brandBadge,
  brandText,
  title,
  statusLabel,
  metrics,
  footer,
}: {
  href: string;
  brandBorder: string;
  brandBg: string;
  brandBadge: string;
  brandText: string;
  title: string;
  statusLabel: string | null;
  metrics: Array<{ label: string; value: string }>;
  footer?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "rounded-xl border px-2 py-2 shadow-sm min-w-0 h-full flex flex-col gap-1.5 transition-colors active:scale-[0.99]",
        brandBorder,
        brandBg
      )}
    >
      <div className="flex items-center justify-between gap-1">
        <span
          className={cn(
            "inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-white",
            brandBadge
          )}
        >
          {title}
        </span>
        {statusLabel ? (
          <span className="truncate text-[9px] text-slate-500 max-w-[42%]">
            {statusLabel}
          </span>
        ) : null}
      </div>
      <div
        className={cn(
          "grid gap-1 flex-1 items-end",
          metrics.length === 2 ? "grid-cols-2" : "grid-cols-3"
        )}
      >
        {metrics.map((m) => (
          <MobileMetric
            key={m.label}
            label={m.label}
            value={m.value}
            valueClass={brandText}
          />
        ))}
      </div>
      {footer ? (
        <p className="text-[9px] leading-tight text-slate-500 text-center truncate">
          {footer}
        </p>
      ) : null}
    </Link>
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
      {/* هاتف فقط: ثلاث بطاقات رسمية ORCID + Scopus + Scholar */}
      <div className="grid grid-cols-3 gap-1.5 md:hidden">
        <MobileSourceCard
          href="/researcher/research-data"
          brandBorder="border-[#A6CE39]/55"
          brandBg="bg-gradient-to-b from-[#A6CE39]/18 via-white to-white"
          brandBadge="bg-[#A6CE39]"
          brandText="text-[#4d6414]"
          title="ORCID"
          statusLabel={metrics.orcid.statusLabel}
          metrics={[
            { label: "الأعمال", value: fmt(metrics.orcid.works) },
            { label: "DOI", value: fmt(metrics.orcid.withDoi) },
          ]}
          footer="هوية وأعمال"
        />
        <MobileSourceCard
          href="/researcher/research-data"
          brandBorder="border-[#E9711C]/50"
          brandBg="bg-gradient-to-b from-[#E9711C]/14 via-white to-white"
          brandBadge="bg-[#E9711C]"
          brandText="text-[#9a4a10]"
          title="Scopus"
          statusLabel={metrics.scopus.statusLabel}
          metrics={[
            { label: "h-index", value: fmt(metrics.scopus.hIndex) },
            { label: "Citations", value: fmt(metrics.scopus.citations) },
            { label: "Docs", value: fmt(metrics.scopus.publications) },
          ]}
          footer={`Citing ${fmt(metrics.scopus.citingDocuments)}`}
        />
        <MobileSourceCard
          href="/researcher/research-data"
          brandBorder="border-[#4285F4]/50"
          brandBg="bg-gradient-to-b from-[#4285F4]/14 via-white to-white"
          brandBadge="bg-[#4285F4]"
          brandText="text-[#1f4fb8]"
          title="Scholar"
          statusLabel={metrics.googleScholar.statusLabel}
          metrics={[
            { label: "h-index", value: fmt(metrics.googleScholar.hIndex) },
            { label: "Citations", value: fmt(metrics.googleScholar.citations) },
            { label: "Pubs", value: fmt(metrics.googleScholar.publications) },
          ]}
          footer={`i10 ${fmt(metrics.googleScholar.i10)}`}
        />
      </div>

      {/* حاسوب: كما كان — Scopus + Scholar فقط */}
      <div className="hidden md:grid md:grid-cols-3 md:gap-2.5">
        {DESKTOP_SOURCES.map((src) => (
          <SourceCard key={src.key} src={src} data={metrics[src.key]} />
        ))}
      </div>
    </div>
  );
}
