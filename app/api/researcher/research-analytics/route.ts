import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/middleware";
import {
  getIntelligenceMode,
  shouldServeIntelligenceCache,
  isShadowEnabledForUser,
  canUseIntelligenceDashboard,
} from "@/lib/research/intelligence/flags";
import { readResearchAnalytics } from "@/lib/research/intelligence/sync/analyticsReader";
import { resolveExternalProfileMetrics } from "@/lib/research/externalProfileMetrics";
import { prisma } from "@/lib/db";
import { compareLegacyAndIntelligence } from "@/lib/research/intelligence/sync/compare";
import { extractOrcid, extractScopusAuthorId } from "@/lib/research/externalProfileMetrics";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!user.roles.includes("RESEARCHER")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const mode = getIntelligenceMode();
    const cache = await readResearchAnalytics(user.id);

    // CACHE mode (allowlisted only): serve intelligence as primary
    if (shouldServeIntelligenceCache(user.id)) {
      return NextResponse.json({
        mode: "CACHE",
        analytics: cache,
        legacy: null,
        shadowComparison: null,
      });
    }

    // Isolated UI preview (LEGACY default): serve stored analytics only — never wait on providers
    if (
      canUseIntelligenceDashboard(user.id) &&
      !(mode === "SHADOW" && isShadowEnabledForUser(user.id))
    ) {
      return NextResponse.json({
        mode: "UI_PREVIEW",
        analytics: cache,
        legacy: null,
        shadowComparison: null,
        note: "Stored Research Intelligence preview. Page load does not call external providers.",
      });
    }

    // SHADOW: run legacy for comparison but do not change displayed legacy paths
    if (mode === "SHADOW" && isShadowEnabledForUser(user.id)) {
      const legacyStarted = Date.now();
      const [links, profile, localResearch] = await Promise.all([
        prisma.researcherLinks.findUnique({ where: { userId: user.id } }),
        prisma.user.findUnique({
          where: { id: user.id },
          select: { fullNameAr: true, fullNameEn: true, email: true },
        }),
        prisma.research.findMany({
          where: { researcherId: user.id },
          select: {
            title: true,
            year: true,
            doi: true,
            researchUrl: true,
            downloadUrl: true,
            categories: true,
          },
        }),
      ]);

      const legacyMetrics = await resolveExternalProfileMetrics({
        links: links ?? {},
        preferredName:
          profile?.fullNameAr?.trim() ||
          profile?.fullNameEn?.trim() ||
          profile?.email ||
          null,
        officialEmail: profile?.email ?? null,
        localPublications: localResearch,
      });

      const oasis = cache.sources.find(
        (s) => (s as { source?: string }).source === "OASIS_CALCULATED"
      ) as
        | {
            locallyCalculated?: Record<
              string,
              { value: number | null } | undefined
            >;
          }
        | undefined;

      const comparison = compareLegacyAndIntelligence(
        {
          publications: legacyMetrics.publications,
          hIndex: legacyMetrics.hIndex,
          citations: legacyMetrics.citedByCount,
          i10Index: legacyMetrics.i10Index,
          durationMs: Date.now() - legacyStarted,
        },
        {
          publications:
            oasis?.locallyCalculated?.PUBLICATIONS_COUNT?.value ?? null,
          hIndex: oasis?.locallyCalculated?.H_INDEX?.value ?? null,
          citations: oasis?.locallyCalculated?.CITATIONS_COUNT?.value ?? null,
          i10Index: oasis?.locallyCalculated?.I10_INDEX?.value ?? null,
          duplicateWorksEstimate: 0,
          unknownCitations: cache.profile.completeness.unknownCitationsCount,
          sourceAvailability: Object.fromEntries(
            cache.sourceStates.map((s) => [s.source, s.availability])
          ),
          dataCompleteness: String(
            cache.profile.completeness.citationCoveragePercent
          ),
          durationMs: cache.meta.durationMs,
        }
      );

      return NextResponse.json({
        mode: "SHADOW",
        analytics: cache,
        legacy: {
          orcid: extractOrcid(links?.orcid),
          scopusAuthorId: extractScopusAuthorId(links?.scopus),
          publications: legacyMetrics.publications,
          hIndex: legacyMetrics.hIndex,
          citations: legacyMetrics.citedByCount,
          i10Index: legacyMetrics.i10Index,
        },
        shadowComparison: comparison,
        note: "SHADOW does not replace legacy UI/API defaults.",
      });
    }

    // LEGACY default: expose cache foundation if present, without switching defaults
    return NextResponse.json({
      mode: "LEGACY",
      analytics: cache,
      legacy: null,
      shadowComparison: null,
      note: "Default LEGACY mode. Existing external-metrics remains authoritative for UI.",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "research_analytics_failed";
    console.error("[research-analytics]", message, err);
    // Surface real failure — never mask with empty/zero payloads
    return NextResponse.json(
      {
        error: "research_analytics_failed",
        message: message.slice(0, 500),
      },
      { status: 500 }
    );
  }
}
