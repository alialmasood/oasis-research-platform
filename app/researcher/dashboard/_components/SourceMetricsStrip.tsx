"use client";

import { cn } from "@/lib/utils";

export type SourceMetricTriplet = {
  hIndex: number | null;
  citations: number | null;
  publications: number | null;
};

export type DashboardSourceMetrics = {
  scopus: SourceMetricTriplet;
  researchGate: SourceMetricTriplet;
  googleScholar: SourceMetricTriplet;
};

const EMPTY: SourceMetricTriplet = {
  hIndex: null,
  citations: null,
  publications: null,
};

export const EMPTY_SOURCE_METRICS: DashboardSourceMetrics = {
  scopus: EMPTY,
  researchGate: EMPTY,
  googleScholar: EMPTY,
};

function fmt(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return new Intl.NumberFormat("en-US").format(v);
}

const SOURCES = [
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
    key: "researchGate" as const,
    label: "ResearchGate",
    shortLabel: "RG",
    accent: "border-teal-200 bg-teal-50/70",
    badge: "bg-teal-600 text-white",
    value: "text-teal-950",
    muted: "text-teal-800/70",
    pubsLabel: "Research",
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
    <div className={cn("min-w-0", compact ? "text-center" : "text-center md:text-start")}>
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
  src: (typeof SOURCES)[number];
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
      <div className={cn("flex items-center gap-2", compact ? "mb-1.5" : "mb-2.5")}>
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

export function SourceMetricsStrip({
  metrics,
  pointsScore,
  className,
}: {
  metrics: DashboardSourceMetrics;
  pointsScore: number;
  className?: string;
}) {
  return (
    <div className={cn("w-full min-w-0", className)}>
      {/* هاتف: 4 بطاقات في سطرين (2×2) */}
      <div className="grid grid-cols-2 gap-2 md:hidden">
        <article className="rounded-xl border border-blue-200 bg-blue-50/70 px-2 py-2 shadow-sm min-w-0 h-full flex flex-col justify-between">
          <span className="inline-flex self-start items-center rounded-md bg-[#2563EB] px-1.5 py-0.5 text-[10px] font-semibold text-white tracking-wide">
            نقاطك
          </span>
          <div className="mt-2 text-center">
            <p className="text-[9px] leading-none text-blue-800/70">نقاطك هي</p>
            <p className="mt-1 text-xl font-black tabular-nums text-[#2563EB] leading-none">
              {pointsScore}
            </p>
          </div>
        </article>
        {SOURCES.map((src) => (
          <SourceCard
            key={src.key}
            src={src}
            data={metrics[src.key]}
            compact
          />
        ))}
      </div>

      {/* حاسوب: بطاقات المصادر فقط (النقاط مع شريط الترتيب) */}
      <div className="hidden md:grid md:grid-cols-3 md:gap-2.5">
        {SOURCES.map((src) => (
          <SourceCard key={src.key} src={src} data={metrics[src.key]} />
        ))}
      </div>
    </div>
  );
}
