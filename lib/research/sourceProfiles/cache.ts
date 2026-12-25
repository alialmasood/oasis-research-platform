import { prisma } from "@/lib/db";
import { createId } from "@/lib/research/intelligence/sync/id";
import { cleanScholarPayload } from "./googleScholarValidity";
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
    src === "OPENALEX" ||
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

  const stored = asPayload(row.payload);
  const payload =
    stored?.source === "GOOGLE_SCHOLAR" ? cleanScholarPayload(stored) : stored;
  const expired =
    row.expiresAt != null && row.expiresAt.getTime() < Date.now();
  let status = row.status as SourceFetchStatus;
  if (syncing) status = "SYNCING";
  // محفوظ كـ"جاهز" لكنه نص صفحة تحقق لا بيانات باحث.
  else if (stored && !payload) status = "STALE";
  // قفل انتهى دون كتابة نتيجة (فشل/إعادة تشغيل): لا تُبقِ الحالة "جاري التحديث" للأبد.
  else if (status === "SYNCING") {
    status = payload && !expired ? "READY" : "STALE";
  }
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

  // تحديث مشروط واحد (ذرّي) بدل قراءة ثم كتابة. لا نمسّ status/externalId هنا:
  // حالة "جاري التحديث" تُشتق من القفل، والصف يبقى يصف آخر بيانات محفوظة فعلاً.
  const claimed = await prisma.researcherSourceProfileCache.updateMany({
    where: {
      userId: args.userId,
      source: args.source,
      OR: [
        { lockOwnerToken: null },
        { lockExpiresAt: null },
        { lockExpiresAt: { lte: now } },
        { lockOwnerToken: args.lockOwnerToken },
      ],
    },
    data: { lockOwnerToken: args.lockOwnerToken, lockExpiresAt, updatedAt: now },
  });
  if (claimed.count === 1) return "acquired";

  // إما أن الصف مقفول أو غير موجود؛ skipDuplicates يحسم السباق على الإنشاء.
  const created = await prisma.researcherSourceProfileCache.createMany({
    data: [
      {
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
    ],
    skipDuplicates: true,
  });
  return created.count === 1 ? "acquired" : "busy";
}

/**
 * كتابة نتيجة المزامنة فقط إن كان القفل ما زال لصاحبها.
 * يمنع مزامنة قديمة (لرابط سابق) من الكتابة فوق نتيجة أحدث.
 */
export async function writeSourceCacheIfLocked(args: {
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
}): Promise<boolean> {
  const { userId, source, lockOwnerToken, payload, ...rest } = args;
  const result = await prisma.researcherSourceProfileCache.updateMany({
    where: { userId, source, lockOwnerToken },
    data: {
      ...rest,
      payload: payload as object,
      lockOwnerToken: null,
      lockExpiresAt: null,
      updatedAt: new Date(),
    },
  });
  return result.count === 1;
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
