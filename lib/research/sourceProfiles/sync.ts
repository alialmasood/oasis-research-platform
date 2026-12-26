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
  isGoogleScholarSourceEnabled,
  isGoogleScholarLiveFetchEnabled,
  OPENALEX_TTL_MS,
  isResearchGateScreenshotEnabled,
  isGoogleScholarScreenshotEnabled,
  isWosScreenshotOcrEnabled,
} from "./flags";
import {
  readSourceCache,
  releaseSourceLock,
  tryAcquireSourceLock,
  writeSourceCache,
  writeSourceCacheIfLocked,
  toSourceView,
} from "./cache";
import {
  settleOutcome,
  shouldAutoRefresh,
  usablePreviousPayload,
} from "./keepPrevious";
import { fetchOrcidSource } from "./clients/orcid";
import { fetchScopusSource } from "./clients/scopus";
import { fetchClarivateSource } from "./clients/clarivate";
import { fetchResearchGateSource } from "./clients/researchgate";
import { fetchOpenAlexSource } from "./clients/openalex";
import { fetchGoogleScholarSource } from "./clients/googleScholar";
import {
  isRetryableCaptureFailure,
  type CaptureFailure,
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
  if (source === "ORCID" || source === "OPENALEX") {
    return extractOrcid(links.orcid);
  }
  if (source === "SCOPUS") return extractScopusAuthorId(links.scopus);
  if (source === "RESEARCHGATE") {
    return extractResearchGateProfileSlug(links.researchGate);
  }
  if (source === "GOOGLE_SCHOLAR") {
    return extractGoogleScholarUserId(links.googleScholar);
  }
  return extractWebOfScienceResearcherId(links.webOfScience);
}

/** وثائق Scopus المخزّنة للباحث تكمل أرقام DOI الناقصة في ORCID. */
async function scopusDois(
  userId: string,
  scopusLink: string | null | undefined
): Promise<string[]> {
  const authorId = extractScopusAuthorId(scopusLink);
  if (!authorId) return [];
  const row = await readSourceCache(userId, "SCOPUS");
  const payload = usablePreviousPayload(row, "SCOPUS", authorId);
  if (payload?.source !== "SCOPUS") return [];
  return payload.documents.flatMap((d) => (d.doi ? [d.doi] : []));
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
  if (args.source === "GOOGLE_SCHOLAR" && !isGoogleScholarSourceEnabled()) {
    return {
      ok: false,
      reason: "feature_disabled",
      view: {
        source: "GOOGLE_SCHOLAR",
        externalId: null,
        profileUrl: null,
        status: "UNAVAILABLE",
        syncing: false,
        fetchedAt: null,
        expiresAt: null,
        errorCode: "GOOGLE_SCHOLAR_DISABLED",
        errorMessage: "الجلب من Google Scholar متوقف.",
        payload: null,
      },
    };
  }
  if (args.source === "GOOGLE_SCHOLAR" && !isGoogleScholarLiveFetchEnabled()) {
    return scholarLiveFetchPaused(args.userId);
  }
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
    (args.source === "OPENALEX" ||
      (existing.payload as { metricsSource?: string }).metricsSource ===
        "screenshot_dom") &&
    usablePreviousPayload(existing, args.source, externalId) !== null;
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
    // Page capture can take ~40–90s on a headed browser, and Scholar may also
    // wait 2 minutes for a person to complete Google's check.
    lockTtlMs: ocrLikely ? 270_000 : 120_000,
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
    let outcome =
      args.source === "OPENALEX"
        ? await fetchOpenAlexSource(externalId, () =>
            scopusDois(args.userId, links?.scopus)
          )
        : await runFetch(args.source, externalId);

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
      let captureFailure: CaptureFailure | null = null;
      const previousScholar = usablePreviousPayload(
        existing,
        "GOOGLE_SCHOLAR",
        externalId
      );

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
            captureFailure = second.failure;
            logCaptureEvent("source_sync", "gs_capture_failed", {
              userId: args.userId,
              externalId,
              kind: second.failure.kind,
              stage: second.failure.stage,
              detail: second.failure.detail,
            });
          }
        } else {
          captureFailure = first.failure;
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
        !liveDomOk &&
        captureFailure?.kind === "access_denied" &&
        args.trigger !== "TTL"
      ) {
        const { beginResearcherScholarVerify } = await import(
          "./researcherScholarVerify"
        );
        const verify = await beginResearcherScholarVerify({
          accountId: args.userId,
          scholarUserId: externalId,
        });
        if (verify.started) {
          outcome.errorCode = "SCHOLAR_VERIFY_REQUIRED";
          outcome.errorMessage = verify.message;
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
      } else if (isGoogleScholarScreenshotEnabled()) {
        const note =
          outcome.errorCode === "SCHOLAR_VERIFY_REQUIRED" && outcome.errorMessage
            ? outcome.errorMessage
            : scholarFailureMessage(captureFailure);
        outcome.errorMessage = note;
        if (!outcome.payload.notes.includes(note)) {
          outcome.payload.notes = [...outcome.payload.notes, note];
        }
        if (previousScholar) {
          if (outcome.errorCode === "SCHOLAR_VERIFY_REQUIRED") {
            await writeSourceCache({
              userId: args.userId,
              source: "GOOGLE_SCHOLAR",
              externalId,
              status: existing?.status || "READY",
              payload: previousScholar,
              errorCode: "SCHOLAR_VERIFY_REQUIRED",
              errorMessage: outcome.errorMessage,
              fetchedAt: existing?.fetchedAt ?? null,
              expiresAt: existing?.expiresAt ?? null,
              lockOwnerToken: "",
            });
          }
          await releaseSourceLock({
            userId: args.userId,
            source: args.source,
            lockOwnerToken,
          });
          const view = toSourceView(
            (await readSourceCache(args.userId, "GOOGLE_SCHOLAR")) ?? existing,
            externalId
          )!;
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
            : args.source === "OPENALEX"
              ? OPENALEX_TTL_MS
              : getSourceProfileCacheTtlMs();
    const { keptPrevious, ...settled } = settleOutcome({
      outcome,
      previousRow: existing,
      previousPayload: usablePreviousPayload(existing, args.source, externalId),
      now,
      ttlMs: ttl,
    });
    // إن تغيّر الرابط أثناء الجلب فالقفل لم يعد لنا، وتُهمل هذه النتيجة القديمة.
    await writeSourceCacheIfLocked({
      userId: args.userId,
      source: args.source,
      externalId,
      ...settled,
      lockOwnerToken,
    });

    // وثائق Scopus وصلت بعد حساب مؤشرات OpenAlex من البحوث: يُعاد الحساب بها.
    if (
      outcome.payload?.source === "SCOPUS" &&
      outcome.payload.documents.some((d) => d.doi)
    ) {
      await recomputeOpenAlexFromWorks(args.userId);
    }

    const row = await readSourceCache(args.userId, args.source);
    const view = toSourceView(row, externalId)!;
    return {
      ok: outcome.status === "READY" && !keptPrevious,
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

async function recomputeOpenAlexFromWorks(userId: string): Promise<void> {
  const row = await readSourceCache(userId, "OPENALEX");
  const payload = row?.payload as { metricsSource?: string } | null | undefined;
  if (!row?.externalId || payload?.metricsSource === "author") return;
  runInBackground({ userId, source: "OPENALEX", trigger: "TTL" });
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
      source: "OPENALEX",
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
    if (source === "GOOGLE_SCHOLAR" && !isGoogleScholarSourceEnabled()) {
      continue;
    }
    if (source === "GOOGLE_SCHOLAR" && !isGoogleScholarLiveFetchEnabled()) {
      const idChanged = (before || null) !== (after || null);
      if (!idChanged && !rawChanged) continue;
      changed.push(source);
      await stageIdentityChange({
        userId: args.userId,
        source,
        previousId: before,
        nextId: after,
      });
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

    // الجلب قد يستغرق حتى ~90 ثانية: لا يُحجز حفظ الروابط بانتظاره،
    // والصفحة تتابع الحالة حتى يكتمل.
    if (after) {
      runInBackground({ userId: args.userId, source, trigger: "LINK_CHANGED" });
    }
  }
  return changed;
}

async function scholarLiveFetchPaused(userId: string): Promise<{
  ok: boolean;
  reason?: string;
  view: SourceProfileView;
}> {
  const links = await prisma.researcherLinks.findUnique({
    where: { userId },
    select: { googleScholar: true },
  });
  const externalId = resolveExternalId("GOOGLE_SCHOLAR", {
    googleScholar: links?.googleScholar ?? null,
  });
  const existing = await readSourceCache(userId, "GOOGLE_SCHOLAR");
  const view = existing
    ? toSourceView(existing, externalId)
    : null;
  return {
    ok: false,
    reason: "live_fetch_paused",
    view: view
      ? {
          ...view,
          source: "GOOGLE_SCHOLAR",
          errorMessage:
            view.errorMessage ||
            "تحديث Google Scholar من صفحة الباحث متوقف حالياً. تظهر البيانات بعد توزيعها من الإدارة.",
        }
      : {
          source: "GOOGLE_SCHOLAR",
          externalId,
          profileUrl: null,
          status: externalId ? "STALE" : "MISSING_LINK",
          syncing: false,
          fetchedAt: null,
          expiresAt: null,
          errorCode: externalId ? "LIVE_FETCH_PAUSED" : "MISSING_LINK",
          errorMessage: externalId
            ? "تحديث Google Scholar من صفحة الباحث متوقف حالياً. تظهر البيانات بعد توزيعها من الإدارة."
            : "لم تتم إضافة رابط هذا المصدر في الروابط البحثية.",
          payload: null,
        },
  };
}

export async function startManualScholarRefresh(userId: string): Promise<{
  ok: boolean;
  reason?: string;
  view: SourceProfileView;
}> {
  if (!isGoogleScholarLiveFetchEnabled()) {
    return scholarLiveFetchPaused(userId);
  }
  if (!isGoogleScholarSourceEnabled()) {
    return {
      ok: false,
      reason: "feature_disabled",
      view: {
        source: "GOOGLE_SCHOLAR",
        externalId: null,
        profileUrl: null,
        status: "UNAVAILABLE",
        syncing: false,
        fetchedAt: null,
        expiresAt: null,
        errorCode: "GOOGLE_SCHOLAR_DISABLED",
        errorMessage: "الجلب من Google Scholar متوقف.",
        payload: null,
      },
    };
  }

  const links = await prisma.researcherLinks.findUnique({
    where: { userId },
    select: { googleScholar: true },
  });
  const externalId = resolveExternalId("GOOGLE_SCHOLAR", {
    googleScholar: links?.googleScholar ?? null,
  });
  if (!externalId) {
    return syncIndependentSource({
      userId,
      source: "GOOGLE_SCHOLAR",
      trigger: "MANUAL",
    });
  }

  const existing = await readSourceCache(userId, "GOOGLE_SCHOLAR");
  const lastCaptureOk =
    existing?.status === "READY" &&
    existing.payload &&
    typeof existing.payload === "object" &&
    (existing.payload as { metricsSource?: string }).metricsSource ===
      "screenshot_dom" &&
    usablePreviousPayload(existing, "GOOGLE_SCHOLAR", externalId) !== null;
  if (
    lastCaptureOk &&
    existing?.externalId === externalId &&
    existing.fetchedAt &&
    Date.now() - existing.fetchedAt.getTime() < getSourceProfileManualCooldownMs()
  ) {
    const view = toSourceView(existing, externalId)!;
    return {
      ok: false,
      reason: "manual_cooldown",
      view: { ...view, source: "GOOGLE_SCHOLAR" },
    };
  }

  const busyView = toSourceView(existing, externalId);
  if (busyView?.syncing) {
    return {
      ok: false,
      reason: "sync_in_progress",
      view: { ...busyView, source: "GOOGLE_SCHOLAR", syncing: true, status: "SYNCING" },
    };
  }

  runInBackground({
    userId,
    source: "GOOGLE_SCHOLAR",
    trigger: "MANUAL",
  });

  const view = toSourceView(existing, externalId);
  return {
    ok: true,
    reason: "started",
    view: view
      ? { ...view, source: "GOOGLE_SCHOLAR", syncing: true, status: "SYNCING" }
      : {
          source: "GOOGLE_SCHOLAR",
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

function scholarFailureMessage(failure: CaptureFailure | null): string {
  switch (failure?.kind) {
    case "access_denied":
      return "طلبت Google تحققاً أمنياً. أكمل التحقق في الشاشة التي تظهر على هذه الصفحة من الحاسبة أو الهاتف، ثم تُقرأ المؤشرات تلقائياً.";
    case "browser_launch":
    case "missing_deps":
      return failure?.detail
        ? `تعذّر تشغيل المتصفح الذي يقرأ صفحة Google Scholar على الخادم. السبب: ${failure.detail.slice(0, 160)}`
        : "تعذّر تشغيل المتصفح الذي يقرأ صفحة Google Scholar على الخادم. ثبّت Google Chrome أو Chromium ثم أعد تشغيل المنصة.";
    case "busy":
      return "يجري الآن جلب ملف باحث آخر من Google Scholar. أعد المحاولة بعد دقيقة.";
    case "timeout":
    case "network":
      return "انتهت مهلة الاتصال بـ Google Scholar. أعد المحاولة لاحقاً.";
    default:
      return "فُتحت صفحة Google Scholar لكن ملف الباحث لم يظهر فيها. تأكد أن الرابط يفتح ملفاً عاماً (Public) ثم أعد المحاولة.";
  }
}

const AUTO_REFRESH_RETRY_MS: Partial<Record<IndependentSource, number>> = {
  ORCID: 30 * 60 * 1000,
  SCOPUS: 6 * 60 * 60 * 1000,
  OPENALEX: 6 * 60 * 60 * 1000,
  GOOGLE_SCHOLAR: 6 * 60 * 60 * 1000,
};

/**
 * تحديث تلقائي في الخلفية لكل مصدر انتهت مدة تخزينه أو لم يُجلب بعد،
 * مع الاستمرار في عرض آخر بيانات ناجحة حتى يكتمل الجلب.
 */
export async function refreshExpiredSources(
  userId: string
): Promise<IndependentSource[]> {
  const [links, rows] = await Promise.all([
    prisma.researcherLinks.findUnique({
      where: { userId },
      select: { orcid: true, scopus: true, googleScholar: true },
    }),
    prisma.researcherSourceProfileCache.findMany({ where: { userId } }),
  ]);
  if (!links) return [];

  const now = new Date();
  const started: IndependentSource[] = [];
  for (const [key, retryAfterMs] of Object.entries(AUTO_REFRESH_RETRY_MS)) {
    const source = key as IndependentSource;
    if (source === "GOOGLE_SCHOLAR") {
      continue;
    }
    const row = rows.find((r) => r.source === source) ?? null;
    const externalId = resolveExternalId(source, links);
    if (!shouldAutoRefresh({ row, externalId, now, retryAfterMs })) continue;
    started.push(source);
    runInBackground({ userId, source, trigger: "TTL" });
  }
  return started;
}

function runInBackground(
  args: Parameters<typeof syncIndependentSource>[0]
): void {
  void syncIndependentSource({ ...args, force: true }).catch((err) => {
    logCaptureEvent("source_sync", "background_sync_failed", {
      userId: args.userId,
      source: args.source,
      trigger: args.trigger,
      detail: err instanceof Error ? err.message.slice(0, 180) : String(err),
    });
  });
}
