"use client";

import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";

/**
 * نافذة التأكيد ورسائل التنبيه الموحّدة، بديلاً عن confirm و alert في المتصفح.
 * تعمل من أي مكون عميل ما دام <FeedbackHost /> موجوداً في التخطيط الجذري.
 */
type Pending = { message: string; resolve: (ok: boolean) => void };
type Notice = { id: number; message: string; type: "success" | "error" };

let showConfirm: ((pending: Pending) => void) | null = null;
let showNotice: ((notice: Notice) => void) | null = null;
let noticeId = 0;

export function confirmDialog(message: string): Promise<boolean> {
  return new Promise((resolve) => {
    // دون نافذة جاهزة لا نعدّ الإجراء مؤكداً
    if (!showConfirm) return resolve(false);
    showConfirm({ message, resolve });
  });
}

export function notify(message: string, type: Notice["type"] = "error") {
  showNotice?.({ id: ++noticeId, message, type });
}

export function FeedbackHost() {
  const [pending, setPending] = useState<Pending | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    showConfirm = (next) =>
      setPending((current) => {
        current?.resolve(false);
        return next;
      });
    showNotice = setNotice;
    return () => {
      showConfirm = null;
      showNotice = null;
    };
  }, []);

  const answer = (ok: boolean) => {
    pending?.resolve(ok);
    setPending(null);
  };

  return (
    <>
      <Dialog open={pending !== null} onOpenChange={(open) => !open && answer(false)}>
        <DialogContent dir="rtl" className="max-w-[calc(100vw-2rem)] sm:max-w-md">
          <DialogHeader className="text-right sm:text-right">
            <DialogTitle>تأكيد الحذف</DialogTitle>
            <DialogDescription className="leading-relaxed">
              {pending?.message}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-row justify-end gap-2">
            <Button variant="outline" onClick={() => answer(false)}>
              إلغاء
            </Button>
            <Button variant="destructive" onClick={() => answer(true)}>
              حذف
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {notice ? (
        <Toast
          key={notice.id}
          message={notice.message}
          type={notice.type}
          duration={5000}
          onClose={() => setNotice(null)}
        />
      ) : null}
    </>
  );
}
