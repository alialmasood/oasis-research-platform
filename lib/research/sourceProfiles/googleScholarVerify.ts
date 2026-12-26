import { prisma } from "@/lib/db";
import { extractGoogleScholarUserId } from "@/lib/research/externalProfileMetrics";
import { logCaptureEvent } from "./captureRuntime";
import {
  buildScholarCaptureUrl,
  closeAllScholarChromeSessions,
  openScholarChromeSession,
  type ScholarChromeSession,
} from "./googleScholarChrome";

const VERIFY_IDLE_MS = 10 * 60 * 1000;
const VERIFY_MAX_MS = 12 * 60 * 1000;

type VerifyRuntime = {
  session: ScholarChromeSession;
  userId: string;
  ownerAccountId: string | null;
  startedAt: number;
  lastActiveAt: number;
  idleTimer: ReturnType<typeof setTimeout> | null;
  maxTimer: ReturnType<typeof setTimeout> | null;
};

let runtime: VerifyRuntime | null = null;
let starting = false;

export type ScholarVerifyStatus = {
  running: boolean;
  starting: boolean;
  userId: string | null;
  ownerAccountId: string | null;
  profileVisible: boolean;
  challengeVisible: boolean;
  url: string | null;
  title: string | null;
  screenshotJpegBase64: string | null;
  message: string;
};

function touchRuntime(): void {
  if (!runtime) return;
  runtime.lastActiveAt = Date.now();
  if (runtime.idleTimer) clearTimeout(runtime.idleTimer);
  runtime.idleTimer = setTimeout(() => {
    logCaptureEvent("gs_verify", "idle_timeout", {
      userId: runtime?.userId ?? null,
    });
    void stopScholarVerifySession();
  }, VERIFY_IDLE_MS);
}

export function isScholarVerifyRunning(): boolean {
  return Boolean(runtime) || starting;
}

export async function pickScholarVerifyUserId(
  requested?: string | null
): Promise<string | null> {
  const direct = extractGoogleScholarUserId(requested || "");
  if (direct) return direct;
  const rows = await prisma.researcherLinks.findMany({
    where: { googleScholar: { not: null } },
    select: { googleScholar: true },
    take: 40,
  });
  for (const row of rows) {
    const id = extractGoogleScholarUserId(row.googleScholar);
    if (id) return id;
  }
  return "NpZtww0AAAAJ";
}

async function snapshotStatus(message?: string): Promise<ScholarVerifyStatus> {
  if (!runtime) {
    return {
      running: false,
      starting,
      userId: null,
      ownerAccountId: null,
      profileVisible: false,
      challengeVisible: false,
      url: null,
      title: null,
      screenshotJpegBase64: null,
      message:
        message ||
        "لم يبدأ التحقق بعد. اضغط بدء التحقق ليظهر متصفح الخادم هنا.",
    };
  }
  touchRuntime();
  const state = await runtime.session.readState();
  let screenshotJpegBase64: string | null = null;
  try {
    screenshotJpegBase64 = (await runtime.session.screenshotJpeg()).toString("base64");
  } catch {
    screenshotJpegBase64 = null;
  }
  if (state.profileVisible) {
    return {
      running: true,
      starting: false,
      userId: runtime.userId,
      ownerAccountId: runtime.ownerAccountId,
      profileVisible: true,
      challengeVisible: false,
      url: state.url,
      title: state.title,
      screenshotJpegBase64,
      message:
        "ظهر ملف الباحث. اكتمل التحقق، ويمكن للتدريسيين تحديث خانة سكولار الآن.",
    };
  }
  return {
    running: true,
    starting: false,
    userId: runtime.userId,
    ownerAccountId: runtime.ownerAccountId,
    profileVisible: false,
    challengeVisible: state.challengeVisible,
    url: state.url,
    title: state.title,
    screenshotJpegBase64,
    message:
      message ||
      (state.challengeVisible
        ? "طلبت Google تحققاً أمنياً. أكمل التحقق داخل الصورة أدناه كما تفعل في المتصفح."
        : "جارٍ فتح صفحة Google Scholar في متصفح الخادم."),
  };
}

export async function getScholarVerifyStatus(): Promise<ScholarVerifyStatus> {
  try {
    return await snapshotStatus();
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    await stopScholarVerifySession();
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
      message: `تعذّر قراءة متصفح التحقق: ${detail.slice(0, 180)}`,
    };
  }
}

export async function startScholarVerifySession(
  requestedUserId?: string | null,
  ownerAccountId?: string | null
): Promise<ScholarVerifyStatus> {
  if (runtime) {
    if (
      ownerAccountId &&
      runtime.ownerAccountId &&
      runtime.ownerAccountId !== ownerAccountId
    ) {
      return {
        running: false,
        starting: false,
        userId: null,
        ownerAccountId: runtime.ownerAccountId,
        profileVisible: false,
        challengeVisible: false,
        url: null,
        title: null,
        screenshotJpegBase64: null,
        message: "يجري الآن تحقق سكولار لحساب آخر. أعد المحاولة بعد دقيقة.",
      };
    }
    if (ownerAccountId && !runtime.ownerAccountId) {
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
        message: "يجري الآن تحقق سكولار من الإدارة. أعد المحاولة بعد دقيقة.",
      };
    }
    return getScholarVerifyStatus();
  }
  if (starting) {
    return {
      running: false,
      starting: true,
      userId: null,
      ownerAccountId: null,
      profileVisible: false,
      challengeVisible: false,
      url: null,
      title: null,
      screenshotJpegBase64: null,
      message: "يجري تشغيل متصفح التحقق الآن.",
    };
  }
  starting = true;
  try {
    const userId = await pickScholarVerifyUserId(requestedUserId);
    if (!userId) {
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
        message: "لا يوجد معرّف Google Scholar لاستخدامه في التحقق.",
      };
    }
    logCaptureEvent("gs_verify", "start_begin", {
      userId,
      ownerAccountId: ownerAccountId || null,
    });
    const session = await openScholarChromeSession();
    runtime = {
      session,
      userId,
      ownerAccountId: ownerAccountId || null,
      startedAt: Date.now(),
      lastActiveAt: Date.now(),
      idleTimer: null,
      maxTimer: setTimeout(() => {
        logCaptureEvent("gs_verify", "max_duration", { userId });
        void stopScholarVerifySession();
      }, VERIFY_MAX_MS),
    };
    touchRuntime();
    await session.navigate(buildScholarCaptureUrl(userId));
    await new Promise((r) => setTimeout(r, 1500));
    const started = await snapshotStatus();
    if (started.url && /(?:[?&]http_429|status=429)/.test(started.url)) {
      await stopScholarVerifySession();
    }
    logCaptureEvent("gs_verify", "start_ok", {
      userId,
      challengeVisible: started.challengeVisible,
      profileVisible: started.profileVisible,
    });
    return started;
  } catch (err) {
    await stopScholarVerifySession();
    const detail = err instanceof Error ? err.message : String(err);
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
      message:
        detail.includes("chrome_not_found")
          ? "تعذّر العثور على Google Chrome أو Chromium على هذا الجهاز."
          : `تعذّر تشغيل متصفح التحقق: ${detail.slice(0, 180)}`,
    };
  } finally {
    starting = false;
  }
}

export async function clickScholarVerify(x: number, y: number): Promise<ScholarVerifyStatus> {
  if (!runtime) return getScholarVerifyStatus();
  await runtime.session.click(x, y);
  await new Promise((r) => setTimeout(r, 400));
  return getScholarVerifyStatus();
}

export async function typeScholarVerify(text: string): Promise<ScholarVerifyStatus> {
  if (!runtime) return getScholarVerifyStatus();
  if (text) await runtime.session.typeText(text);
  return getScholarVerifyStatus();
}

export async function pressScholarVerifyKey(key: string): Promise<ScholarVerifyStatus> {
  if (!runtime) return getScholarVerifyStatus();
  await runtime.session.pressKey(key || "Enter");
  await new Promise((r) => setTimeout(r, 300));
  return getScholarVerifyStatus();
}

export async function stopScholarVerifySession(): Promise<ScholarVerifyStatus> {
  const current = runtime;
  runtime = null;
  starting = false;
  if (current?.idleTimer) clearTimeout(current.idleTimer);
  if (current?.maxTimer) clearTimeout(current.maxTimer);
  if (current) {
    logCaptureEvent("gs_verify", "stop_begin", { userId: current.userId });
    await current.session.close().catch(() => undefined);
    logCaptureEvent("gs_verify", "stop_done", { userId: current.userId });
  } else {
    await closeAllScholarChromeSessions().catch(() => undefined);
  }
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
    message: "أُغلق متصفح التحقق. الجلسة محفوظة لإعادة استخدام جلب سكولار.",
  };
}

export function scholarVerifyOwnerAccountId(): string | null {
  return runtime?.ownerAccountId ?? null;
}

export async function readScholarVerifyHtml(): Promise<string | null> {
  if (!runtime) return null;
  const state = await runtime.session.readState();
  return state.profileVisible ? state.html : null;
}
