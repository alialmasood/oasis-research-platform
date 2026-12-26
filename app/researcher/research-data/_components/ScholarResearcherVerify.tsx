"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type VerifyStatus = {
  running: boolean;
  starting: boolean;
  mine?: boolean;
  profileVisible: boolean;
  challengeVisible: boolean;
  screenshotJpegBase64: string | null;
  message: string;
};

export function ScholarResearcherVerify({
  active,
  onCompleted,
}: {
  active: boolean;
  onCompleted: () => void;
}) {
  const [status, setStatus] = useState<VerifyStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState("");
  const imgRef = useRef<HTMLImageElement | null>(null);
  const completingRef = useRef(false);

  const refresh = useCallback(async () => {
    const res = await fetch("/api/researcher/scholar-verify", {
      cache: "no-store",
      credentials: "include",
    });
    if (!res.ok) return;
    const next = (await res.json()) as VerifyStatus;
    setStatus(next);
    if (next.mine && next.profileVisible && !completingRef.current) {
      completingRef.current = true;
      const done = await fetch("/api/researcher/scholar-verify", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "complete" }),
      });
      if (done.ok) onCompleted();
      else completingRef.current = false;
    }
  }, [onCompleted]);

  useEffect(() => {
    if (!active) return;
    const start = window.setTimeout(() => {
      void refresh();
    }, 0);
    const timer = window.setInterval(() => {
      void refresh();
    }, 1500);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(timer);
    };
  }, [active, refresh]);

  async function postAction(body: Record<string, unknown>) {
    setBusy(true);
    try {
      const res = await fetch("/api/researcher/scholar-verify", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.ok) setStatus((await res.json()) as VerifyStatus);
    } finally {
      setBusy(false);
    }
  }

  async function onImagePointer(event: React.PointerEvent<HTMLImageElement>) {
    const img = imgRef.current;
    if (!img || !status?.running || busy) return;
    const rect = img.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = ((event.clientX - rect.left) / rect.width) * img.naturalWidth;
    const y = ((event.clientY - rect.top) / rect.height) * img.naturalHeight;
    await postAction({ action: "click", x, y });
  }

  if (!active || !status?.mine) return null;

  const imageSrc = status.screenshotJpegBase64
    ? `data:image/jpeg;base64,${status.screenshotJpegBase64}`
    : null;

  return (
    <section className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 sm:p-4 space-y-3">
      <p className="text-sm text-amber-950 leading-7">
        {status.message ||
          "إذا طلبت Google تحققاً أمنياً فستظهر الشاشة هنا. أكملها بنفسك، وإن لم تظهر تُقرأ الصفحة تلقائياً."}
      </p>
      {imageSrc ? (
        <img
          ref={imgRef}
          src={imageSrc}
          alt="شاشة تحقق Google Scholar"
          onPointerUp={(event) => void onImagePointer(event)}
          className="w-full cursor-pointer rounded-lg border border-amber-200 bg-white touch-manipulation"
        />
      ) : (
        <p className="text-xs text-amber-900">جارٍ تجهيز شاشة التحقق…</p>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          placeholder="اكتب هنا إن طلبت Google نصاً"
          className="h-10 w-full rounded-lg border border-amber-200 bg-white px-3 text-sm"
        />
        <button
          type="button"
          disabled={busy || !typed.trim()}
          onClick={() => {
            const text = typed;
            setTyped("");
            void postAction({ action: "type", text }).then(() =>
              postAction({ action: "key", key: "Enter" })
            );
          }}
          className="h-10 rounded-lg bg-amber-800 px-4 text-sm font-medium text-white disabled:opacity-50"
        >
          إرسال
        </button>
      </div>
      <p className="text-xs text-amber-900">
        المس أو انقر داخل الصورة كما تفعل في المتصفح، من الحاسبة أو الهاتف. بعد
        ظهور ملفك تُحفظ المؤشرات والبحوث تلقائياً.
      </p>
    </section>
  );
}
