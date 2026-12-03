/**
 * Stable metric source selection — no silent failover on provider failure.
 * Researcher preferred display ≠ institutional evaluation source.
 */

import type {
  BibliometricSource,
  DisplaySourceResolution,
  MetricProvenance,
} from "./types";
import { DEFAULT_DISPLAY_SOURCE_PRIORITY } from "./types";

export type SourceAvailabilityMap = Partial<
  Record<
    BibliometricSource,
    {
      /** True when we have a successful non-stale value set for this source. */
      hasSuccessfulValues: boolean;
      /** True when last attempt failed but prior success exists. */
      isStale?: boolean;
      lastSuccessAt?: string | null;
    }
  >
>;

/**
 * Resolve display source without silently switching away from last success.
 * If preferred/priority source fails, keep lastSuccessfulDisplaySource and mark stale.
 */
export function resolveStableDisplaySource(args: {
  preferredDisplaySource: BibliometricSource | null;
  institutionalEvaluationSource: BibliometricSource | null;
  lastSuccessfulDisplaySource: BibliometricSource | null;
  lastSuccessfulDisplayAt: string | null;
  availability: SourceAvailabilityMap;
  priority?: readonly BibliometricSource[];
}): DisplaySourceResolution {
  const priority = args.priority ?? DEFAULT_DISPLAY_SOURCE_PRIORITY;

  const isFresh = (s: BibliometricSource) =>
    Boolean(args.availability[s]?.hasSuccessfulValues) &&
    !args.availability[s]?.isStale;

  const pickFresh = (wanted: BibliometricSource | null): BibliometricSource | null => {
    if (wanted && isFresh(wanted)) return wanted;
    return null;
  };

  // Institutional source is independent — never overwritten by researcher preference.
  const institutional =
    args.institutionalEvaluationSource &&
    args.availability[args.institutionalEvaluationSource]
      ? args.institutionalEvaluationSource
      : args.institutionalEvaluationSource;

  const preferredFresh = pickFresh(args.preferredDisplaySource);
  if (preferredFresh) {
    return {
      researcherDisplaySource: preferredFresh,
      researcherDisplayIsStale: false,
      lastSuccessfulDisplaySource: preferredFresh,
      lastSuccessfulDisplayAt:
        args.availability[preferredFresh]?.lastSuccessAt ??
        args.lastSuccessfulDisplayAt,
      institutionalEvaluationSource: institutional,
      reason: "preferred_source_fresh",
    };
  }

  // Preferred set but unavailable → keep last success stale (no silent switch)
  if (args.preferredDisplaySource) {
    if (args.lastSuccessfulDisplaySource) {
      return {
        researcherDisplaySource: args.lastSuccessfulDisplaySource,
        researcherDisplayIsStale: true,
        lastSuccessfulDisplaySource: args.lastSuccessfulDisplaySource,
        lastSuccessfulDisplayAt: args.lastSuccessfulDisplayAt,
        institutionalEvaluationSource: institutional,
        reason: "preferred_failed_keep_last_success_stale",
      };
    }
  }

  // Initial selection only when there is no last success yet
  if (!args.lastSuccessfulDisplaySource) {
    for (const s of priority) {
      if (isFresh(s)) {
        return {
          researcherDisplaySource: s,
          researcherDisplayIsStale: false,
          lastSuccessfulDisplaySource: s,
          lastSuccessfulDisplayAt:
            args.availability[s]?.lastSuccessAt ?? new Date().toISOString(),
          institutionalEvaluationSource: institutional,
          reason: `initial_priority_${s}`,
        };
      }
    }
    return {
      researcherDisplaySource: null,
      researcherDisplayIsStale: false,
      lastSuccessfulDisplaySource: null,
      lastSuccessfulDisplayAt: null,
      institutionalEvaluationSource: institutional,
      reason: "no_available_source",
    };
  }

  // Have last success: keep it; mark stale if no longer fresh
  const last = args.lastSuccessfulDisplaySource;
  const stale = !isFresh(last);
  return {
    researcherDisplaySource: last,
    researcherDisplayIsStale: stale,
    lastSuccessfulDisplaySource: last,
    lastSuccessfulDisplayAt: args.lastSuccessfulDisplayAt,
    institutionalEvaluationSource: institutional,
    reason: stale ? "keep_last_success_stale" : "keep_last_success_fresh",
  };
}

export function pickMetricForDisplay(args: {
  providerReported?: MetricProvenance | null;
  locallyCalculated?: MetricProvenance | null;
  preferOrigin?: "PROVIDER_REPORTED" | "LOCALLY_CALCULATED";
}): MetricProvenance | null {
  const prefer = args.preferOrigin ?? "PROVIDER_REPORTED";
  if (prefer === "PROVIDER_REPORTED") {
    return args.providerReported ?? args.locallyCalculated ?? null;
  }
  return args.locallyCalculated ?? args.providerReported ?? null;
}
