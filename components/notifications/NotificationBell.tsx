"use client";

import {
  useCallback,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import {
  Bell,
  CheckCheck,
  Loader2,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { isAbortError } from "./fetchUtils";
import {
  NOTIFICATION_COUNT_POLL_MS,
  NOTIFICATION_LIST_POLL_MS,
  requestNotificationRefresh,
} from "./pollingConfig";
import { useNotificationPolling } from "./useNotificationPolling";
import {
  NotificationTypeIcon,
  formatRelativeAr,
  isSafeInternalHref,
  type NotificationListItem,
} from "./shared";

type NotificationBellProps = {
  /** Trusted inbox route from the authenticated layout (researcher, admin, or formation). */
  inboxHref: "/researcher/notifications" | "/admin/notifications" | "/dean/notifications";
};

export function NotificationBell({ inboxHref }: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(0);
  const [items, setItems] = useState<NotificationListItem[]>([]);
  const [loadingCount, setLoadingCount] = useState(true);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [countError, setCountError] = useState(false);
  const [unauthorized, setUnauthorized] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const countAbortRef = useRef<AbortController | null>(null);
  const listAbortRef = useRef<AbortController | null>(null);
  const countRequestIdRef = useRef(0);
  const listRequestIdRef = useRef(0);

  const refreshCount = useCallback(async () => {
    if (unauthorized) return;
    const requestId = ++countRequestIdRef.current;
    countAbortRef.current?.abort();
    const controller = new AbortController();
    countAbortRef.current = controller;
    try {
      const res = await fetch("/api/notifications/unread-count", {
        credentials: "include",
        cache: "no-store",
        signal: controller.signal,
      });
      if (requestId !== countRequestIdRef.current) return;
      if (res.status === 401) {
        setUnauthorized(true);
        setCount(0);
        return;
      }
      if (!res.ok) {
        setCountError(true);
        return;
      }
      const data = (await res.json()) as { count?: number };
      if (requestId !== countRequestIdRef.current) return;
      const nextCount = typeof data.count === "number" ? data.count : 0;
      setCount(nextCount);
      setCountError(false);
      const badgeNav = navigator as Navigator & {
        setAppBadge?: (count?: number) => Promise<void>;
        clearAppBadge?: () => Promise<void>;
      };
      if (nextCount > 0) {
        void badgeNav.setAppBadge?.(nextCount)?.catch(() => undefined);
      } else {
        void badgeNav.clearAppBadge?.()?.catch(() => undefined);
      }
    } catch (error) {
      if (isAbortError(error)) return;
      if (requestId !== countRequestIdRef.current) return;
      setCountError(true);
    } finally {
      if (requestId === countRequestIdRef.current) setLoadingCount(false);
    }
  }, [unauthorized]);

  const refreshList = useCallback(async () => {
    if (unauthorized) return;
    const requestId = ++listRequestIdRef.current;
    listAbortRef.current?.abort();
    const controller = new AbortController();
    listAbortRef.current = controller;
    setLoadingList(true);
    setListError(null);
    try {
      const res = await fetch("/api/notifications?limit=10", {
        credentials: "include",
        cache: "no-store",
        signal: controller.signal,
      });
      if (requestId !== listRequestIdRef.current) return;
      if (res.status === 401) {
        setUnauthorized(true);
        setItems([]);
        return;
      }
      if (!res.ok) {
        setListError("تعذر تحميل الإشعارات");
        return;
      }
      const data = (await res.json()) as { items?: NotificationListItem[] };
      if (requestId !== listRequestIdRef.current) return;
      setItems(Array.isArray(data.items) ? data.items : []);
      setListError(null);
    } catch (error) {
      if (isAbortError(error)) return;
      if (requestId !== listRequestIdRef.current) return;
      setListError("تعذر تحميل الإشعارات");
    } finally {
      if (requestId === listRequestIdRef.current) setLoadingList(false);
    }
  }, [unauthorized]);

  useNotificationPolling({
    enabled: !unauthorized,
    intervalMs: NOTIFICATION_COUNT_POLL_MS,
    onTick: refreshCount,
    refreshOnFocus: true,
    refreshOnCustomEvent: true,
  });

  useNotificationPolling({
    enabled: open && !unauthorized,
    intervalMs: NOTIFICATION_LIST_POLL_MS,
    onTick: refreshList,
    refreshOnFocus: false,
    // Count polling already owns the global custom-event hook for future Firebase.
    refreshOnCustomEvent: false,
  });

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) {
      void refreshList();
      void refreshCount();
    }
  };

  const markOneRead = async (id: string) => {
    try {
      const res = await fetch(`/api/notifications/${id}/read`, {
        method: "PATCH",
        credentials: "include",
        cache: "no-store",
      });
      if (res.status === 401) {
        setUnauthorized(true);
        return;
      }
      if (!res.ok) return;
      setItems((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                isRead: true,
                readAt: item.readAt ?? new Date().toISOString(),
              }
            : item
        )
      );
      void refreshCount();
      requestNotificationRefresh();
    } catch {
      // keep UI stable
    }
  };

  const markAllRead = async () => {
    setMarkingAll(true);
    try {
      const res = await fetch("/api/notifications/read-all", {
        method: "PATCH",
        credentials: "include",
        cache: "no-store",
      });
      if (res.status === 401) {
        setUnauthorized(true);
        return;
      }
      if (!res.ok) return;
      setItems((prev) =>
        prev.map((item) => ({
          ...item,
          isRead: true,
          readAt: item.readAt ?? new Date().toISOString(),
        }))
      );
      setCount(0);
      requestNotificationRefresh();
    } catch {
      // keep UI stable
    } finally {
      setMarkingAll(false);
    }
  };

  const badgeText = count > 99 ? "99+" : String(count);
  const showBadge = !loadingCount && !unauthorized && count > 0;

  let listBody: ReactNode;
  if (unauthorized) {
    listBody = (
      <div className="flex flex-col items-center gap-2 px-4 py-8 text-center text-sm text-slate-500">
        <ShieldAlert className="h-5 w-5" />
        <p>انتهت الجلسة. يرجى تسجيل الدخول مجددًا.</p>
      </div>
    );
  } else if (loadingList && items.length === 0) {
    listBody = (
      <div className="flex items-center justify-center gap-2 px-4 py-8 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        جاري التحميل...
      </div>
    );
  } else if (items.length > 0) {
    listBody = items.map((item) => {
      const content = (
        <div className="flex items-start gap-2.5 w-full min-w-0">
          <NotificationTypeIcon type={item.type} />
          <div className="min-w-0 flex-1 text-start">
            <p
              className={cn(
                "text-sm truncate",
                item.isRead ? "font-medium text-slate-700" : "font-semibold text-slate-900"
              )}
            >
              {item.title}
            </p>
            {item.body ? (
              <p className="text-xs text-slate-500 line-clamp-2 mt-0.5 whitespace-normal">
                {item.body}
              </p>
            ) : null}
            <p className="text-xs text-slate-500 mt-1">
              {formatRelativeAr(item.createdAt)}
            </p>
          </div>
          {!item.isRead ? (
            <span
              className="mt-1 h-2 w-2 rounded-full bg-primary shrink-0"
              aria-label="غير مقروء"
            />
          ) : null}
        </div>
      );

      if (isSafeInternalHref(item.link)) {
        return (
          <DropdownMenuItem
            key={item.id}
            asChild
            className={cn(
              "rounded-none px-3 py-2.5 cursor-pointer focus:bg-slate-50",
              !item.isRead && "bg-primary/[0.04]"
            )}
          >
            <Link
              href={item.link}
              onClick={() => {
                if (!item.isRead) void markOneRead(item.id);
              }}
            >
              {content}
            </Link>
          </DropdownMenuItem>
        );
      }

      return (
        <DropdownMenuItem
          key={item.id}
          className={cn(
            "rounded-none px-3 py-2.5 cursor-pointer focus:bg-slate-50",
            !item.isRead && "bg-primary/[0.04]"
          )}
          onSelect={() => {
            if (!item.isRead) void markOneRead(item.id);
          }}
        >
          {content}
        </DropdownMenuItem>
      );
    });
  } else if (listError) {
    listBody = (
      <div className="flex flex-col items-center gap-2 px-4 py-8 text-center text-sm text-slate-500">
        <p>{listError}</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8"
          onClick={() => void refreshList()}
        >
          <RefreshCw className="h-3.5 w-3.5 ms-1" />
          إعادة المحاولة
        </Button>
      </div>
    );
  } else {
    listBody = (
      <div className="px-4 py-8 text-center text-sm text-slate-500">
        لا توجد إشعارات حاليًا
      </div>
    );
  }

  return (
    <DropdownMenu open={open} onOpenChange={handleOpenChange}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={
            showBadge ? `الإشعارات، ${count} غير مقروء` : "الإشعارات"
          }
          aria-haspopup="menu"
          aria-expanded={open}
        >
          <Bell className="h-5 w-5 text-slate-600" />
          {showBadge ? (
            <span className="absolute -top-0.5 -left-0.5 min-w-[1.1rem] h-[1.1rem] px-1 rounded-full bg-red-500 text-[10px] leading-[1.1rem] text-white text-center font-medium">
              {badgeText}
            </span>
          ) : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        side="bottom"
        sideOffset={8}
        collisionPadding={16}
        avoidCollisions
        className="z-[60] w-[min(22rem,calc(100vw-2rem))] max-w-[calc(100vw-2rem)] p-0"
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <div className="flex items-center justify-between gap-2 px-3 py-2.5 border-b border-slate-100">
          <DropdownMenuLabel className="p-0 text-sm font-semibold text-slate-800">
            الإشعارات
          </DropdownMenuLabel>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs text-primary"
            disabled={markingAll || count === 0 || unauthorized}
            onClick={() => void markAllRead()}
          >
            {markingAll ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CheckCheck className="h-3.5 w-3.5" />
            )}
            <span className="ms-1">تعليم الكل كمقروء</span>
          </Button>
        </div>

        <div className="max-h-[min(22rem,70vh)] overflow-y-auto py-1" role="menu">
          {listBody}
        </div>

        <DropdownMenuSeparator />
        <div className="px-2 py-1.5">
          <DropdownMenuItem asChild className="justify-center text-sm text-primary font-medium">
            <Link href={inboxHref} onClick={() => setOpen(false)}>
              عرض جميع الإشعارات
            </Link>
          </DropdownMenuItem>
        </div>

        {countError ? (
          <div className="px-3 py-2 text-xs text-amber-700 border-t border-slate-100">
            تعذر تحديث عداد الإشعارات
          </div>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
