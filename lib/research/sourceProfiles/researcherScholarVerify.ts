import { writeSourceCache } from "./cache";
import {
  emptyGoogleScholarPayload,
  mergeGoogleScholarDomMetrics,
  metricsFromScholarHtml,
} from "./googleScholarScreenshot";
import {
  getScholarVerifyStatus,
  readScholarVerifyHtml,
  scholarVerifyOwnerAccountId,
  startScholarVerifySession,
  stopScholarVerifySession,
  type ScholarVerifyStatus,
} from "./googleScholarVerify";
import { getGoogleScholarScreenshotTtlMs } from "./flags";
import { hasScholarMetrics } from "./googleScholarValidity";

const VERIFY_MESSAGE =
  "طلبت Google تحققاً أمنياً. أكمل التحقق في الشاشة الظاهرة على هذه الصفحة، من الحاسبة أو الهاتف، ثم تُقرأ المؤشرات تلقائياً.";

export async function beginResearcherScholarVerify(args: {
  accountId: string;
  scholarUserId: string;
}): Promise<{ started: boolean; message: string }> {
  const owner = scholarVerifyOwnerAccountId();
  if (owner && owner !== args.accountId) {
    return {
      started: false,
      message: "يجري الآن تحقق سكولار لحساب آخر. أعد المحاولة بعد دقيقة.",
    };
  }
  const status = await startScholarVerifySession(
    args.scholarUserId,
    args.accountId
  );
  if (!status.running && !status.starting) {
    return { started: false, message: status.message };
  }
  if (status.ownerAccountId && status.ownerAccountId !== args.accountId) {
    return { started: false, message: status.message };
  }
  if (status.userId && status.userId !== args.scholarUserId) {
    return {
      started: false,
      message: "جلسة التحقق الحالية تخص ملفاً آخر. أعد المحاولة بعد دقيقة.",
    };
  }
  return { started: true, message: VERIFY_MESSAGE };
}

export async function researcherScholarVerifyStatus(
  accountId: string
): Promise<ScholarVerifyStatus & { mine: boolean }> {
  const status = await getScholarVerifyStatus();
  const mine =
    Boolean(status.running || status.starting) &&
    status.ownerAccountId === accountId;
  if (!mine) {
    return {
      running: false,
      starting: false,
      userId: null,
      ownerAccountId: null,
      profileVisible: false,
      challengeVisible: false,
      url: null,
      title: null,
      screenshotJpegBase64: null,
      message: "لا يوجد تحقق سكولار مفتوح لهذا الحساب.",
      mine: false,
    };
  }
  return { ...status, mine: true };
}

export async function finishResearcherScholarVerify(
  accountId: string
): Promise<{ ok: boolean; message: string }> {
  const status = await researcherScholarVerifyStatus(accountId);
  if (!status.mine || !status.userId) {
    return { ok: false, message: status.message };
  }
  const html = await readScholarVerifyHtml();
  if (!html) {
    return {
      ok: false,
      message: "لم يظهر ملف الباحث بعد. أكمل التحقق ثم أعد المحاولة.",
    };
  }
  const metrics = metricsFromScholarHtml(html);
  if (
    !metrics ||
    !hasScholarMetrics(metrics) ||
    (metrics.publications?.length || 0) === 0
  ) {
    return {
      ok: false,
      message: "ظهر التحقق لكن تعذّرت قراءة المؤشرات والبحوث. أعد التحديث.",
    };
  }
  const payload = mergeGoogleScholarDomMetrics(
    emptyGoogleScholarPayload(status.userId, "pending_capture"),
    metrics
  );
  const now = new Date();
  await writeSourceCache({
    userId: accountId,
    source: "GOOGLE_SCHOLAR",
    externalId: status.userId,
    status: "READY",
    payload,
    errorCode: null,
    errorMessage: null,
    fetchedAt: now,
    expiresAt: new Date(now.getTime() + getGoogleScholarScreenshotTtlMs()),
    lockOwnerToken: "",
  });
  await stopScholarVerifySession();
  return { ok: true, message: "تم التحقق وقراءة مؤشرات سكولار." };
}
