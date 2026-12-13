"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  BellRing,
  CheckCheck,
  ChevronDown,
  Filter,
  FilterX,
  Inbox,
  Loader2,
  MailOpen,
  RefreshCw,
  Search,
  ShieldAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  KNOWN_NOTIFICATION_TYPES,
  NOTIFICATION_TYPE_LABELS_AR,
} from "@/lib/notifications/catalog";
import { isAbortError } from "./fetchUtils";
import {
  NOTIFICATION_COUNT_POLL_MS,
  NOTIFICATION_REFRESH_EVENT,
  requestNotificationRefresh,
} from "./pollingConfig";
import { useNotificationPolling } from "./useNotificationPolling";
import {
  NotificationCategoryBadge,
  NotificationTypeIcon,
  dateGroupLabelAr,
  formatFullDateAr,
  formatRelativeAr,
  isSafeInternalHref,
  type NotificationListItem,
} from "./shared";

type ReadState = "all" | "unread" | "read";

type Stats = {
  total: number;
  unread: number;
  read: number;
};

type Filters = {
  readState: ReadState;
  type: string;
  q: string;
  from: string;
  to: string;
};

const EMPTY_STATS: Stats = { total: 0, unread: 0, read: 0 };

const INITIAL_FILTERS: Filters = {
  readState: "all",
  type: "__all__",
  q: "",
  from: "",
  to: "",
};

function buildListQuery(filters: Filters, cursor: string | null, limit = 20): string {
  const params = new URLSearchParams();
  params.set("limit", String(limit));
  if (cursor) params.set("cursor", cursor);
  if (filters.readState !== "all") params.set("readState", filters.readState);
  if (filters.type !== "__all__") params.set("type", filters.type);
  if (filters.q.trim()) params.set("q", filters.q.trim());
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  return params.toString();
}

function groupItems(items: NotificationListItem[]) {
  const groups: { label: string; items: NotificationListItem[] }[] = [];
  for (const item of items) {
    const label = dateGroupLabelAr(item.createdAt);
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.items.push(item);
    else groups.push({ label, items: [item] });
  }
  return groups;
}

function FilterFields({
  filters,
  setFilters,
}: {
  filters: Filters;
  setFilters: Dispatch<SetStateAction<Filters>>;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
      <div className="sm:col-span-2 lg:col-span-1">
        <Label className="text-xs text-slate-600">النوع</Label>
        <Select
          value={filters.type}
          onValueChange={(value) =>
            setFilters((prev) => ({ ...prev, type: value }))
          }
        >
          <SelectTrigger className="mt-1 h-9 text-sm w-full">
            <SelectValue placeholder="كل الأنواع" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">كل الأنواع</SelectItem>
            {KNOWN_NOTIFICATION_TYPES.map((type) => (
              <SelectItem key={type} value={type}>
                {NOTIFICATION_TYPE_LABELS_AR[type]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div>
        <Label htmlFor="notif-from" className="text-xs text-slate-600">
          من تاريخ
        </Label>
        <Input
          id="notif-from"
          type="date"
          value={filters.from}
          className="mt-1 h-9 text-sm w-full"
          onChange={(e) =>
            setFilters((prev) => ({ ...prev, from: e.target.value }))
          }
        />
      </div>
      <div>
        <Label htmlFor="notif-to" className="text-xs text-slate-600">
          إلى تاريخ
        </Label>
        <Input
          id="notif-to"
          type="date"
          value={filters.to}
          className="mt-1 h-9 text-sm w-full"
          onChange={(e) =>
            setFilters((prev) => ({ ...prev, to: e.target.value }))
          }
        />
      </div>
    </div>
  );
}

export function NotificationCenter({
  initialSection = "all",
  variant = "inbox",
}: {
  initialSection?: "all" | "private";
  variant?: "inbox" | "admin";
}) {
  const router = useRouter();
  const [filters, setFilters] = useState<Filters>({
    ...INITIAL_FILTERS,
    type: initialSection === "private" ? "ADMIN_PRIVATE" : INITIAL_FILTERS.type,
  });
  const [debouncedQ, setDebouncedQ] = useState("");
  const [items, setItems] = useState<NotificationListItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [stats, setStats] = useState<Stats>(EMPTY_STATS);
  const [initialLoading, setInitialLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [statsLoading, setStatsLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [statsError, setStatsError] = useState(false);
  const [unauthorized, setUnauthorized] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const listAbortRef = useRef<AbortController | null>(null);
  const statsAbortRef = useRef<AbortController | null>(null);
  const listRequestIdRef = useRef(0);
  const statsRequestIdRef = useRef(0);
  const activeFiltersRef = useRef(filters);
  const statsSnapshotRef = useRef<Stats>(EMPTY_STATS);

  const effectiveFilters = useMemo(
    () => ({ ...filters, q: debouncedQ }),
    [filters, debouncedQ]
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQ(filters.q.trim());
    }, 350);
    return () => window.clearTimeout(timer);
  }, [filters.q]);

  const fetchStats = useCallback(async (opts?: { silent?: boolean }) => {
    if (unauthorized) return null;
    const requestId = ++statsRequestIdRef.current;
    statsAbortRef.current?.abort();
    const controller = new AbortController();
    statsAbortRef.current = controller;
    if (!opts?.silent) {
      setStatsLoading(true);
      setStatsError(false);
    }
    try {
      const res = await fetch("/api/notifications/stats", {
        credentials: "include",
        cache: "no-store",
        signal: controller.signal,
      });
      if (requestId !== statsRequestIdRef.current) return null;
      if (res.status === 401) {
        setUnauthorized(true);
        return null;
      }
      if (!res.ok) {
        if (!opts?.silent) setStatsError(true);
        return null;
      }
      const data = (await res.json()) as Stats;
      if (requestId !== statsRequestIdRef.current) return null;
      const next = {
        total: Number(data.total) || 0,
        unread: Number(data.unread) || 0,
        read: Number(data.read) || 0,
      };
      setStats(next);
      setStatsError(false);
      return next;
    } catch (error) {
      if (isAbortError(error)) return null;
      if (requestId !== statsRequestIdRef.current) return null;
      if (!opts?.silent) setStatsError(true);
      return null;
    } finally {
      if (requestId === statsRequestIdRef.current && !opts?.silent) {
        setStatsLoading(false);
      }
    }
  }, [unauthorized]);

  const fetchPage = useCallback(
    async (opts: {
      cursor: string | null;
      append: boolean;
      filters: Filters;
      soft?: boolean;
    }) => {
      if (unauthorized) return;
      const requestId = ++listRequestIdRef.current;
      listAbortRef.current?.abort();
      const controller = new AbortController();
      listAbortRef.current = controller;

      if (opts.append) setLoadingMore(true);
      else if (!opts.soft) {
        setInitialLoading(true);
        setListError(null);
      }

      try {
        const qs = buildListQuery(opts.filters, opts.cursor);
        const res = await fetch(`/api/notifications?${qs}`, {
          credentials: "include",
          cache: "no-store",
          signal: controller.signal,
        });
        if (requestId !== listRequestIdRef.current) return;
        if (res.status === 401) {
          setUnauthorized(true);
          return;
        }
        if (!res.ok) {
          if (!opts.append && !opts.soft) {
            setListError("تعذر تحميل الإشعارات. حاول مرة أخرى.");
            setItems([]);
            setNextCursor(null);
          }
          return;
        }
        const data = (await res.json()) as {
          items?: NotificationListItem[];
          nextCursor?: string | null;
        };
        if (requestId !== listRequestIdRef.current) return;
        const pageItems = Array.isArray(data.items) ? data.items : [];
        setItems((prev) => {
          if (!opts.append) {
            if (!opts.soft || opts.cursor) return pageItems;
            // Soft refresh: replace first page, keep any older appended items
            // that are not in the fresh page (avoid wiping scroll context abruptly
            // when only stats changed without new rows).
            if (prev.length <= pageItems.length) return pageItems;
            const freshIds = new Set(pageItems.map((item) => item.id));
            const rest = prev.filter((item) => !freshIds.has(item.id));
            return [...pageItems, ...rest];
          }
          const seen = new Set(prev.map((item) => item.id));
          const merged = [...prev];
          for (const item of pageItems) {
            if (!seen.has(item.id)) merged.push(item);
          }
          return merged;
        });
        if (!opts.soft || !opts.append) {
          setNextCursor(data.nextCursor ?? null);
        }
        setListError(null);
      } catch (error) {
        if (isAbortError(error)) return;
        if (requestId !== listRequestIdRef.current) return;
        if (!opts.append && !opts.soft) {
          setListError("تعذر تحميل الإشعارات. حاول مرة أخرى.");
        }
      } finally {
        if (requestId === listRequestIdRef.current) {
          setInitialLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [unauthorized]
  );

  useEffect(() => {
    activeFiltersRef.current = effectiveFilters;
    void fetchPage({ cursor: null, append: false, filters: effectiveFilters });
  }, [effectiveFilters, fetchPage]);

  useEffect(() => {
    void fetchStats().then((next) => {
      if (next) statsSnapshotRef.current = next;
    });
  }, [fetchStats]);

  // Soft sync while center is open: poll stats every 30s; reload first page only if totals change.
  useNotificationPolling({
    enabled: !unauthorized,
    intervalMs: NOTIFICATION_COUNT_POLL_MS,
    refreshOnFocus: true,
    refreshOnCustomEvent: false,
    onTick: async () => {
      const next = await fetchStats({ silent: true });
      if (!next) return;
      const prev = statsSnapshotRef.current;
      const changed =
        next.total !== prev.total ||
        next.unread !== prev.unread ||
        next.read !== prev.read;
      statsSnapshotRef.current = next;
      if (changed) {
        void fetchPage({
          cursor: null,
          append: false,
          filters: activeFiltersRef.current,
          soft: true,
        });
      }
    },
  });

  useEffect(() => {
    const onRefresh = () => {
      void fetchStats({ silent: true }).then((next) => {
        if (next) statsSnapshotRef.current = next;
      });
      void fetchPage({
        cursor: null,
        append: false,
        filters: activeFiltersRef.current,
        soft: true,
      });
    };
    window.addEventListener(NOTIFICATION_REFRESH_EVENT, onRefresh);
    return () => window.removeEventListener(NOTIFICATION_REFRESH_EVENT, onRefresh);
  }, [fetchPage, fetchStats]);

  useEffect(() => {
    return () => {
      listAbortRef.current?.abort();
      statsAbortRef.current?.abort();
    };
  }, []);

  const clearFilters = () => {
    setFilters(INITIAL_FILTERS);
    setDebouncedQ("");
  };

  const hasListFilters =
    filters.readState !== "all" ||
    filters.type !== "__all__" ||
    Boolean(filters.q.trim()) ||
    Boolean(filters.from) ||
    Boolean(filters.to);

  const hasAdvancedFilters =
    filters.type !== "__all__" ||
    Boolean(filters.from) ||
    Boolean(filters.to);

  const markOneRead = async (id: string, opts?: { navigateTo?: string | null }) => {
    setMarkingId(id);
    try {
      const target = items.find((item) => item.id === id);
      if (target && !target.isRead) {
        const res = await fetch(`/api/notifications/${id}/read`, {
          method: "PATCH",
          credentials: "include",
          cache: "no-store",
        });
        if (res.status === 401) {
          setUnauthorized(true);
          return;
        }
        if (res.ok) {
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
          setStats((prev) => {
            const next = {
              ...prev,
              unread: Math.max(0, prev.unread - 1),
              read: prev.read + 1,
            };
            statsSnapshotRef.current = next;
            return next;
          });
          requestNotificationRefresh();
        }
      }
      if (opts?.navigateTo && isSafeInternalHref(opts.navigateTo)) {
        router.push(opts.navigateTo);
      }
    } catch {
      // keep UI stable
    } finally {
      setMarkingId(null);
    }
  };

  const markAllRead = async () => {
    if (stats.unread === 0 || markingAll) return;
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
      const nextStats = {
        total: stats.total,
        unread: 0,
        read: stats.total,
      };
      setStats(nextStats);
      statsSnapshotRef.current = nextStats;
      requestNotificationRefresh();
      void fetchPage({
        cursor: null,
        append: false,
        filters: activeFiltersRef.current,
        soft: true,
      });
    } catch {
      // keep UI stable
    } finally {
      setMarkingAll(false);
    }
  };

  const groups = groupItems(items);
  const showEmptyInbox =
    !initialLoading &&
    !listError &&
    items.length === 0 &&
    !hasListFilters &&
    stats.total === 0;
  const showNoMatches =
    !initialLoading &&
    !listError &&
    items.length === 0 &&
    (hasListFilters || stats.total > 0);

  const markAllDisabled = markingAll || stats.unread === 0;

  if (unauthorized) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-4 py-12 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-slate-400" />
        <p className="mt-3 text-sm text-slate-600">انتهت الجلسة. يرجى تسجيل الدخول مجددًا.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3 md:space-y-5 min-w-0">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between min-w-0">
        <div className="min-w-0">
          <h1 className="text-xl md:text-2xl font-bold text-slate-900">مركز الإشعارات</h1>
          <p className="mt-1 text-sm text-slate-500 leading-relaxed max-w-2xl">
            تابع جميع إشعاراتك ومستجدات نشاطاتك على المنصة.
          </p>
        </div>
        <Button
          type="button"
          className={cn(
            "shrink-0 h-9 md:h-10",
            markAllDisabled
              ? "bg-slate-100 text-slate-400 border border-slate-200 hover:bg-slate-100 cursor-not-allowed opacity-80"
              : "bg-[#2563EB] hover:bg-[#1d4ed8] text-white"
          )}
          disabled={markAllDisabled}
          aria-disabled={markAllDisabled}
          title={
            stats.unread === 0
              ? "لا توجد إشعارات غير مقروءة"
              : "تعليم جميع الإشعارات كمقروءة"
          }
          onClick={() => void markAllRead()}
        >
          {markingAll ? (
            <Loader2 className="h-4 w-4 animate-spin ms-1" />
          ) : (
            <CheckCheck className="h-4 w-4 ms-1" />
          )}
          تعليم الكل كمقروء
        </Button>
      </div>

      <div className="grid grid-cols-3 gap-1.5 sm:gap-3 min-w-0">
        {(
          [
            {
              key: "all" as const,
              short: "الكل",
              label: "جميع الإشعارات",
              value: stats.total,
              icon: Inbox,
            },
            {
              key: "unread" as const,
              short: "غير المقروءة",
              label: "غير المقروءة",
              value: stats.unread,
              icon: BellRing,
            },
            {
              key: "read" as const,
              short: "المقروءة",
              label: "المقروءة",
              value: stats.read,
              icon: MailOpen,
            },
          ] as const
        ).map((card) => {
          const active = filters.readState === card.key;
          const Icon = card.icon;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() =>
                setFilters((prev) => ({ ...prev, readState: card.key }))
              }
              className={cn(
                "min-w-0 rounded-lg sm:rounded-xl border bg-white px-1.5 py-2 sm:px-4 sm:py-3 text-start transition-colors",
                active
                  ? "border-[#2563EB] ring-1 ring-[#2563EB]/30"
                  : "border-slate-200 hover:border-slate-300"
              )}
              aria-pressed={active}
              aria-label={card.label}
            >
              <div className="flex items-center gap-1 sm:gap-1.5 text-slate-500">
                <Icon className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0" aria-hidden />
                <p className="text-[10px] sm:text-xs truncate leading-tight">
                  <span className="sm:hidden">{card.short}</span>
                  <span className="hidden sm:inline">{card.label}</span>
                </p>
              </div>
              <p className="mt-0.5 sm:mt-1 text-base sm:text-2xl font-bold text-slate-900 tabular-nums leading-none">
                {statsLoading && !statsError ? "…" : card.value}
              </p>
            </button>
          );
        })}
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setFilters((prev) => ({ ...prev, type: "__all__" }))}
          className={cn(
            "h-9 rounded-lg px-3 text-sm font-medium",
            filters.type === "ADMIN_PRIVATE"
              ? "border border-slate-200 bg-white text-slate-600"
              : "bg-[#2563EB] text-white"
          )}
        >
          كل الإشعارات
        </button>
        <button
          type="button"
          onClick={() => setFilters((prev) => ({ ...prev, type: "ADMIN_PRIVATE" }))}
          className={cn(
            "h-9 rounded-lg px-3 text-sm font-medium",
            filters.type === "ADMIN_PRIVATE"
              ? "bg-amber-600 text-white"
              : "border border-amber-200 bg-amber-50 text-amber-800"
          )}
        >
          إشعارات خاصة
        </button>
      </div>

      {statsError ? (
        <div className="flex items-center gap-2 text-xs text-amber-700">
          <span>تعذر تحديث الإحصاءات</span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2"
            onClick={() => void fetchStats()}
          >
            <RefreshCw className="h-3.5 w-3.5 ms-1" />
            إعادة
          </Button>
        </div>
      ) : null}

      <div className="rounded-xl border border-slate-200 bg-white p-3 md:p-4 space-y-3 min-w-0">
        <div>
          <Label htmlFor="notif-search" className="text-xs text-slate-600">
            بحث
          </Label>
          <div className="relative mt-1">
            <Search className="absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              id="notif-search"
              value={filters.q}
              maxLength={100}
              placeholder="ابحث في العنوان أو المحتوى…"
              className="pr-9 h-9 text-sm w-full"
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, q: e.target.value }))
              }
            />
          </div>
        </div>

        {/* Desktop filters */}
        <div className="hidden md:block">
          <FilterFields filters={filters} setFilters={setFilters} />
        </div>

        {/* Mobile collapsible filters */}
        <div className="md:hidden">
          <button
            type="button"
            className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700"
            aria-expanded={mobileFiltersOpen}
            onClick={() => setMobileFiltersOpen((open) => !open)}
          >
            <span className="inline-flex items-center gap-1.5 min-w-0">
              <Filter className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span className="font-medium">تصفية الإشعارات</span>
              {hasAdvancedFilters ? (
                <span className="rounded-full bg-[#2563EB]/10 px-1.5 py-0.5 text-[10px] text-[#2563EB]">
                  نشط
                </span>
              ) : null}
            </span>
            <ChevronDown
              className={cn(
                "h-4 w-4 text-slate-400 transition-transform",
                mobileFiltersOpen && "rotate-180"
              )}
              aria-hidden
            />
          </button>
          {mobileFiltersOpen ? (
            <div className="mt-3 space-y-3">
              <FilterFields filters={filters} setFilters={setFilters} />
            </div>
          ) : null}
        </div>

        {hasListFilters ? (
          <div className="flex justify-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8"
              onClick={clearFilters}
            >
              <FilterX className="h-3.5 w-3.5 ms-1" />
              مسح التصفية
            </Button>
          </div>
        ) : null}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden min-w-0">
        {initialLoading && items.length === 0 ? (
          <div className="divide-y divide-slate-100">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="px-3 md:px-4 py-2.5 animate-pulse">
                <div className="flex gap-3">
                  <div className="h-8 w-8 rounded-full bg-slate-100" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3 w-1/3 rounded bg-slate-100" />
                    <div className="h-3 w-2/3 rounded bg-slate-100" />
                  </div>
                  <div className="hidden md:block h-3 w-20 rounded bg-slate-100" />
                </div>
              </div>
            ))}
          </div>
        ) : listError ? (
          <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
            <p className="text-sm text-slate-600">{listError}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                void fetchPage({
                  cursor: null,
                  append: false,
                  filters: activeFiltersRef.current,
                })
              }
            >
              <RefreshCw className="h-3.5 w-3.5 ms-1" />
              إعادة المحاولة
            </Button>
          </div>
        ) : showEmptyInbox ? (
          <div className="flex flex-col items-center gap-2 px-4 py-14 text-center">
            <Bell className="h-8 w-8 text-slate-300" />
            <p className="text-sm font-medium text-slate-700">
              {filters.type === "ADMIN_PRIVATE" ? "لا توجد إشعارات خاصة بعد" : "لا توجد إشعارات بعد"}
            </p>
            <p className="text-xs text-slate-500">
              {filters.type === "ADMIN_PRIVATE" && variant === "admin"
                ? "تظهر هنا الرسائل الخاصة بعد إرسالها إلى الباحث."
                : "ستظهر هنا رسائلك وإشعارات التعاون العلمي عند وصولها."}
            </p>
          </div>
        ) : showNoMatches ? (
          <div className="flex flex-col items-center gap-2 px-4 py-14 text-center">
            <Search className="h-8 w-8 text-slate-300" />
            <p className="text-sm font-medium text-slate-700">
              {filters.type === "ADMIN_PRIVATE" ? "لا توجد إشعارات خاصة" : "لا نتائج مطابقة"}
            </p>
            <p className="text-xs text-slate-500">جرّب تعديل البحث أو مسح التصفية.</p>
            <Button type="button" variant="outline" size="sm" onClick={clearFilters}>
              مسح التصفية
            </Button>
          </div>
        ) : (
          <div>
            {filters.type === "ADMIN_PRIVATE" ? (
              <div className="border-b border-amber-100 bg-amber-50 px-3 py-2 md:px-4">
                <h2 className="text-sm font-semibold text-amber-900">إشعارات خاصة</h2>
                <p className="text-[11px] text-amber-800">
                  {variant === "admin"
                    ? "الرسائل الخاصة المرسلة إلى الباحثين. تبقى محفوظة هنا."
                    : "الرسائل المباشرة الواردة من الإدارة."}
                </p>
              </div>
            ) : null}
            {groups.map((group) => (
              <section key={group.label}>
                <div className="sticky top-0 z-[1] bg-slate-50/95 backdrop-blur border-b border-slate-100 px-3 md:px-4 py-1.5">
                  <h2 className="text-xs font-semibold text-slate-600">{group.label}</h2>
                </div>
                <ul className="divide-y divide-slate-100">
                  {group.items.map((item) => {
                    const safeLink = isSafeInternalHref(item.link) ? item.link : null;
                    return (
                      <li
                        key={item.id}
                        className={cn(
                          "px-3 md:px-4 py-2.5 transition-colors min-w-0",
                          item.isRead ? "bg-white" : "bg-[#2563EB]/[0.04]"
                        )}
                      >
                        <div className="flex items-start gap-2.5 md:gap-3 min-w-0">
                          <div className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-full bg-slate-50 border border-slate-100 shrink-0">
                            <NotificationTypeIcon type={item.type} />
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-start gap-2 min-w-0">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <p
                                    className={cn(
                                      "text-sm text-slate-900 break-words",
                                      item.isRead ? "font-medium" : "font-semibold"
                                    )}
                                  >
                                    {item.title}
                                  </p>
                                  <NotificationCategoryBadge type={item.type} />
                                  {!item.isRead && !item.sentCopy ? (
                                    <span
                                      className="h-2 w-2 rounded-full bg-[#2563EB] shrink-0"
                                      aria-label="غير مقروء"
                                    />
                                  ) : null}
                                </div>
                                {item.sentCopy && item.recipientName ? (
                                  <p className="mt-0.5 text-[11px] font-medium text-amber-800">
                                    إلى: {item.recipientName}
                                  </p>
                                ) : null}
                                {item.body ? (
                                  <p className="mt-1 text-xs md:text-sm text-slate-600 whitespace-pre-wrap break-words">
                                    {item.body}
                                  </p>
                                ) : null}
                              </div>

                              {/* Desktop meta column (visually left in RTL) */}
                              <div className="hidden md:flex flex-col items-end gap-1.5 shrink-0 w-[9.5rem]">
                                <p className="text-[11px] text-slate-500 text-end leading-tight">
                                  {formatRelativeAr(item.createdAt)}
                                </p>
                                <p
                                  className="text-[10px] text-slate-400 text-end leading-tight"
                                  title={item.createdAt}
                                >
                                  {formatFullDateAr(item.createdAt)}
                                </p>
                                <div className="flex flex-wrap justify-end gap-1.5 mt-0.5">
                                  {safeLink ? (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      className="h-7 min-h-7 px-2 text-xs"
                                      disabled={markingId === item.id}
                                      onClick={() => {
                                        if (item.sentCopy) {
                                          router.push(safeLink);
                                          return;
                                        }
                                        void markOneRead(item.id, {
                                          navigateTo: safeLink,
                                        });
                                      }}
                                    >
                                      فتح
                                    </Button>
                                  ) : null}
                                  {!item.isRead && !item.sentCopy ? (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="ghost"
                                      className="h-7 min-h-7 px-2 text-xs text-[#2563EB]"
                                      disabled={markingId === item.id}
                                      aria-label="تعليم كمقروء"
                                      onClick={() => void markOneRead(item.id)}
                                    >
                                      {markingId === item.id ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                      ) : (
                                        "مقروء"
                                      )}
                                    </Button>
                                  ) : null}
                                </div>
                              </div>
                            </div>

                            {/* Mobile meta + actions */}
                            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 md:hidden">
                              <p className="text-[11px] text-slate-400">
                                {formatRelativeAr(item.createdAt)}
                              </p>
                              <div className="flex flex-wrap gap-1.5">
                                {safeLink ? (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-8 min-h-8 px-2.5 text-xs"
                                    disabled={markingId === item.id}
                                    onClick={() => {
                                      if (item.sentCopy) {
                                        router.push(safeLink);
                                        return;
                                      }
                                      void markOneRead(item.id, {
                                        navigateTo: safeLink,
                                      });
                                    }}
                                  >
                                    فتح
                                  </Button>
                                ) : null}
                                {!item.isRead && !item.sentCopy ? (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    className="h-8 min-h-8 px-2.5 text-xs text-[#2563EB]"
                                    disabled={markingId === item.id}
                                    aria-label="تعليم كمقروء"
                                    onClick={() => void markOneRead(item.id)}
                                  >
                                    {markingId === item.id ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      "مقروء"
                                    )}
                                  </Button>
                                ) : null}
                              </div>
                            </div>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}

            <div className="border-t border-slate-100 px-4 py-3 flex justify-center">
              {nextCursor ? (
                <Button
                  type="button"
                  variant="outline"
                  className="h-9"
                  disabled={loadingMore}
                  onClick={() =>
                    void fetchPage({
                      cursor: nextCursor,
                      append: true,
                      filters: activeFiltersRef.current,
                    })
                  }
                >
                  {loadingMore ? (
                    <Loader2 className="h-4 w-4 animate-spin ms-1" />
                  ) : null}
                  تحميل المزيد
                </Button>
              ) : (
                <p className="text-xs text-slate-400 py-1">لا مزيد من الإشعارات</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
