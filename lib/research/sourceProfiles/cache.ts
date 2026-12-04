import { prisma } from "@/lib/db";
import { createId } from "@/lib/research/intelligence/sync/id";
import type {
  IndependentSource,
  SourceFetchStatus,
  SourcePayload,
  SourceProfileView,
} from "./types";

type CacheRow = {
  source: string;
  externalId: string;
  status: string;
  payload: unknown;
  errorCode: string | null;
  errorMessage: string | null;
  fetchedAt: Date | null;
  expiresAt: Date | null;
  lockOwnerToken: string | null;
  lockExpiresAt: Date | null;
};

function asPayload(value: unknown): SourcePayload | null {
  if (!value || typeof value !== "object") return null;
  const src = (value as { source?: string }).source;
  if (
    src === "ORCID" ||
    src === "SCOPUS" ||
    src === "RESEARCHGATE" ||
    src === "GOOGLE_SCHOLAR" ||
    src === "WEB_OF_SCIENCE"
  ) {
    return value as SourcePayload;
  }
  return null;
}

export function toSourceView(
  row: CacheRow | null,
  currentExternalId: string | null
): Omit<SourceProfileView, "source"> & { source: IndependentSource } | null {
  if (!row) return null;
  const source = row.source as IndependentSource;
  const syncing =
    Boolean(row.lockOwnerToken) &&
    Boolean(row.lockExpiresAt && row.lockExpiresAt.getTime() > Date.now());

  // Never show a previous identifier's payload as current data.
  if (!currentExternalId || row.externalId !== currentExternalId) {
    return {
      source,
      externalId: currentExternalId,
      profileUrl: null,
      status: currentExternalId ? "STALE" : "MISSING_LINK",
      syncing,
      fetchedAt: null,
      expiresAt: null,
      errorCode: currentExternalId ? "IDENTITY_CHANGED" : "MISSING_LINK",
      errorMessage: currentExternalId
        ? "تغيّر المعرف البحثي — يلزم تحديث هذا المصدر."
        : "لم تتم إضافة رابط هذا المصدر.",
      payload: null,
    };
  }

  const payload = asPayload(row.payload);
  const expired =
    row.expiresAt != null && row.expiresAt.getTime() < Date.now();
  let status = row.status as SourceFetchStatus;
  if (syncing) status = "SYNCING";
  else if (expired && status === "READY") status = "STALE";

  // Legacy Scopus cache (metrics-only / pre-documents) must be refreshed.
  if (
    source === "SCOPUS" &&
    payload?.source === "SCOPUS" &&
    !Array.isArray((payload as { documents?: unknown }).documents)
  ) {
    status = "STALE";
  }

  return {
    source,
    externalId: row.externalId,
    profileUrl: payload && "profileUrl" in payload ? payload.profileUrl : null,
    status,
    syncing,
    fetchedAt: row.fetchedAt?.toISOString() ?? null,
    expiresAt: row.expiresAt?.toISOString() ?? null,
    errorCode:
      status === "STALE" && source === "SCOPUS" && row.errorCode === "UNAUTHORIZED"
        ? "CACHE_UPGRADE_REQUIRED"
        : row.errorCode,
    errorMessage:
      status === "STALE" &&
      source === "SCOPUS" &&
      !Array.isArray((payload as { documents?: unknown } | null)?.documents)
        ? "تتوفر نسخة محدّثة لجلب وثائق Scopus — اضغط تحديث."
        : row.errorMessage,
    payload:
      status === "STALE" &&
      source === "SCOPUS" &&
      !Array.isArray((payload as { documents?: unknown } | null)?.documents)
        ? null
        : status === "STALE" && !payload
          ? null
          : payload,
  };
}

export async function readSourceCache(
  userId: string,
  source: IndependentSource
): Promise<CacheRow | null> {
  return prisma.researcherSourceProfileCache.findUnique({
    where: { userId_source: { userId, source } },
  });
}

export async function readAllSourceCaches(userId: string): Promise<CacheRow[]> {
  return prisma.researcherSourceProfileCache.findMany({
    where: { userId },
  });
}

export async function tryAcquireSourceLock(args: {
  userId: string;
  source: IndependentSource;
  externalId: string;
  lockOwnerToken: string;
  lockTtlMs: number;
}): Promise<"acquired" | "busy"> {
  const now = new Date();
  const lockExpiresAt = new Date(now.getTime() + args.lockTtlMs);

  const existing = await prisma.researcherSourceProfileCache.findUnique({
    where: {
      userId_source: { userId: args.userId, source: args.source },
    },
  });

  if (
    existing?.lockOwnerToken &&
    existing.lockExpiresAt &&
    existing.lockExpiresAt.getTime() > now.getTime() &&
    existing.lockOwnerToken !== args.lockOwnerToken
  ) {
    return "busy";
  }

  await prisma.researcherSourceProfileCache.upsert({
    where: {
      userId_source: { userId: args.userId, source: args.source },
    },
    create: {
      id: createId(),
      userId: args.userId,
      source: args.source,
      externalId: args.externalId,
      status: "SYNCING",
      payload: {},
      lockOwnerToken: args.lockOwnerToken,
      lockExpiresAt,
      updatedAt: now,
    },
    update: {
      externalId: args.externalId,
      status: "SYNCING",
      lockOwnerToken: args.lockOwnerToken,
      lockExpiresAt,
      updatedAt: now,
    },
  });
  return "acquired";
}

export async function writeSourceCache(args: {
  userId: string;
  source: IndependentSource;
  externalId: string;
  status: string;
  payload: SourcePayload | Record<string, never>;
  errorCode: string | null;
  errorMessage: string | null;
  fetchedAt: Date | null;
  expiresAt: Date | null;
  lockOwnerToken: string;
}): Promise<void> {
  const now = new Date();
  await prisma.researcherSourceProfileCache.upsert({
    where: {
      userId_source: { userId: args.userId, source: args.source },
    },
    create: {
      id: createId(),
      userId: args.userId,
      source: args.source,
      externalId: args.externalId,
      status: args.status,
      payload: args.payload as object,
      errorCode: args.errorCode,
      errorMessage: args.errorMessage,
      fetchedAt: args.fetchedAt,
      expiresAt: args.expiresAt,
      lockOwnerToken: null,
      lockExpiresAt: null,
      updatedAt: now,
    },
    update: {
      externalId: args.externalId,
      status: args.status,
      payload: args.payload as object,
      errorCode: args.errorCode,
      errorMessage: args.errorMessage,
      fetchedAt: args.fetchedAt,
      expiresAt: args.expiresAt,
      lockOwnerToken: null,
      lockExpiresAt: null,
      updatedAt: now,
    },
  });
}

export async function releaseSourceLock(args: {
  userId: string;
  source: IndependentSource;
  lockOwnerToken: string;
}): Promise<void> {
  await prisma.researcherSourceProfileCache.updateMany({
    where: {
      userId: args.userId,
      source: args.source,
      lockOwnerToken: args.lockOwnerToken,
    },
    data: {
      lockOwnerToken: null,
      lockExpiresAt: null,
      updatedAt: new Date(),
    },
  });
}
