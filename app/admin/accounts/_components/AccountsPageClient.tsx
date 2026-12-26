"use client";

import { useMemo, useState } from "react";
import { FileSpreadsheet, KeyRound, Loader2, Plus, ShieldOff, Trash2, UserCheck, Users } from "lucide-react";
import { AdminPageHeader } from "../../_components/AdminPageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatNumber } from "@/lib/utils";
import {
  generateEasyPassword,
  type CreatedEntityAccount,
  type EntityAccountKind,
} from "@/lib/admin/entityAccountsShared";
import type { EntityAccountRow } from "@/lib/admin/entityAccounts";
import { exportCreatedAccountsExcel } from "./exportCreatedAccounts";

export function AccountsPageClient({ initialRows }: { initialRows: EntityAccountRow[] }) {
  const [rows, setRows] = useState(initialRows);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState<EntityAccountRow | null>(null);
  const [deleteOpen, setDeleteOpen] = useState<EntityAccountRow | null>(null);
  const [created, setCreated] = useState<CreatedEntityAccount[] | null>(null);
  const [createdExported, setCreatedExported] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [entity, setEntity] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState(generateEasyPassword(8));
  const [newPassword, setNewPassword] = useState(generateEasyPassword(8));

  const pendingCount = useMemo(() => rows.filter((row) => !row.userId).length, [rows]);
  const activeCount = useMemo(() => rows.filter((row) => row.isActive).length, [rows]);

  const reload = async () => {
    const res = await fetch("/api/admin/accounts", { credentials: "include", cache: "no-store" });
    if (!res.ok) return;
    const data = (await res.json()) as { rows?: EntityAccountRow[] };
    if (Array.isArray(data.rows)) setRows(data.rows);
  };

  const createOne = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/accounts", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity, username, password }),
      });
      const data = (await res.json()) as { error?: string; created?: CreatedEntityAccount };
      if (!res.ok || !data.created) {
        setError(data.error || "تعذر إنشاء الحساب");
        return;
      }
      setCreateOpen(false);
      setCreatedExported(false);
      setExportError(null);
      setCreated([data.created]);
      await reload();
    } finally {
      setBusy(false);
    }
  };

  const createBatch = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/accounts", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batch: true }),
      });
      const data = (await res.json()) as { error?: string; created?: CreatedEntityAccount[] };
      if (!res.ok || !data.created) {
        setError(data.error || "تعذر إنشاء الحسابات");
        return;
      }
      setCreatedExported(false);
      setExportError(null);
      setCreated(data.created);
      await reload();
    } finally {
      setBusy(false);
    }
  };

  const savePassword = async () => {
    if (!passwordOpen?.userId) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/accounts/${passwordOpen.userId}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: newPassword }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "تعذر تغيير كلمة المرور");
        return;
      }
      setCreatedExported(false);
      setExportError(null);
      setCreated([
        {
          entity: passwordOpen.entity,
          username: passwordOpen.username || "",
          password: newPassword,
          kind: passwordOpen.accountKind,
          displayName: passwordOpen.displayName || passwordOpen.entity,
        },
      ]);
      setPasswordOpen(null);
    } finally {
      setBusy(false);
    }
  };

  const closeCreatedDialog = () => {
    if (created && created.length > 0 && !createdExported) {
      const confirmed = window.confirm(
        "كلمات المرور لن تظهر مرة أخرى. هل حفظت الحسابات في ملف Excel قبل الإغلاق؟"
      );
      if (!confirmed) return;
    }
    setCreated(null);
    setCreatedExported(false);
    setExportError(null);
  };

  const saveCreatedAccounts = async () => {
    if (!created?.length) return;
    setExporting(true);
    setExportError(null);
    try {
      await exportCreatedAccountsExcel(created);
      setCreatedExported(true);
    } catch {
      setExportError("تعذر حفظ الحسابات في ملف Excel");
    } finally {
      setExporting(false);
    }
  };

  const deleteAccount = async () => {
    if (!deleteOpen?.userId) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/accounts/${deleteOpen.userId}`, {
        method: "DELETE",
        credentials: "include",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "تعذر حذف الحساب");
        return;
      }
      setDeleteOpen(null);
      await reload();
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (row: EntityAccountRow) => {
    if (!row.userId) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/accounts/${row.userId}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !row.isActive }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "تعذر تحديث حالة الحساب");
        return;
      }
      await reload();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <AdminPageHeader
          title="إدارة الحسابات"
          description="إنشاء حسابات العمداء ومديري المراكز لمتابعة تشكيلاتهم دون صلاحية التعديل"
        />
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-9 rounded-lg"
            disabled={busy || pendingCount === 0}
            onClick={() => void createBatch()}
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Users className="h-4 w-4" />}
            إنشاء الحسابات دفعة واحدة
          </Button>
          <Button
            type="button"
            className="h-9 rounded-lg"
            onClick={() => {
              setEntity("");
              setUsername("");
              setPassword(generateEasyPassword(8));
              setCreateOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            إنشاء حساب
          </Button>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "التشكيلات", value: rows.length },
          { label: "حسابات منشأة", value: rows.filter((row) => row.userId).length },
          { label: "حسابات مفعّلة", value: activeCount },
          { label: "بانتظار الإنشاء", value: pendingCount },
        ].map((card) => (
          <div key={card.label} className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
            <p className="text-xs text-slate-500">{card.label}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{formatNumber(card.value)}</p>
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-navy hover:bg-navy">
                <TableHead className="text-right text-white">التشكيل</TableHead>
                <TableHead className="text-right text-white">نوع الحساب</TableHead>
                <TableHead className="text-right text-white">اسم المستخدم</TableHead>
                <TableHead className="text-center text-white">الحالة</TableHead>
                <TableHead className="text-center text-white">إجراءات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row, index) => (
                <TableRow key={row.entity} className={index % 2 === 0 ? "bg-white" : "bg-slate-50/60"}>
                  <TableCell className="font-medium text-slate-900">{row.entity}</TableCell>
                  <TableCell>{row.accountKindLabel}</TableCell>
                  <TableCell dir="ltr" className="text-right font-mono text-sm">
                    {row.username || "—"}
                  </TableCell>
                  <TableCell className="text-center">
                    {row.userId ? (row.isActive ? "مفعّل" : "معطّل") : "غير منشأ"}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap justify-center gap-1">
                      {row.userId ? (
                        <>
                          <Button
                            type="button"
                            variant="outline"
                            className="h-8"
                            onClick={() => {
                              setNewPassword(generateEasyPassword(8));
                              setPasswordOpen(row);
                            }}
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                            كلمة المرور
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            className="h-8"
                            disabled={busy}
                            onClick={() => void toggleActive(row)}
                          >
                            {row.isActive ? <ShieldOff className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
                            {row.isActive ? "تعطيل" : "تفعيل"}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            className="h-8 text-red-600 hover:bg-red-50 hover:text-red-700"
                            disabled={busy}
                            onClick={() => setDeleteOpen(row)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            حذف
                          </Button>
                        </>
                      ) : (
                        <Button
                          type="button"
                          className="h-8"
                          onClick={() => {
                            setEntity(row.entity);
                            setUsername(row.suggestedUsername ?? "");
                            setPassword(generateEasyPassword(8));
                            setCreateOpen(true);
                          }}
                        >
                          إنشاء
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>إنشاء حساب تشكيل</DialogTitle>
            <DialogDescription>يحدد النظام نوع الحساب تلقائياً: عميد للكلية ومدير مركز للمركز.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>التشكيل</Label>
              <Select
                value={entity}
                onValueChange={(value) => {
                  setEntity(value);
                  const row = rows.find((item) => item.entity === value);
                  setUsername(row?.suggestedUsername ?? "");
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="اختر التشكيل" />
                </SelectTrigger>
                <SelectContent>
                  {rows
                    .filter((row) => !row.userId)
                    .map((row) => (
                      <SelectItem key={row.entity} value={row.entity}>
                        {row.entity}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="username">اسم المستخدم</Label>
              <Input id="username" dir="ltr" value={username} onChange={(e) => setUsername(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">كلمة المرور</Label>
              <div className="flex gap-2">
                <Input id="password" dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} />
                <Button type="button" variant="outline" onClick={() => setPassword(generateEasyPassword(8))}>
                  توليد
                </Button>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" disabled={busy || !entity || !username || password.length < 8} onClick={() => void createOne()}>
              حفظ الحساب
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(passwordOpen)} onOpenChange={(open) => !open && setPasswordOpen(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>تغيير كلمة المرور</DialogTitle>
            <DialogDescription>{passwordOpen?.entity}</DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
            <Input dir="ltr" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
            <Button type="button" variant="outline" onClick={() => setNewPassword(generateEasyPassword(8))}>
              توليد
            </Button>
          </div>
          <DialogFooter>
            <Button type="button" disabled={busy || newPassword.length < 8} onClick={() => void savePassword()}>
              حفظ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleteOpen)} onOpenChange={(open) => !open && setDeleteOpen(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>حذف حساب التشكيل</DialogTitle>
            <DialogDescription>
              سيتم حذف حساب {deleteOpen?.displayName || deleteOpen?.entity} نهائياً. يمكن إنشاء حساب جديد لهذا التشكيل بعد الحذف.
            </DialogDescription>
          </DialogHeader>
          <p className="text-sm font-medium text-red-600">لا يمكن التراجع عن هذا الإجراء.</p>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => setDeleteOpen(null)}>
              إلغاء
            </Button>
            <Button type="button" variant="destructive" disabled={busy} onClick={() => void deleteAccount()}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              حذف نهائي
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(created)} onOpenChange={(open) => !open && closeCreatedDialog()}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>بيانات الدخول</DialogTitle>
            <DialogDescription>
              احفظ أسماء المستخدمين وكلمات المرور الآن، فلن تظهر مرة أخرى.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-80 space-y-2 overflow-y-auto">
            {created?.map((item) => (
              <div key={`${item.entity}-${item.username}`} className="rounded-lg border border-slate-200 px-3 py-2 text-sm">
                <p className="font-medium text-slate-900">{item.entity}</p>
                <p dir="ltr" className="font-mono text-slate-700">
                  {item.username} / {item.password}
                </p>
              </div>
            ))}
          </div>
          {exportError ? (
            <p className="text-sm text-red-700">{exportError}</p>
          ) : createdExported ? (
            <p className="text-sm text-emerald-700">تم حفظ الحسابات في ملف Excel مع كلمات المرور.</p>
          ) : (
            <p className="text-sm text-amber-700">احفظ الحسابات قبل إغلاق هذه القائمة.</p>
          )}
          <DialogFooter className="gap-2 sm:justify-between">
            <Button
              type="button"
              className="h-9 rounded-lg"
              disabled={!created?.length || exporting}
              onClick={() => void saveCreatedAccounts()}
            >
              {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />}
              حفظ الحسابات Excel
            </Button>
            <Button type="button" variant="outline" className="h-9 rounded-lg" onClick={closeCreatedDialog}>
              إغلاق
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export type { EntityAccountKind };
