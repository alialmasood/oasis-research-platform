"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ImagePlus, UserRoundPen } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

type Props = {
  needsTripleNameCompletion: boolean;
  needsAvatarUpload: boolean;
};

/**
 * تنبيه إجباري لإكمال الاسم الثلاثي و/أو الصورة الشخصية.
 */
export function ProfileCompletionReminder({
  needsTripleNameCompletion,
  needsAvatarUpload,
}: Props) {
  const pathname = usePathname();
  const needsAny = needsTripleNameCompletion || needsAvatarUpload;
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!needsAny) {
      setOpen(false);
      return;
    }
    if (pathname?.startsWith("/researcher/profile")) {
      setOpen(false);
      return;
    }
    setOpen(true);
  }, [needsAny, pathname]);

  const href = useMemo(() => {
    if (needsTripleNameCompletion) return "/researcher/profile?completeName=1";
    if (needsAvatarUpload) return "/researcher/profile?completeAvatar=1";
    return "/researcher/profile";
  }, [needsTripleNameCompletion, needsAvatarUpload]);

  const title = useMemo(() => {
    if (needsTripleNameCompletion && needsAvatarUpload) {
      return "إكمال بيانات الملف الشخصي";
    }
    if (needsAvatarUpload) return "رفع الصورة الشخصية";
    return "إكمال الاسم الثلاثي";
  }, [needsTripleNameCompletion, needsAvatarUpload]);

  if (!needsAny) return null;

  return (
    <Dialog open={open} onOpenChange={() => setOpen(true)}>
      <DialogContent
        showCloseButton={false}
        onEscapeKeyDown={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
        className="max-w-md gap-0 overflow-hidden rounded-2xl border-slate-200 p-0 sm:max-w-md"
      >
        <div className="border-b border-amber-100 bg-gradient-to-l from-amber-50 to-white px-5 py-4">
          <DialogHeader className="gap-2 text-right">
            <div className="mb-1 flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
              {needsAvatarUpload && !needsTripleNameCompletion ? (
                <ImagePlus className="h-5 w-5" />
              ) : (
                <UserRoundPen className="h-5 w-5" />
              )}
            </div>
            <DialogTitle className="text-base font-bold text-[#1e3a5f] sm:text-lg">
              {title}
            </DialogTitle>
            <DialogDescription asChild>
              <div className="space-y-2 text-sm leading-relaxed text-slate-600">
                <p>
                  لإكمال ظهوركم الأكاديمي في المنصة نرجو التكرم باستكمال ما يلي
                  من الملف الشخصي:
                </p>
                <ul className="space-y-1.5 text-slate-700">
                  {needsTripleNameCompletion ? (
                    <li className="flex items-start gap-2">
                      <UserRoundPen className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                      <span>
                        إدخال{" "}
                        <span className="font-semibold">
                          الاسم الثلاثي بالعربية
                        </span>{" "}
                        (ثلاثة أسماء على الأقل).
                      </span>
                    </li>
                  ) : null}
                  {needsAvatarUpload ? (
                    <li className="flex items-start gap-2">
                      <ImagePlus className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                      <span>
                        رفع{" "}
                        <span className="font-semibold">الصورة الشخصية</span>{" "}
                        الرسمية للملف بحجم{" "}
                        <span className="font-semibold">أقل من 1 ميجابايت</span>
                        .
                      </span>
                    </li>
                  ) : null}
                </ul>
              </div>
            </DialogDescription>
          </DialogHeader>
        </div>
        <DialogFooter className="flex-col gap-2 border-t border-slate-100 bg-slate-50/80 px-5 py-4 sm:flex-row sm:justify-start">
          <Button asChild className="w-full bg-[#0f2744] hover:bg-[#163556] sm:w-auto">
            <Link href={href}>إكمال الملف الآن</Link>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
