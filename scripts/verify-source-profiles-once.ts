/**
 * One-shot external verification for simplified source profiles.
 * Does not touch production DB. Prints sanitized status only (no secrets).
 */
import "dotenv/config";
import { fetchOrcidSource } from "../lib/research/sourceProfiles/clients/orcid";
import { fetchScopusSource } from "../lib/research/sourceProfiles/clients/scopus";
import { fetchClarivateSource } from "../lib/research/sourceProfiles/clients/clarivate";

async function main() {
  const orcid = process.env.VERIFY_ORCID || "0000-0002-1825-0097";
  // Default public demo author id only for entitlement probing — not hardcoded in app code paths.
  const scopusId = process.env.VERIFY_SCOPUS_AUTHOR_ID || "7004212771";
  const wosRid = process.env.VERIFY_WOS_RID || "A-1009-2008";

  console.log("=== ORCID Public API ===");
  const orcidResult = await fetchOrcidSource(orcid);
  console.log({
    status: orcidResult.status,
    errorCode: orcidResult.errorCode,
    totalWorks:
      orcidResult.payload?.source === "ORCID"
        ? orcidResult.payload.totalWorks
        : null,
    sampleTitle:
      orcidResult.payload?.source === "ORCID"
        ? orcidResult.payload.works[0]?.title ?? null
        : null,
  });

  console.log("=== Scopus Author Retrieval METRICS ===");
  if (!scopusId) {
    console.log({
      status: "SKIPPED",
      reason: "Set VERIFY_SCOPUS_AUTHOR_ID to run a live Scopus check",
      hasApiKey: Boolean(
        process.env.SCOPUS_API_KEY || process.env.ELSEVIER_API_KEY
      ),
    });
  } else {
    const scopusResult = await fetchScopusSource(scopusId);
    console.log({
      status: scopusResult.status,
      errorCode: scopusResult.errorCode,
      errorMessage: scopusResult.errorMessage,
      hIndex:
        scopusResult.payload?.source === "SCOPUS"
          ? scopusResult.payload.hIndex
          : null,
      documentsCount:
        scopusResult.payload?.source === "SCOPUS"
          ? scopusResult.payload.documentsCount
          : null,
    });
  }

  console.log("=== Clarivate Researcher API ===");
  const wosResult = await fetchClarivateSource(wosRid);
  console.log({
    status: wosResult.status,
    errorCode: wosResult.errorCode,
    errorMessage: wosResult.errorMessage,
    hasApiKey: Boolean(
      process.env.CLARIVATE_API_KEY ||
        process.env.WOS_RESEARCHER_API_KEY ||
        process.env.WEB_OF_SCIENCE_API_KEY
    ),
    hIndex:
      wosResult.payload?.source === "WEB_OF_SCIENCE"
        ? wosResult.payload.core.hIndex
        : null,
  });
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
