import { randomUUID } from "crypto";
import {
  extractGoogleScholarUserId,
  extractOrcid,
  extractResearchGateProfileSlug,
  extractScopusAuthorId,
  extractWebOfScienceResearcherId,
} from "@/lib/research/externalProfileMetrics";
import { prisma } from "@/lib/db";
import {
  getSourceProfileCacheTtlMs,
  getSourceProfileManualCooldownMs,
  getScopusScreenshotOcrTtlMs,
  getResearchGateScreenshotTtlMs,
  getGoogleScholarScreenshotTtlMs,
  getWosScreenshotOcrTtlMs,
  isScopusScreenshotOcrEnabled,
  isResearchGateSourceEnabled,
  isResearchGateScreenshotEnabled,
  isGoogleScholarScreenshotEnabled,
  isWosScreenshotOcrEnabled,
} from "./flags";
import {
  readSourceCache,
  releaseSourceLock,
  tryAcquireSourceLock,
  writeSourceCache,
  toSourceView,
} from "./cache";
import { fetchOrcidSource } from "./clients/orcid";
import { fetchScopusSource } from "./clients/scopus";
import { fetchClarivateSource } from "./clients/clarivate";
import { fetchResearchGateSource } from "./clients/researchgate";
import { fetchGoogleScholarSource } from "./clients/googleScholar";
import {
  isRetryableCaptureFailure,
  logCaptureEvent,
} from "./captureRuntime";
import {
  mergeScreenshotOcrMetrics,
  runScopusScreenshotOcrAttempt,
  type ScopusOcrMetrics,
} from "./scopusScreenshotOcr";
import {
  emptyClarivatePayload,
  mergeWosDomMetrics,
  runWosScreenshotDom,
} from "./wosScreenshotOcr";
import {
  emptyResearchGatePayload,
  mergeResearchGateDomMetrics,
  runResearchGateScreenshotDomAttempt,
  type ResearchGateDomMetrics,
} from "./researchGateScreenshot";
import {
  emptyGoogleScholarPayload,
  mergeGoogleScholarDomMetrics,
  runGoogleScholarScreenshotDomAttempt,
  type GoogleScholarDomMetrics,
} from "./googleScholarScreenshot";
import type {
  ClarivatePayload,
  FetchOutcome,
  GoogleScholarPayload,
  IndependentSource,
  ResearchGatePayload,
  SourcePayload,
  SourceProfileView,
} from "./types";

function linkText(value?: string | null): string {
  return (value || "").trim();
}

/** Immediately hide previous author metrics when the WoS/Scopus/ORCID id changes. */
async function stageIdentityChange(args: {
  userId: string;
  source: IndependentSource;
  previousId: string | null;
  nextId: string | null;
}): Promise<void> {
  if (!args.nextId) {
    await writeSourceCache({
      userId: args.userId,
      source: args.source,
      externalId: "",
      status: "MISSING_LINK",
      payload: {},
      errorCode: "MISSING_LINK",
      errorMessage: "لم تتم إضافة رابط هذا المصدر في الروابط البحثية.",
      fetchedAt: null,
      expiresAt: null,
      lockOwnerToken: "",
    });
    return;
  }

  if (args.previousId && args.previousId === args.nextId) {
    // Same id, raw URL may have changed — expire so UI shows STALE and sync refreshes.
    const existing = await readSourceCache(args.userId, args.source);
    if (existing?.externalId === args.nextId) {
      const stagedPayload: SourcePayload | Record<string, never> =
        existing.payload != null &&
        typeof existing.payload === "object" &&
        !Array.isArray(existing.payload) &&
        "source" in existing.payload
          ? (existing.payload as SourcePayload)
          : {};
      await writeSourceCache({
        userId: args.userId,
        source: args.source,
        externalId: args.nextId,
        status: existing.status as
          | "READY"
          | "STALE"
          | "UNAVAILABLE"
          | "MISSING_LINK",
        payload: stagedPayload,
        errorCode: existing.errorCode,
        errorMessage: existing.errorMessage,
        fetchedAt: existing.fetchedAt,
        expiresAt: new Date(0),
        lockOwnerToken: "",
      });
    }
    return;
  }

  // Different researcher id — never keep the previous author's payload.
  const pendingPayload =
    args.source === "RESEARCHGATE"
      ? emptyResearchGatePayload(args.nextId, "pending_link_change")
      : args.source === "GOOGLE_SCHOLAR"
        ? emptyGoogleScholarPayload(args.nextId, "pending_link_change")
        : args.source === "WEB_OF_SCIENCE"
          ? emptyClarivatePayload(args.nextId, "pending_link_change")
          : {};
  await writeSourceCache({
    userId: args.userId,
    source: args.source,
    externalId: args.nextId,
    status: "STALE",
    payload: pendingPayload,
    errorCode: "IDENTITY_CHANGED",
    errorMessage: "تغيّر رابط المصدر — جارٍ جلب البيانات الجديدة.",
    fetchedAt: null,
    expiresAt: null,
    lockOwnerToken: "",
  });
}

export function resolveExternalId(
  source: IndependentSource,
  links: {
    orcid?: string | null;
    scopus?: string | null;
    webOfScience?: string | null;
    researchGate?: string | null;
    googleScholar?: string | null;
  }
): string | null {
  if (source === "ORCID") return extractOrcid(links.orcid);
  if (source === "SCOPUS") return extractScopusAuthorId(links.scopus);
  if (source === "RESEARCHGATE") {
    return extractResearchGateProfileSlug(links.researchGate);
  }
  if (source === "GOOGLE_SCHOLAR") {
    return extractGoogleScholarUserId(links.googleScholar);
  }
  return extractWebOfScienceResearcherId(links.webOfScience);
}

async function runFetch(
  source: IndependentSource,
  externalId: string
): Promise<FetchOutcome> {
  if (source === "ORCID") return fetchOrcidSource(externalId);
  if (source === "SCOPUS") return fetchScopusSource(externalId);
  if (source === "RESEARCHGATE") return fetchResearchGateSource(externalId);
  if (source === "GOOGLE_SCHOLAR") return fetchGoogleScholarSource(externalId);
  return fetchClarivateSource(externalId);
}

export async function syncIndependentSource(args: {
  userId: string;
  source: IndependentSource;
  trigger: "MANUAL" | "LINK_CHANGED" | "TTL";
  force?: boolean;
}): Promise<{
  ok: boolean;
  reason?: string;
  view: SourceProfileView;
}> {
  if (args.source === "RESEARCHGATE" && !isResearchGateSourceEnabled()) {
    return {
      ok: false,
      reason: "feature_disabled",
      view: {
        source: "RESEARCHGATE",
        externalId: null,
        profileUrl: null,
        status: "UNAVAILABLE",
        syncing: false,
        fetchedAt: null,
        expiresAt: null,
        errorCode: "RESEARCHGATE_DISABLED",
        errorMessage: "مصدر ResearchGate معطّل مؤقتاً.",
        payload: null,
      },
    };
  }

  const links = await prisma.researcherLinks.findUnique({
    where: { userId: args.userId },
    select: {
      orcid: true,
      scopus: true,
      webOfScience: true,
      researchGate: true,
      googleScholar: true,
    },
  });
  const externalId = resolveExternalId(args.source, links ?? {});

  if (!externalId) {
    await writeSourceCache({
      userId: args.userId,
      source: args.source,
      externalId: "",
      status: "MISSING_LINK",
      payload: {},
      errorCode: "MISSING_LINK",
      errorMessage: "لم تتم إضافة رابط هذا المصدر في الروابط البحثية.",
      fetchedAt: null,
      expiresAt: null,
      lockOwnerToken: "",
    });
    return {
      ok: false,
      reason: "missing_link",
      view: {
        source: args.source,
        externalId: null,
        profileUrl: null,
        status: "MISSING_LINK",
        syncing: false,
        fetchedAt: null,
        expiresAt: null,
        errorCode: "MISSING_LINK",
        errorMessage: "لم تتم إضافة رابط هذا المصدر في الروابط البحثية.",
        payload: null,
      },
    };
  }

  const existing = await readSourceCache(args.userId, args.source);
  // Cooldown only after a successful READY capture — failed/unavailable rows
  // must remain immediately retriable (otherwise 429 blocks recovery forever).
  const lastCaptureOk =
    existing?.status === "READY" &&
    existing.payload &&
    typeof existing.payload === "object" &&
    (existing.payload as { metricsSource?: string }).metricsSource ===
      "screenshot_dom";
  if (
    !args.force &&
    args.trigger === "MANUAL" &&
    lastCaptureOk &&
    existing?.externalId === externalId &&
    existing.fetchedAt &&
    Date.now() - existing.fetchedAt.getTime() < getSourceProfileManualCooldownMs()
  ) {
    const view = toSourceView(existing, externalId)!;
    return { ok: false, reason: "manual_cooldown", view: { ...view, source: args.source } };
  }

  const lockOwnerToken = randomUUID();
  const ocrLikely =
    (args.source === "SCOPUS" && isScopusScreenshotOcrEnabled()) ||
    (args.source === "RESEARCHGATE" && isResearchGateScreenshotEnabled()) ||
    (args.source === "GOOGLE_SCHOLAR" && isGoogleScholarScreenshotEnabled()) ||
    (args.source === "WEB_OF_SCIENCE" && isWosScreenshotOcrEnabled());
  const lock = await tryAcquireSourceLock({
    userId: args.userId,
    source: args.source,
    externalId,
    lockOwnerToken,
    // Page capture can take ~40–90s on a headed browser.
    lockTtlMs: ocrLikely ? 180_000 : 120_000,
  });
  if (lock === "busy") {
    const busy = toSourceView(existing, externalId);
    return {
      ok: false,
      reason: "sync_in_progress",
      view: busy
        ? { ...busy, source: args.source, syncing: true, status: "SYNCING" }
        : {
            source: args.source,
            externalId,
            profileUrl: null,
            status: "SYNCING",
            syncing: true,
            fetchedAt: null,
            expiresAt: null,
            errorCode: null,
            errorMessage: "تحديث المصدر جارٍ.",
            payload: null,
          },
    };
  }

  try {
    let outcome = await runFetch(args.source, externalId);

    // Fallback: when Author Retrieval metrics are missing, extract Preview page as TXT/DOM.
    if (
      args.source === "SCOPUS" &&
      outcome.payload?.source === "SCOPUS" &&
      outcome.payload.metricsSource === "unavailable"
    ) {
      let ocrMetrics: ScopusOcrMetrics | null = null;

      let lastFailure: Awaited<
        ReturnType<typeof runScopusScreenshotOcrAttempt>
      > | null = null;

      if (isScopusScreenshotOcrEnabled()) {
        logCaptureEvent("source_sync", "scopus_capture_begin", {
          userId: args.userId,
          externalId,
          trigger: args.trigger,
          apiErrorCode: outcome.errorCode,
          nodeEnv: process.env.NODE_ENV || null,
          platform: process.platform,
          profilesEnabled: true,
          scopusCaptureEnabled: isScopusScreenshotOcrEnabled(),
          imageOcrFallback:
            (process.env.SCOPUS_OCR_IMAGE_FALLBACK || "").trim().toLowerCase() ===
              "true" ||
            (process.env.SCOPUS_OCR_IMAGE_FALLBACK || "").trim() === "1",
          hasDisplay: Boolean((process.env.DISPLAY || "").trim()),
        });
        const first = await runScopusScreenshotOcrAttempt(externalId);
        if (first.ok) {
          ocrMetrics = first.metrics;
        } else {
          lastFailure = first;
          // Retry only for transient failures — never on access_denied/policy/deps.
          if (isRetryableCaptureFailure(first.failure)) {
            const second = await runScopusScreenshotOcrAttempt(externalId);
            if (second.ok) {
              ocrMetrics = second.metrics;
              lastFailure = null;
            } else {
              lastFailure = second;
            }
          }
        }
        if (!ocrMetrics && lastFailure && !lastFailure.ok) {
          logCaptureEvent("source_sync", "scopus_capture_failed", {
            userId: args.userId,
            externalId,
            kind: lastFailure.failure.kind,
            stage: lastFailure.failure.stage,
            httpStatus: lastFailure.failure.httpStatus ?? null,
            detail: lastFailure.failure.detail,
            retryable: lastFailure.failure.retryable,
          });
        }
      }

      // TTL only: keep serving last OCR values when a background refresh fails.
      // MANUAL / LINK_CHANGED must not rewrite old numbers as a fresh success.
      let scopusOcrFromCache = false;
      if (!ocrMetrics && args.trigger === "TTL" && existing?.externalId === externalId) {
        const prev =
          existing.payload &&
          typeof existing.payload === "object" &&
          (existing.payload as { source?: string }).source === "SCOPUS"
            ? (existing.payload as import("./types").ScopusPayload)
            : null;
        if (
          (prev?.metricsSource === "screenshot_ocr" ||
            prev?.metricsSource === "screenshot_dom") &&
          prev.citationsCount.available &&
          prev.citationsCount.value != null &&
          prev.documentsCount.available &&
          prev.documentsCount.value != null &&
          prev.hIndex.available &&
          prev.hIndex.value != null
        ) {
          scopusOcrFromCache = true;
          ocrMetrics = {
            citations: prev.citationsCount.value,
            documents: prev.documentsCount.value,
            hIndex: prev.hIndex.value,
            citingDocuments:
              prev.citingDocumentsCount.available &&
              prev.citingDocumentsCount.value != null
                ? prev.citingDocumentsCount.value
                : null,
          };
        }
      }

      if (ocrMetrics) {
        const merged = mergeScreenshotOcrMetrics(outcome.payload, ocrMetrics);
        const keepDocsPartial =
          outcome.errorCode === "DOCUMENTS_PARTIAL" ||
          Boolean(merged.documentsError);
        outcome = {
          status: "READY",
          externalId: outcome.externalId || externalId,
          errorCode: keepDocsPartial ? "DOCUMENTS_PARTIAL" : null,
          errorMessage: keepDocsPartial ? merged.documentsError : null,
          payload: merged,
        };
        if (scopusOcrFromCache) {
          // Do not extend TTL — return previous row as-is.
          await releaseSourceLock({
            userId: args.userId,
            source: args.source,
            lockOwnerToken,
          });
          const view = toSourceView(existing, externalId)!;
          return {
            ok: false,
            reason: "ocr_failed_kept_previous",
            view: { ...view, source: args.source },
          };
        }
      } else if (isScopusScreenshotOcrEnabled()) {
        const failKind =
          lastFailure && !lastFailure.ok ? lastFailure.failure.kind : "unknown";
        const note =
          failKind === "access_denied"
            ? "تعذّر الوصول إلى صفحة Scopus Preview (403/429/CAPTCHA). لم تُجرَ أي محاولة تجاوز."
            : failKind === "browser_launch"
              ? "تعذّر تشغيل متصفح الالتقاط على الخادم. تحقق من Playwright/Chromium وDISPLAY."
              : failKind === "missing_deps"
                ? "اعتماديات الالتقاط غير مكتملة على الخادم (playwright/lib-ocr)."
                : "تعذّر استخراج Citations/Documents/h-index من لقطة Scopus. أعد المحاولة لاحقاً.";
        if (!outcome.payload.notes.includes(note)) {
          outcome.payload.notes = [...outcome.payload.notes, note];
        }
        // Never overwrite previously good screenshot metrics with empty API metrics.
        if (
          existing?.externalId === externalId &&
          existing.payload &&
          typeof existing.payload === "object" &&
          (existing.payload as { source?: string }).source === "SCOPUS" &&
          ((existing.payload as import("./types").ScopusPayload).metricsSource ===
            "screenshot_ocr" ||
            (existing.payload as import("./types").ScopusPayload)
              .metricsSource === "screenshot_dom")
        ) {
          await releaseSourceLock({
            userId: args.userId,
            source: args.source,
            lockOwnerToken,
          });
          const view = toSourceView(existing, externalId)!;
          return {
            ok: false,
            reason: "ocr_failed_kept_previous",
            view: { ...view, source: args.source },
          };
        }
      }
    }

    // ResearchGate: capture profile header metrics (no public API).
    if (
      args.source === "RESEARCHGATE" &&
      outcome.payload?.source === "RESEARCHGATE" &&
      outcome.payload.metricsSource === "unavailable"
    ) {
      let domMetrics: ResearchGateDomMetrics | null = null;
      let liveDomOk = false;

      if (isResearchGateScreenshotEnabled()) {
        logCaptureEvent("source_sync", "rg_capture_begin", {
          userId: args.userId,
          externalId,
          trigger: args.trigger,
        });
        const first = await runResearchGateScreenshotDomAttempt(externalId);
        if (first.ok) {
          domMetrics = first.metrics;
        } else if (isRetryableCaptureFailure(first.failure)) {
          const second = await runResearchGateScreenshotDomAttempt(externalId);
          if (second.ok) domMetrics = second.metrics;
          else {
            logCaptureEvent("source_sync", "rg_capture_failed", {
              userId: args.userId,
              externalId,
              kind: second.failure.kind,
              stage: second.failure.stage,
              detail: second.failure.detail,
            });
          }
        } else {
          logCaptureEvent("source_sync", "rg_capture_failed", {
            userId: args.userId,
            externalId,
            kind: first.failure.kind,
            stage: first.failure.stage,
            detail: first.failure.detail,
          });
        }
        liveDomOk = Boolean(domMetrics);
      }

      if (
        !domMetrics &&
        args.trigger === "TTL" &&
        existing?.externalId === externalId
      ) {
        const prev =
          existing.payload &&
          typeof existing.payload === "object" &&
          (existing.payload as { source?: string }).source === "RESEARCHGATE"
            ? (existing.payload as ResearchGatePayload)
            : null;
        if (prev?.metricsSource === "screenshot_dom") {
          domMetrics = {
            researchInterestScore: prev.researchInterestScore.value,
            citations: prev.citations.value,
            hIndex: prev.hIndex.value,
            reads: prev.reads?.value ?? null,
            researchItemsCount: prev.researchItemsCount.value,
            displayName: prev.displayName,
            affiliation: prev.affiliation ?? null,
            position: prev.position ?? null,
            verified: Boolean(prev.verified),
            items: Array.isArray(prev.items) ? prev.items : [],
            itemsTruncated: Boolean(prev.itemsTruncated),
          };
        }
      }

      if (domMetrics && liveDomOk) {
        const merged = mergeResearchGateDomMetrics(outcome.payload, domMetrics);
        outcome = {
          status: "READY",
          externalId: outcome.externalId || externalId,
          errorCode: null,
          errorMessage: null,
          payload: merged,
        };
      } else if (domMetrics && !liveDomOk && args.trigger === "TTL") {
        await releaseSourceLock({
          userId: args.userId,
          source: args.source,
          lockOwnerToken,
        });
        const view = toSourceView(existing, externalId)!;
        return {
          ok: false,
          reason: "dom_failed_kept_previous",
          view: { ...view, source: args.source },
        };
      } else if (isResearchGateScreenshotEnabled()) {
        const note =
          "ResearchGate يطلب تحققاً بشرياً (Verification/CAPTCHA) ولا يمكن تجاوزه آلياً. أبقِ آخر بيانات ناجحة، أو أدخل جلسة يدوية مرة واحدة على الخادم (--wait-human)، أو ازرع من Save-as-TXT.";
        if (!outcome.payload.notes.includes(note)) {
          outcome.payload.notes = [...outcome.payload.notes, note];
        }
        if (
          args.trigger !== "TTL" &&
          existing?.externalId === externalId &&
          existing.payload &&
          typeof existing.payload === "object" &&
          (existing.payload as { source?: string }).source === "RESEARCHGATE" &&
          (existing.payload as ResearchGatePayload).metricsSource ===
            "screenshot_dom"
        ) {
          await releaseSourceLock({
            userId: args.userId,
            source: args.source,
            lockOwnerToken,
          });
          const view = toSourceView(existing, externalId)!;
          return {
            ok: false,
            reason: "dom_failed_kept_previous",
            view: { ...view, source: args.source },
          };
        }
      }
    }

    // Google Scholar: capture citations profile metrics + publications.
    if (
      args.source === "GOOGLE_SCHOLAR" &&
      outcome.payload?.source === "GOOGLE_SCHOLAR" &&
      outcome.payload.metricsSource === "unavailable"
    ) {
      let domMetrics: GoogleScholarDomMetrics | null = null;
      let liveDomOk = false;

      if (isGoogleScholarScreenshotEnabled()) {
        logCaptureEvent("source_sync", "gs_capture_begin", {
          userId: args.userId,
          externalId,
          trigger: args.trigger,
        });
        const first = await runGoogleScholarScreenshotDomAttempt(externalId);
        if (first.ok) {
          domMetrics = first.metrics;
        } else if (isRetryableCaptureFailure(first.failure)) {
          const second = await runGoogleScholarScreenshotDomAttempt(externalId);
          if (second.ok) domMetrics = second.metrics;
          else {
            logCaptureEvent("source_sync", "gs_capture_failed", {
              userId: args.userId,
              externalId,
              kind: second.failure.kind,
              stage: second.failure.stage,
              detail: second.failure.detail,
            });
          }
        } else {
          logCaptureEvent("source_sync", "gs_capture_failed", {
            userId: args.userId,
            externalId,
            kind: first.failure.kind,
            stage: first.failure.stage,
            detail: first.failure.detail,
          });
        }
        liveDomOk = Boolean(domMetrics);
      }

      if (
        !domMetrics &&
        args.trigger === "TTL" &&
        existing?.externalId === externalId
      ) {
        const prev =
          existing.payload &&
          typeof existing.payload === "object" &&
          (existing.payload as { source?: string }).source === "GOOGLE_SCHOLAR"
            ? (existing.payload as GoogleScholarPayload)
            : null;
        if (prev?.metricsSource === "screenshot_dom") {
          domMetrics = {
            displayName: prev.displayName,
            affiliation: prev.affiliation,
            verifiedEmail: prev.verifiedEmail,
            interests: prev.interests,
            citationsAll: prev.citationsAll.value,
            citationsRecent: prev.citationsRecent.value,
            hIndexAll: prev.hIndexAll.value,
            hIndexRecent: prev.hIndexRecent.value,
            i10IndexAll: prev.i10IndexAll.value,
            i10IndexRecent: prev.i10IndexRecent.value,
            citationsByYear: prev.citationsByYear,
            publications: prev.publications,
            publicationsTruncated: prev.publicationsTruncated,
          };
        }
      }

      if (domMetrics && liveDomOk) {
        const merged = mergeGoogleScholarDomMetrics(
          outcome.payload,
          domMetrics
        );
        outcome = {
          status: "READY",
          externalId: outcome.externalId || externalId,
          errorCode: null,
          errorMessage: null,
          payload: merged,
        };
      } else if (domMetrics && !liveDomOk && args.trigger === "TTL") {
        await releaseSourceLock({
          userId: args.userId,
          source: args.source,
          lockOwnerToken,
        });
        const view = toSourceView(existing, externalId)!;
        return {
          ok: false,
          reason: "dom_failed_kept_previous",
          view: { ...view, source: args.source },
        };
      } else if (isGoogleScholarScreenshotEnabled()) {
        const note =
          "تعذّر استخراج مؤشرات Google Scholar من الصفحة (حظر أو عرض فارغ). أعد المحاولة لاحقاً.";
        if (!outcome.payload.notes.includes(note)) {
          outcome.payload.notes = [...outcome.payload.notes, note];
        }
        if (
          args.trigger !== "TTL" &&
          existing?.externalId === externalId &&
          existing.payload &&
          typeof existing.payload === "object" &&
          (existing.payload as { source?: string }).source ===
            "GOOGLE_SCHOLAR" &&
          (existing.payload as GoogleScholarPayload).metricsSource ===
            "screenshot_dom"
        ) {
          await releaseSourceLock({
            userId: args.userId,
            source: args.source,
            lockOwnerToken,
          });
          const view = toSourceView(existing, externalId)!;
          return {
            ok: false,
            reason: "dom_failed_kept_previous",
            view: { ...view, source: args.source },
          };
        }
      }
    }

    // Fallback: WoS Metrics page DOM capture when Researcher API is unavailable (legacy).
    if (
      args.source === "WEB_OF_SCIENCE" &&
      outcome.payload?.source === "WEB_OF_SCIENCE" &&
      outcome.payload.metricsSource === "unavailable"
    ) {
      let domMetrics = null as
        | Awaited<ReturnType<typeof runWosScreenshotDom>>
        | null;
      let liveDomOk = false;

      if (isWosScreenshotOcrEnabled()) {
        domMetrics = await runWosScreenshotDom(externalId);
        if (!domMetrics) {
          domMetrics = await runWosScreenshotDom(externalId);
        }
        liveDomOk = Boolean(domMetrics);
      }

      // TTL background only — never recycle old author metrics after link/manual refresh.
      if (
        !domMetrics &&
        args.trigger === "TTL" &&
        existing?.externalId === externalId
      ) {
        const prev =
          existing.payload &&
          typeof existing.payload === "object" &&
          (existing.payload as { source?: string }).source === "WEB_OF_SCIENCE"
            ? (existing.payload as ClarivatePayload)
            : null;
        if (prev?.metricsSource === "screenshot_dom") {
          domMetrics = {
            displayName: prev.displayName,
            affiliation: prev.affiliation,
            researcherId: prev.researcherId,
            orcid: prev.orcid,
            core: {
              hIndex: prev.core.hIndex.value,
              publications: prev.core.publications.value,
              sumTimesCited: prev.core.sumTimesCited.value,
              citingArticles: prev.core.citingArticles.value,
              sumTimesCitedWithoutSelf: prev.core.sumTimesCitedWithoutSelf.value,
              citingArticlesWithoutSelf:
                prev.core.citingArticlesWithoutSelf.value,
              sumTimesCitedByPatents: prev.core.sumTimesCitedByPatents.value,
              citingPatents: prev.core.citingPatents.value,
              sumTimesCitedByPolicy: prev.core.sumTimesCitedByPolicy.value,
              citingPolicyDocuments: prev.core.citingPolicyDocuments.value,
            },
            profileSummary: {
              totalDocuments: prev.profileSummary.totalDocuments.value,
              publicationsIndexedInWos:
                prev.profileSummary.publicationsIndexedInWos.value,
              coreCollectionPublications:
                prev.profileSummary.coreCollectionPublications.value,
              preprints: prev.profileSummary.preprints.value,
              dissertationsOrTheses:
                prev.profileSummary.dissertationsOrTheses.value,
              nonIndexedPublications:
                prev.profileSummary.nonIndexedPublications.value,
              verifiedPeerReviews: prev.profileSummary.verifiedPeerReviews.value,
              verifiedEditorRecords:
                prev.profileSummary.verifiedEditorRecords.value,
              awardedGrants: prev.profileSummary.awardedGrants.value,
            },
            documents: Array.isArray(prev.documents) ? prev.documents : [],
            documentsTruncated: Boolean(prev.documentsTruncated),
          };
        }
      }

      if (domMetrics && liveDomOk) {
        const merged = mergeWosDomMetrics(outcome.payload, domMetrics);
        outcome = {
          status: "READY",
          externalId: outcome.externalId || externalId,
          errorCode: null,
          errorMessage: null,
          payload: merged,
        };
      } else if (domMetrics && !liveDomOk && args.trigger === "TTL") {
        // Keep previous TTL values without rewriting fetchedAt/expiresAt.
        await releaseSourceLock({
          userId: args.userId,
          source: args.source,
          lockOwnerToken,
        });
        const view = toSourceView(existing, externalId)!;
        return {
          ok: false,
          reason: "dom_failed_kept_previous",
          view: { ...view, source: args.source },
        };
      } else if (isWosScreenshotOcrEnabled()) {
        const note =
          "تعذّر استخراج Metrics من صفحة Web of Science (حظر أو عرض فارغ). أعد المحاولة لاحقاً.";
        if (!outcome.payload.apiNotes.includes(note)) {
          outcome.payload.apiNotes = [...outcome.payload.apiNotes, note];
        }
        // Manual / link change: keep previous same-id cache, do not refresh TTL.
        if (
          args.trigger !== "TTL" &&
          existing?.externalId === externalId &&
          existing.payload &&
          typeof existing.payload === "object" &&
          (existing.payload as { source?: string }).source === "WEB_OF_SCIENCE" &&
          (existing.payload as ClarivatePayload).metricsSource ===
            "screenshot_dom"
        ) {
          await releaseSourceLock({
            userId: args.userId,
            source: args.source,
            lockOwnerToken,
          });
          const view = toSourceView(existing, externalId)!;
          return {
            ok: false,
            reason: "dom_failed_kept_previous",
            view: { ...view, source: args.source },
          };
        }
      }
    }

    const now = new Date();
    const usedScopusPreviewCapture =
      outcome.payload?.source === "SCOPUS" &&
      (outcome.payload.metricsSource === "screenshot_ocr" ||
        outcome.payload.metricsSource === "screenshot_dom");
    const usedRgDom =
      outcome.payload?.source === "RESEARCHGATE" &&
      outcome.payload.metricsSource === "screenshot_dom";
    const usedGsDom =
      outcome.payload?.source === "GOOGLE_SCHOLAR" &&
      outcome.payload.metricsSource === "screenshot_dom";
    const usedWosDom =
      outcome.payload?.source === "WEB_OF_SCIENCE" &&
      outcome.payload.metricsSource === "screenshot_dom";
    const ttl = usedScopusPreviewCapture
      ? getScopusScreenshotOcrTtlMs()
      : usedRgDom
        ? getResearchGateScreenshotTtlMs()
        : usedGsDom
          ? getGoogleScholarScreenshotTtlMs()
          : usedWosDom
            ? getWosScreenshotOcrTtlMs()
            : getSourceProfileCacheTtlMs();
    await writeSourceCache({
      userId: args.userId,
      source: args.source,
      externalId: outcome.externalId || externalId,
      status: outcome.status,
      payload: outcome.payload ?? {},
      errorCode: outcome.errorCode,
      errorMessage: outcome.errorMessage,
      fetchedAt: outcome.status === "READY" ? now : outcome.payload ? now : null,
      expiresAt:
        outcome.status === "READY" ? new Date(now.getTime() + ttl) : null,
      lockOwnerToken,
    });

    const row = await readSourceCache(args.userId, args.source);
    const view = toSourceView(row, externalId)!;
    return {
      ok: outcome.status === "READY",
      reason: outcome.errorCode ?? undefined,
      view: { ...view, source: args.source },
    };
  } catch (err) {
    await releaseSourceLock({
      userId: args.userId,
      source: args.source,
      lockOwnerToken,
    });
    throw err;
  }
}

/** Sync sources whose normalized IDs or raw URLs changed. */
export async function syncChangedSourceLinks(args: {
  userId: string;
  previous: {
    orcid?: string | null;
    scopus?: string | null;
    webOfScience?: string | null;
    researchGate?: string | null;
    googleScholar?: string | null;
  };
  next: {
    orcid?: string | null;
    scopus?: string | null;
    webOfScience?: string | null;
    researchGate?: string | null;
    googleScholar?: string | null;
  };
}): Promise<IndependentSource[]> {
  const changed: IndependentSource[] = [];
  const pairs: Array<{
    source: IndependentSource;
    before: string | null;
    after: string | null;
    rawChanged: boolean;
  }> = [
    {
      source: "ORCID",
      before: extractOrcid(args.previous.orcid),
      after: extractOrcid(args.next.orcid),
      rawChanged:
        linkText(args.previous.orcid) !== linkText(args.next.orcid),
    },
    {
      source: "SCOPUS",
      before: extractScopusAuthorId(args.previous.scopus),
      after: extractScopusAuthorId(args.next.scopus),
      rawChanged:
        linkText(args.previous.scopus) !== linkText(args.next.scopus),
    },
    {
      source: "RESEARCHGATE",
      before: extractResearchGateProfileSlug(args.previous.researchGate),
      after: extractResearchGateProfileSlug(args.next.researchGate),
      rawChanged:
        linkText(args.previous.researchGate) !==
        linkText(args.next.researchGate),
    },
    {
      source: "GOOGLE_SCHOLAR",
      before: extractGoogleScholarUserId(args.previous.googleScholar),
      after: extractGoogleScholarUserId(args.next.googleScholar),
      rawChanged:
        linkText(args.previous.googleScholar) !==
        linkText(args.next.googleScholar),
    },
    {
      source: "WEB_OF_SCIENCE",
      before: extractWebOfScienceResearcherId(args.previous.webOfScience),
      after: extractWebOfScienceResearcherId(args.next.webOfScience),
      rawChanged:
        linkText(args.previous.webOfScience) !==
        linkText(args.next.webOfScience),
    },
  ];

  for (const { source, before, after, rawChanged } of pairs) {
    if (source === "RESEARCHGATE" && !isResearchGateSourceEnabled()) {
      continue;
    }
    const idChanged = (before || null) !== (after || null);
    if (!idChanged && !rawChanged) continue;
    changed.push(source);

    await stageIdentityChange({
      userId: args.userId,
      source,
      previousId: before,
      nextId: after,
    });

    const run = syncIndependentSource({
      userId: args.userId,
      source,
      trigger: "LINK_CHANGED",
      force: true,
    }).catch(() => undefined);

    // Page capture can take ~40–90s; do not block saving links.
    if (
      (source === "SCOPUS" && after && isScopusScreenshotOcrEnabled()) ||
      (source === "RESEARCHGATE" &&
        after &&
        isResearchGateScreenshotEnabled()) ||
      (source === "GOOGLE_SCHOLAR" &&
        after &&
        isGoogleScholarScreenshotEnabled()) ||
      (source === "WEB_OF_SCIENCE" && after && isWosScreenshotOcrEnabled())
    ) {
      void run;
    } else {
      await run;
    }
  }
  return changed;
}

/**
 * Background Scopus OCR refresh when:
 * - cache expired (STALE) after screenshot_ocr TTL, or
 * - documents exist but the three metrics are still unavailable (heal missed OCR).
 * Keeps serving previous values until the new capture completes.
 */
export async function maybeRefreshExpiredScopusScreenshotOcr(args: {
  userId: string;
  sources: SourceProfileView[];
}): Promise<boolean> {
  if (!isScopusScreenshotOcrEnabled()) return false;
  const scopus = args.sources.find((s) => s.source === "SCOPUS");
  if (!scopus?.externalId) return false;
  if (scopus.syncing) return false;

  const payload = scopus.payload;
  const wasPreviewCapture =
    payload?.source === "SCOPUS" &&
    (payload.metricsSource === "screenshot_ocr" ||
      payload.metricsSource === "screenshot_dom");
  const emptyStale = scopus.status === "STALE" && !payload;
  const expiredOcr = scopus.status === "STALE" && wasPreviewCapture;
  const metricsMissing =
    payload?.source === "SCOPUS" &&
    payload.metricsSource === "unavailable" &&
    (payload.documentsRetrieved > 0 ||
      (Array.isArray(payload.documents) && payload.documents.length > 0));

  // Avoid hammering OCR after a recent failed attempt (note written by sync).
  const recentOcrFail =
    metricsMissing &&
    Array.isArray(payload.notes) &&
    payload.notes.some((n) => n.includes("تعذّر استخراج")) &&
    scopus.fetchedAt != null &&
    Date.now() - new Date(scopus.fetchedAt).getTime() < 10 * 60 * 1000;

  if ((!expiredOcr && !emptyStale && !metricsMissing) || recentOcrFail) {
    return false;
  }

  void syncIndependentSource({
    userId: args.userId,
    source: "SCOPUS",
    trigger: "TTL",
    force: true,
  }).catch(() => undefined);
  return true;
}
