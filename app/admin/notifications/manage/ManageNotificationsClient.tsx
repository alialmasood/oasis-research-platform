"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCheck,
  Loader2,
  RefreshCw,
  Send,
  Users,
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type AudienceType = "ALL" | "COLLEGE" | "DEPARTMENT" | "USERS";

type ResearcherOption = {
  id: string;
  name: string;
  email: string;
  entity: string | null;
  department: string | null;
};

type Campaign = {
  id: string;
  title: string;
  body: string;
  audienceType: string;
  audienceLabelAr: string;
  targetCount: number;
  successCount: number;
  failedCount: number;
  status: string;
  createdAt: string;
  completedAt: string | null;
  adminName: string | null;
};

type Tab = "send" | "history";

const AUDIENCE_OPTIONS: { value: AudienceType; label: string }[] = [
  { value: "ALL", label: "جميع الباحثين" },
  { value: "COLLEGE", label: "باحثو كلية محددة" },
  { value: "DEPARTMENT", label: "باحثو قسم علمي محدد" },
  { value: "USERS", label: "باحث محدد أو مجموعة باحثين" },
];

function newIdempotencyKey() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `admin-notif-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function statusLabel(status: string) {
  switch (status) {
    case "COMPLETED":
      return "مكتمل";
    case "PARTIAL":
      return "جزئي";
    case "FAILED":
      return "فشل";
    case "PENDING":
      return "قيد التنفيذ";
    default:
      return status;
  }
}

function formatWhen(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("ar-IQ", {
    timeZone: "Asia/Baghdad",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ManageNotificationsClient({
  lockedEntity,
}: {
  lockedEntity?: string;
} = {}) {
  const [tab, setTab] = useState<Tab>("send");
  const [audienceType, setAudienceType] = useState<AudienceType>("ALL");
  const [entity, setEntity] = useState(lockedEntity ?? "");
  const [department, setDepartment] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [entities, setEntities] = useState<string[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [researcherQuery, setResearcherQuery] = useState("");
  const [researcherResults, setResearcherResults] = useState<ResearcherOption[]>([]);
  const [selectedResearchers, setSelectedResearchers] = useState<ResearcherOption[]>([]);
  const [previewCount, setPreviewCount] = useState<number | null>(null);
  const [previewLabel, setPreviewLabel] = useState("");
  const [previewLoading, setPreviewLoading] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(newIdempotencyKey);
  const [history, setHistory] = useState<Campaign[]>([]);
  const [historyCursor, setHistoryCursor] = useState<string | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const sendLockRef = useRef(false);
  const previewTimerRef = useRef<number | null>(null);

  const loadOptions = useCallback(async (entityFilter?: string) => {
    const scopedEntity = lockedEntity || entityFilter;
    const qs = scopedEntity ? `?entity=${encodeURIComponent(scopedEntity)}` : "";
    const res = await fetch(`/api/admin/notifications/options${qs}`, {
      credentials: "include",
      cache: "no-store",
    });
    if (!res.ok) return;
    const data = (await res.json()) as { entities?: string[]; departments?: string[] };
    if (!entityFilter && Array.isArray(data.entities)) setEntities(data.entities);
    if (Array.isArray(data.departments)) setDepartments(data.departments);
  }, [lockedEntity]);

  const loadHistory = useCallback(async (opts?: { append?: boolean; cursor?: string | null }) => {
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const params = new URLSearchParams({ limit: "20" });
      if (opts?.cursor) params.set("cursor", opts.cursor);
      const res = await fetch(`/api/admin/notifications/history?${params}`, {
        credentials: "include",
        cache: "no-store",
      });
      if (!res.ok) {
        setHistoryError("تعذر تحميل السجل");
        return;
      }
      const data = (await res.json()) as {
        items?: Campaign[];
        nextCursor?: string | null;
      };
      const items = Array.isArray(data.items) ? data.items : [];
      setHistory((prev) => (opts?.append ? [...prev, ...items] : items));
      setHistoryCursor(data.nextCursor ?? null);
    } catch {
      setHistoryError("تعذر تحميل السجل");
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOptions();
  }, [loadOptions]);

  useEffect(() => {
    if (tab === "history") void loadHistory();
  }, [tab, loadHistory]);

  useEffect(() => {
    if (audienceType === "COLLEGE" || audienceType === "DEPARTMENT" || lockedEntity) {
      void loadOptions(lockedEntity || entity || undefined);
    }
  }, [audienceType, entity, loadOptions, lockedEntity]);

  useEffect(() => {
    if (audienceType !== "USERS") return;
    const timer = window.setTimeout(async () => {
      const params = new URLSearchParams({ limit: "20" });
      if (researcherQuery.trim()) params.set("q", researcherQuery.trim());
      if (lockedEntity || entity) params.set("entity", lockedEntity || entity);
      if (department) params.set("department", department);
      const res = await fetch(`/api/admin/notifications/researchers?${params}`, {
        credentials: "include",
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as { items?: ResearcherOption[] };
      setResearcherResults(Array.isArray(data.items) ? data.items : []);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [audienceType, researcherQuery, entity, department, lockedEntity]);

  const buildAudiencePayload = useCallback(() => {
    return {
      audienceType,
      entity: lockedEntity || entity || null,
      department: department || null,
      userIds: selectedResearchers.map((r) => r.id),
    };
  }, [audienceType, entity, department, selectedResearchers, lockedEntity]);

  const refreshPreview = useCallback(async () => {
    setPreviewLoading(true);
    setFormError(null);
    try {
      const res = await fetch("/api/admin/notifications/preview", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildAudiencePayload()),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPreviewCount(null);
        setPreviewLabel("");
        setFormError(data?.error ?? "تعذر حساب عدد المستلمين");
        return;
      }
      setPreviewCount(typeof data.count === "number" ? data.count : 0);
      setPreviewLabel(typeof data.labelAr === "string" ? data.labelAr : "");
    } catch {
      setFormError("تعذر حساب عدد المستلمين");
    } finally {
      setPreviewLoading(false);
    }
  }, [buildAudiencePayload]);

  useEffect(() => {
    if (previewTimerRef.current) window.clearTimeout(previewTimerRef.current);
    previewTimerRef.current = window.setTimeout(() => {
      void refreshPreview();
    }, 350);
    return () => {
      if (previewTimerRef.current) window.clearTimeout(previewTimerRef.current);
    };
  }, [refreshPreview]);

  const canSubmit = useMemo(() => {
    if (!title.trim() || !body.trim()) return false;
    if (previewCount == null || previewCount < 1) return false;
    if (audienceType === "COLLEGE" && !entity) return false;
    if (audienceType === "DEPARTMENT" && (!entity || !department)) return false;
    if (audienceType === "USERS" && selectedResearchers.length === 0) return false;
    return true;
  }, [title, body, previewCount, audienceType, entity, department, selectedResearchers]);

  const openConfirm = () => {
    setFormError(null);
    setFormSuccess(null);
    if (!canSubmit) {
      setFormError("أكمل الحقول المطلوبة وتأكد من وجود مستلمين مؤهلين");
      return;
    }
    setConfirmOpen(true);
  };

  const sendNotification = async () => {
    if (sendLockRef.current || sending) return;
    sendLockRef.current = true;
    setSending(true);
    setFormError(null);
    setFormSuccess(null);
    try {
      const res = await fetch("/api/admin/notifications/send", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey,
          title: title.trim(),
          body: body.trim(),
          ...buildAudiencePayload(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok && res.status !== 207) {
        setFormError(data?.error ?? "فشل الإرسال");
        setConfirmOpen(false);
        return;
      }

      const campaign = data.campaign as Campaign | undefined;
      const msg =
        data.message ??
        (campaign?.status === "PARTIAL"
          ? `اكتمل جزئيًا: نجح ${campaign.successCount} وفشل ${campaign.failedCount}`
          : "تم إرسال الإشعار");
      setFormSuccess(msg);
      setConfirmOpen(false);
      setTitle("");
      setBody("");
      setSelectedResearchers([]);
      setIdempotencyKey(newIdempotencyKey());
      setTab("history");
      void loadHistory();
    } catch {
      setFormError("فشل الإرسال");
      setConfirmOpen(false);
    } finally {
      setSending(false);
      sendLockRef.current = false;
    }
  };

  const toggleResearcher = (item: ResearcherOption) => {
    setSelectedResearchers((prev) => {
      if (prev.some((r) => r.id === item.id)) {
        return prev.filter((r) => r.id !== item.id);
      }
      return [...prev, item];
    });
  };

  return (
    <div className="space-y-4 md:space-y-6 max-w-5xl mx-auto w-full min-w-0">
      <div>
        <h1 className="text-lg md:text-2xl font-bold text-navy">إدارة الإشعارات</h1>
        <p className="mt-1 text-sm text-slate-500">
          {lockedEntity
            ? `أرسل إشعارات إلى باحثي ${lockedEntity} فقط عبر نظام الإشعارات الداخلي للمنصة.`
            : "أرسل إشعارات إدارية للباحثين عبر نظام الإشعارات الداخلي للمنصة."}
        </p>
      </div>

      <div className="flex gap-1 rounded-xl border border-slate-200 bg-white p-1 w-full sm:w-auto">
        <button
          type="button"
          className={cn(
            "flex-1 sm:flex-none rounded-lg px-3 py-2 text-sm font-medium transition-colors",
            tab === "send" ? "bg-primary text-white" : "text-slate-600 hover:bg-slate-50"
          )}
          onClick={() => setTab("send")}
        >
          إرسال إشعار جديد
        </button>
        <button
          type="button"
          className={cn(
            "flex-1 sm:flex-none rounded-lg px-3 py-2 text-sm font-medium transition-colors",
            tab === "history" ? "bg-primary text-white" : "text-slate-600 hover:bg-slate-50"
          )}
          onClick={() => setTab("history")}
        >
          سجل الإشعارات المرسلة
        </button>
      </div>

      {tab === "send" ? (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
          <div className="lg:col-span-3 rounded-xl border border-slate-200 bg-white p-4 space-y-4">
            <div>
              <Label className="text-xs text-slate-600">الفئة المستهدفة</Label>
              <Select
                value={audienceType}
                onValueChange={(v) => {
                  setAudienceType(v as AudienceType);
                  setDepartment("");
                  if (v === "ALL") setEntity("");
                }}
              >
                <SelectTrigger className="mt-1 h-10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(lockedEntity
                    ? [
                        { value: "ALL" as const, label: "جميع باحثي التشكيل" },
                        { value: "DEPARTMENT" as const, label: "باحثو قسم أو فرع محدد" },
                        { value: "USERS" as const, label: "باحث محدد أو مجموعة باحثين" },
                      ]
                    : AUDIENCE_OPTIONS
                  ).map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {!lockedEntity &&
            (audienceType === "COLLEGE" ||
              audienceType === "DEPARTMENT" ||
              audienceType === "USERS") && (
              <div>
                <Label className="text-xs text-slate-600">الكلية / التشكيل</Label>
                <Select
                  value={entity || "__none__"}
                  onValueChange={(v) => {
                    setEntity(v === "__none__" ? "" : v);
                    setDepartment("");
                  }}
                >
                  <SelectTrigger className="mt-1 h-10">
                    <SelectValue placeholder="اختر الكلية" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">—</SelectItem>
                    {entities.map((e) => (
                      <SelectItem key={e} value={e}>
                        {e}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {(audienceType === "DEPARTMENT" || audienceType === "USERS") && (
              <div>
                <Label className="text-xs text-slate-600">القسم العلمي</Label>
                <Select
                  value={department || "__none__"}
                  onValueChange={(v) => setDepartment(v === "__none__" ? "" : v)}
                  disabled={audienceType === "DEPARTMENT" && !entity}
                >
                  <SelectTrigger className="mt-1 h-10">
                    <SelectValue placeholder="اختر القسم" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">—</SelectItem>
                    {departments.map((d) => (
                      <SelectItem key={d} value={d}>
                        {d}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {audienceType === "USERS" ? (
              <div className="space-y-2">
                <Label className="text-xs text-slate-600">الباحثون</Label>
                <Input
                  value={researcherQuery}
                  onChange={(e) => setResearcherQuery(e.target.value)}
                  placeholder="ابحث بالاسم أو البريد…"
                  className="h-10"
                />
                <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-200 divide-y">
                  {researcherResults.map((r) => {
                    const selected = selectedResearchers.some((s) => s.id === r.id);
                    return (
                      <button
                        key={r.id}
                        type="button"
                        className={cn(
                          "w-full text-start px-3 py-2 text-sm hover:bg-slate-50",
                          selected && "bg-primary/5"
                        )}
                        onClick={() => toggleResearcher(r)}
                      >
                        <span className="font-medium text-slate-800">{r.name}</span>
                        <span className="block text-xs text-slate-500 truncate">
                          {r.email}
                          {r.entity ? ` · ${r.entity}` : ""}
                        </span>
                      </button>
                    );
                  })}
                  {researcherResults.length === 0 ? (
                    <p className="px-3 py-4 text-xs text-slate-500 text-center">لا نتائج</p>
                  ) : null}
                </div>
                {selectedResearchers.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedResearchers.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700"
                        onClick={() => toggleResearcher(r)}
                      >
                        {r.name} ×
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}

            <div>
              <Label htmlFor="admin-notif-title" className="text-xs text-slate-600">
                عنوان الإشعار
              </Label>
              <Input
                id="admin-notif-title"
                value={title}
                maxLength={200}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 h-10"
                placeholder="عنوان واضح ومختصر"
              />
            </div>

            <div>
              <Label htmlFor="admin-notif-body" className="text-xs text-slate-600">
                محتوى الإشعار
              </Label>
              <textarea
                id="admin-notif-body"
                value={body}
                maxLength={2000}
                onChange={(e) => setBody(e.target.value)}
                rows={5}
                className="mt-1 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
                placeholder="نص الإشعار الذي سيظهر للباحثين"
              />
              <p className="mt-1 text-xs text-slate-500">{body.length} / 2000</p>
            </div>

            {formError ? <p className="text-sm text-red-600">{formError}</p> : null}
            {formSuccess ? <p className="text-sm text-emerald-700">{formSuccess}</p> : null}

            <Button
              type="button"
              className="w-full sm:w-auto bg-primary hover:bg-blue-700"
              disabled={!canSubmit || sending}
              onClick={openConfirm}
            >
              <Send className="h-4 w-4 ms-1" />
              مراجعة وإرسال
            </Button>
          </div>

          <div className="lg:col-span-2 space-y-3">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center gap-2 text-slate-700">
                <Users className="h-4 w-4 text-primary" />
                <p className="text-sm font-semibold">عدد المستلمين المؤهلين</p>
              </div>
              <p className="mt-2 text-3xl font-bold tabular-nums text-slate-900">
                {previewLoading ? "…" : previewCount ?? "—"}
              </p>
              <p className="mt-1 text-xs text-slate-500">{previewLabel || "يُحسب تلقائيًا من قاعدة البيانات"}</p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
              <p className="text-sm font-semibold text-slate-800">معاينة</p>
              <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                <p className="text-xs text-slate-500 mb-1">إشعار إداري</p>
                <p className="text-sm font-semibold text-slate-900">
                  {title.trim() || "عنوان الإشعار"}
                </p>
                <p className="mt-1 text-xs text-slate-600 whitespace-pre-wrap break-words">
                  {body.trim() || "محتوى الإشعار…"}
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          {historyLoading && history.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              جاري التحميل…
            </div>
          ) : historyError ? (
            <div className="flex flex-col items-center gap-2 py-12">
              <p className="text-sm text-slate-600">{historyError}</p>
              <Button type="button" variant="outline" size="sm" onClick={() => void loadHistory()}>
                <RefreshCw className="h-3.5 w-3.5 ms-1" />
                إعادة
              </Button>
            </div>
          ) : history.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500">لا توجد إرسالات بعد</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {history.map((item) => (
                <li key={item.id} className="px-4 py-3 space-y-1.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                      <p className="text-xs text-slate-600 whitespace-pre-wrap break-words mt-0.5">
                        {item.body}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-xs font-medium",
                        item.status === "COMPLETED" && "bg-emerald-50 text-emerald-700",
                        item.status === "PARTIAL" && "bg-amber-50 text-amber-700",
                        item.status === "FAILED" && "bg-red-50 text-red-700",
                        item.status === "PENDING" && "bg-slate-100 text-slate-600"
                      )}
                    >
                      {statusLabel(item.status)}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500">
                    <span>{item.audienceLabelAr}</span>
                    <span>المستهدفون: {item.targetCount}</span>
                    <span className="inline-flex items-center gap-1">
                      <CheckCheck className="h-3 w-3" />
                      نجح: {item.successCount}
                    </span>
                    <span>فشل: {item.failedCount}</span>
                    <span>{item.adminName || "مسؤول"}</span>
                    <span>{formatWhen(item.createdAt)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {historyCursor ? (
            <div className="border-t border-slate-100 px-4 py-3 flex justify-center">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={historyLoading}
                onClick={() => void loadHistory({ append: true, cursor: historyCursor })}
              >
                {historyLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin ms-1" /> : null}
                تحميل المزيد
              </Button>
            </div>
          ) : null}
        </div>
      )}

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>تأكيد الإرسال</DialogTitle>
            <DialogDescription>
              سيتم إرسال هذا الإشعار إلى {previewCount ?? 0} باحثًا
              {previewLabel ? ` (${previewLabel})` : ""}. هل تريد المتابعة؟
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-lg bg-slate-50 border border-slate-100 p-3 text-sm">
            <p className="font-semibold text-slate-900">{title.trim()}</p>
            <p className="mt-1 text-xs text-slate-600 whitespace-pre-wrap">{body.trim()}</p>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              disabled={sending}
              onClick={() => setConfirmOpen(false)}
            >
              إلغاء
            </Button>
            <Button
              type="button"
              className="bg-primary hover:bg-blue-700"
              disabled={sending}
              onClick={() => void sendNotification()}
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin ms-1" /> : <Send className="h-4 w-4 ms-1" />}
              تأكيد الإرسال
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
