"use client";

import { useEffect, useState } from "react";
import { Bell, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatNumber } from "@/lib/utils";

interface FacultyNotifyButtonProps {
  memberId: string;
  displayName: string;
  sentCount?: number;
}

export function FacultyNotifyButton({
  memberId,
  displayName,
  sentCount = 0,
}: FacultyNotifyButtonProps) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("إشعار خاص من الإدارة");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);
  const [count, setCount] = useState(sentCount);

  useEffect(() => {
    setCount(sentCount);
  }, [sentCount]);

  const reset = () => {
    setTitle("إشعار خاص من الإدارة");
    setMessage("");
    setError(null);
    setSent(false);
  };

  const send = async () => {
    const body = message.trim();
    const subject = title.trim();
    if (!subject) {
      setError("اكتب عنوان الإشعار.");
      return;
    }
    if (!body) {
      setError("اكتب الرسالة المباشرة.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/faculty/notify", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: memberId, title: subject, body }),
      });
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        setError(data?.error || "تعذر إرسال الإشعار.");
        return;
      }
      setSent(true);
      setCount((current) => current + 1);
    } catch {
      setError("تعذر إرسال الإشعار.");
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        title={`إشعارات خاصة مرسلة: ${formatNumber(count)}`}
        className="relative h-8 px-2 text-amber-700 hover:bg-amber-50 hover:text-amber-800"
        onClick={() => {
          reset();
          setOpen(true);
        }}
      >
        <Bell className="h-3.5 w-3.5" />
        {count > 0 ? (
          <span className="min-w-4 rounded-full bg-amber-600 px-1 text-[10px] font-semibold leading-4 text-white">
            {formatNumber(count)}
          </span>
        ) : null}
        <span className="sr-only">إشعار، {formatNumber(count)} رسالة خاصة</span>
      </Button>

      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (pending) return;
          setOpen(next);
          if (!next) reset();
        }}
      >
        <DialogContent className="text-right sm:max-w-md" dir="rtl">
          <DialogHeader className="text-right sm:text-right">
            <DialogTitle>إشعار خاص</DialogTitle>
            <DialogDescription>
              تصل الرسالة إلى {displayName} في الجرس ومركز الإشعارات ضمن قسم إشعارات خاصة.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor={`notice-title-${memberId}`}>العنوان</Label>
              <Input
                id={`notice-title-${memberId}`}
                value={title}
                maxLength={200}
                disabled={pending || sent}
                onChange={(event) => setTitle(event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`notice-body-${memberId}`}>الرسالة</Label>
              <Textarea
                id={`notice-body-${memberId}`}
                value={message}
                maxLength={2000}
                rows={5}
                disabled={pending || sent}
                placeholder="اكتب الرسالة المباشرة للباحث"
                onChange={(event) => setMessage(event.target.value)}
              />
            </div>
            {error ? <p className="text-sm text-red-600">{error}</p> : null}
            {sent ? (
              <p className="text-sm text-emerald-700">تم إرسال الإشعار ويظهر للباحث في إشعاراته الخاصة.</p>
            ) : null}
          </div>

          <DialogFooter className="gap-2 sm:gap-2">
            <Button type="button" variant="outline" disabled={pending} onClick={() => setOpen(false)}>
              {sent ? "إغلاق" : "إلغاء"}
            </Button>
            {sent ? null : (
              <Button type="button" disabled={pending} onClick={() => void send()}>
                {pending ? <Loader2 className="ml-1 h-4 w-4 animate-spin" /> : null}
                إرسال الإشعار
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
