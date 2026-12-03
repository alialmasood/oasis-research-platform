/**
 * Historical snapshot policy (no fabricated past).
 * - Capture on meaningful metric change
 * - At most one MONTHLY snapshot per (user, source, calendar month)
 * - Never invent historical values for periods before system activation
 */

import type { BibliometricSource, MetricKey, MetricProvenance } from "./types";

export type SnapshotMetricSet = Partial<
  Record<MetricKey, { value: number | null; origin: string; completeness: string }>
>;

export function metricsMeaningfullyChanged(
  previous: SnapshotMetricSet | null | undefined,
  next: SnapshotMetricSet
): boolean {
  if (!previous) return true;
  const keys = new Set([
    ...Object.keys(previous),
    ...Object.keys(next),
  ]) as Set<MetricKey>;
  for (const key of keys) {
    const a = previous[key];
    const b = next[key];
    if ((a?.value ?? null) !== (b?.value ?? null)) return true;
    if ((a?.origin ?? null) !== (b?.origin ?? null)) return true;
    if ((a?.completeness ?? null) !== (b?.completeness ?? null)) return true;
  }
  return false;
}

export function toSnapshotMetricSet(
  metrics: Partial<Record<MetricKey, MetricProvenance>>
): SnapshotMetricSet {
  const out: SnapshotMetricSet = {};
  for (const [key, prov] of Object.entries(metrics) as Array<
    [MetricKey, MetricProvenance | undefined]
  >) {
    if (!prov) continue;
    out[key] = {
      value: prov.value,
      origin: prov.origin,
      completeness: prov.dataCompleteness,
    };
  }
  return out;
}

export function calendarMonthKey(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function shouldCaptureMonthlySnapshot(args: {
  source: BibliometricSource;
  now: Date;
  existingMonthlyKeysForSource: string[];
}): boolean {
  void args.source;
  const key = calendarMonthKey(args.now);
  return !args.existingMonthlyKeysForSource.includes(key);
}

export type SnapshotPlan = {
  captureChange: boolean;
  captureMonthly: boolean;
  reasons: Array<"METRIC_CHANGE" | "MONTHLY">;
};

export function planSnapshots(args: {
  previous: SnapshotMetricSet | null;
  next: SnapshotMetricSet;
  source: BibliometricSource;
  now: Date;
  existingMonthlyKeysForSource: string[];
}): SnapshotPlan {
  const captureChange = metricsMeaningfullyChanged(args.previous, args.next);
  const captureMonthly = shouldCaptureMonthlySnapshot({
    source: args.source,
    now: args.now,
    existingMonthlyKeysForSource: args.existingMonthlyKeysForSource,
  });
  const reasons: Array<"METRIC_CHANGE" | "MONTHLY"> = [];
  if (captureChange) reasons.push("METRIC_CHANGE");
  if (captureMonthly) reasons.push("MONTHLY");
  return { captureChange, captureMonthly, reasons };
}
