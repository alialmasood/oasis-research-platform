import { randomUUID } from "crypto";
import {
  extractOrcid,
  extractScopusAuthorId,
  extractWebOfScienceResearcherId,
} from "@/lib/research/externalProfileMetrics";
import { prisma } from "@/lib/db";
import {
  getSourceProfileCacheTtlMs,
  getSourceProfileManualCooldownMs,
} from "./flags";
import {
  readSourceCache,
  releaseSourceLock,
  tryAcquireSourceLock,
  writeSourceCache,
} from "./cache";
import { fetchOrcidSource } from "./clients/orcid";
import { fetchScopusSource } from "./clients/scopus";
import { fetchClarivateSource } from "./clients/clarivate";
import type { FetchOutcome, IndependentSource, SourceProfileView } from "./types";
import { toSourceView } from "./cache";

export function resolveExternalId(
  source: IndependentSource,
  links: {
    orcid?: string | null;
    scopus?: string | null;
    webOfScience?: string | null;
  }
): string | null {
  if (source === "ORCID") return extractOrcid(links.orcid);
  if (source === "SCOPUS") return extractScopusAuthorId(links.scopus);
  return extractWebOfScienceResearcherId(links.webOfScience);
}

async function runFetch(
  source: IndependentSource,
  externalId: string
): Promise<FetchOutcome> {
  if (source === "ORCID") return fetchOrcidSource(externalId);
  if (source === "SCOPUS") return fetchScopusSource(externalId);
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
  const links = await prisma.researcherLinks.findUnique({
    where: { userId: args.userId },
    select: { orcid: true, scopus: true, webOfScience: true },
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
  if (
    !args.force &&
    args.trigger === "MANUAL" &&
    existing?.externalId === externalId &&
    existing.fetchedAt &&
    Date.now() - existing.fetchedAt.getTime() < getSourceProfileManualCooldownMs()
  ) {
    const view = toSourceView(existing, externalId)!;
    return { ok: false, reason: "manual_cooldown", view: { ...view, source: args.source } };
  }

  const lockOwnerToken = randomUUID();
  const lock = await tryAcquireSourceLock({
    userId: args.userId,
    source: args.source,
    externalId,
    lockOwnerToken,
    lockTtlMs: 120_000,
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
    const outcome = await runFetch(args.source, externalId);
    const now = new Date();
    const ttl = getSourceProfileCacheTtlMs();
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

/** Sync only the sources whose normalized IDs actually changed. */
export async function syncChangedSourceLinks(args: {
  userId: string;
  previous: {
    orcid?: string | null;
    scopus?: string | null;
    webOfScience?: string | null;
  };
  next: {
    orcid?: string | null;
    scopus?: string | null;
    webOfScience?: string | null;
  };
}): Promise<IndependentSource[]> {
  const changed: IndependentSource[] = [];
  const pairs: Array<[IndependentSource, string | null, string | null]> = [
    ["ORCID", extractOrcid(args.previous.orcid), extractOrcid(args.next.orcid)],
    [
      "SCOPUS",
      extractScopusAuthorId(args.previous.scopus),
      extractScopusAuthorId(args.next.scopus),
    ],
    [
      "WEB_OF_SCIENCE",
      extractWebOfScienceResearcherId(args.previous.webOfScience),
      extractWebOfScienceResearcherId(args.next.webOfScience),
    ],
  ];

  for (const [source, before, after] of pairs) {
    if ((before || null) === (after || null)) continue;
    changed.push(source);
    // Fire-and-await per source; failures are isolated.
    await syncIndependentSource({
      userId: args.userId,
      source,
      trigger: "LINK_CHANGED",
      force: true,
    }).catch(() => undefined);
  }
  return changed;
}
