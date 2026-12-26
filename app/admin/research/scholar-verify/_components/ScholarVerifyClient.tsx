"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type VerifyStatus = {
  running: boolean;
  starting: boolean;
  userId: string | null;
  profileVisible: boolean;
  challengeVisible: boolean;
  url: string | null;
  title: string | null;
  screenshotJpegBase64: string | null;
  message: string;
};

async function readStatus(): Promise<VerifyStatus> {
  const res = await fetch("/api/admin/scholar-verify", { cache: "no-store" });
  if (!res.ok) {
    throw new Error("تعذّر قراءة حالة التحقق.");
  }
  return (await res.json()) as VerifyStatus;
}

async function postAction(body: Record<string, unknown>): Promise<VerifyStatus> {
  const res = await fetch("/api/admin/scholar-verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error("تعذّر تنفيذ أمر التحقق.");
  }
  return (await res.json()) as VerifyStatus;
}

export function ScholarVerifyClient({
  initialStatus,
}: {
  initialStatus: VerifyStatus;
}) {
  const [status, setStatus] = useState<VerifyStatus>(initialStatus);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const refresh = useCallback(async () => {
    try {
      const next = await readStatus();
      setStatus(next);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذّر تحديث الحالة.");
    }
  }, []);

  useEffect(() => {
    if (!status.running) return;
    const timer = setInterval(() => {
      void refresh();
    }, 1500);
    return () => clearInterval(timer);
  }, [refresh, status.running]);

  async function run(body: Record<string, unknown>) {
    setBusy(true);
    try {
      const next = await postAction(body);
      setStatus(next);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذّر تنفيذ الأمر.");
    } finally {
      setBusy(false);
    }
  }

  async function onImageClick(event: React.MouseEvent<HTMLImageElement>) {
    const img = imgRef.current;
    if (!img || !status.running || busy) return;
    const rect = img.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = ((event.clientX - rect.left) / rect.width) * img.naturalWidth;
    const y = ((event.clientY - rect.top) / rect.height) * img.naturalHeight;
    await run({ action: "click", x, y });
  }

  const imageSrc = status.screenshotJpegBase64
    ? `data:image/jpeg;base64,${status.screenshotJpegBase64}`
    : null;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-3">
        <p className="text-sm text-slate-600 leading-7">
          خانة سكولار على الخادم تقرأ الملف العام عبر متصفح Chrome الخاص بالمنصة.
          إذا طلبت Google تحققاً أمنياً، أكمله هنا مرة واحدة. بعدها تُحفظ الجلسة
          ويستطيع التدريسيون تحديث بياناتهم من الهاتف أو الحاسبة.
        </p>
        <p className="text-sm font-medium text-navy">
          {status.message}
        </p>
        {error ? <p className="text-sm text-red-600">{error}</p> : null}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy || status.running}
            onClick={() => void run({ action: "start" })}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            بدء التحقق
          </button>
          <button
            type="button"
            disabled={busy || !status.running}
            onClick={() => void run({ action: "stop" })}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 disabled:opacity-50"
          >
            إنهاء وحفظ الجلسة
          </button>
        </div>
      </div>

      {imageSrc ? (
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-2 sm:p-3">
          <img
            ref={imgRef}
            src={imageSrc}
            alt="متصفح تحقق Google Scholar على الخادم"
            onClick={(event) => void onImageClick(event)}
            className="w-full cursor-pointer rounded-xl border border-slate-200 bg-white"
          />
          <p className="mt-2 text-xs text-slate-500">
            انقر داخل الصورة لإكمال التحقق كما في المتصفح. بعد ظهور ملف الباحث اضغط
            إنهاء وحفظ الجلسة.
          </p>
        </div>
      ) : null}
    </div>
  );
}
