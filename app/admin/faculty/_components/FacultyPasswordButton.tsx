"use client";

import { useState, useTransition } from "react";
import { Eye, EyeOff, KeyRound, Loader2 } from "lucide-react";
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
import { setFacultyPasswordAction } from "../actions";

interface FacultyPasswordButtonProps {
  memberId: string;
  displayName: string;
  showLabel?: boolean;
}

export function FacultyPasswordButton({
  memberId,
  displayName,
  showLabel = false,
}: FacultyPasswordButtonProps) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isPending, startTransition] = useTransition();

  const resetForm = () => {
    setPassword("");
    setConfirm("");
    setShow(false);
    setError(null);
    setSaved(false);
    setCopied(false);
  };

  const handleSave = () => {
    setError(null);
    if (password.length < 8) {
      setError("كلمة المرور يجب أن تكون 8 أحرف على الأقل");
      return;
    }
    if (password.length > 72) {
      setError("كلمة المرور طويلة جداً");
      return;
    }
    if (password !== confirm) {
      setError("تأكيد كلمة المرور غير مطابق");
      return;
    }
    startTransition(async () => {
      const result = await setFacultyPasswordAction(memberId, password);
      if ("error" in result) {
        setError(result.error);
        return;
      }
      setSaved(true);
    });
  };

  return (
    <>
      <Button
        type="button"
        variant={showLabel ? "outline" : "ghost"}
        size="sm"
        onClick={() => {
          resetForm();
          setOpen(true);
        }}
        className={
          showLabel
            ? "h-9 gap-1.5"
            : "h-8 px-2 text-[#1e3a8a] hover:bg-blue-50 hover:text-[#1e3a8a]"
        }
        title="تغيير كلمة المرور"
      >
        <KeyRound className="h-3.5 w-3.5" />
        {showLabel ? "تغيير كلمة المرور" : <span className="sr-only">تغيير كلمة المرور</span>}
      </Button>

      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (isPending) return;
          setOpen(next);
          if (!next) resetForm();
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>تعيين كلمة مرور جديدة</DialogTitle>
            <DialogDescription>
              لحساب {displayName}. الكلمة الحالية لا تظهر للإدارة. بعد الحفظ تُغلق جلسته الحالية،
              ويستطيع الدخول بالكلمة الجديدة. بلّغه بها مباشرة.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor={`faculty-password-${memberId}`}>كلمة المرور الجديدة</Label>
              <div className="relative">
                <Input
                  id={`faculty-password-${memberId}`}
                  type={show ? "text" : "password"}
                  autoComplete="new-password"
                  value={password}
                  disabled={isPending || saved}
                  onChange={(event) => setPassword(event.target.value)}
                  className="pl-10"
                />
                <button
                  type="button"
                  className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400"
                  onClick={() => setShow((value) => !value)}
                  aria-label={show ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                >
                  {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`faculty-password-confirm-${memberId}`}>تأكيد كلمة المرور</Label>
              <Input
                id={`faculty-password-confirm-${memberId}`}
                type={show ? "text" : "password"}
                autoComplete="new-password"
                value={confirm}
                disabled={isPending || saved}
                onChange={(event) => setConfirm(event.target.value)}
              />
            </div>
            {error ? <p className="text-sm text-red-600">{error}</p> : null}
            {saved ? (
              <p className="text-sm text-emerald-700">
                تم تغيير كلمة المرور. انسخها أو اقرأها للباحث الآن، فلن تُعرض مرة أخرى بعد إغلاق النافذة.
              </p>
            ) : null}
          </div>

          <DialogFooter className="gap-2 sm:gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={isPending}>
              {saved ? "إغلاق" : "إلغاء"}
            </Button>
            {saved ? (
              <Button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(password);
                    setCopied(true);
                    setError(null);
                  } catch {
                    setCopied(false);
                    setError("تعذّر النسخ. الكلمة ظاهرة في الحقل ويمكن تحديدها يدوياً.");
                  }
                }}
              >
                {copied ? "تم النسخ" : "نسخ الكلمة"}
              </Button>
            ) : (
              <Button type="button" onClick={handleSave} disabled={isPending}>
                {isPending ? (
                  <>
                    <Loader2 className="ml-1 h-4 w-4 animate-spin" />
                    جاري الحفظ...
                  </>
                ) : (
                  "حفظ كلمة المرور"
                )}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
