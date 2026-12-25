"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AdminPageHeader } from "../../_components/AdminPageHeader";
import { formatNumber } from "@/lib/utils";
import type {
  UniversityCatalog,
  UniversityCatalogEntity,
  UniversityCatalogKind,
  UniversityCatalogUnit,
  UniversityCatalogUnitKind,
} from "@/lib/universityCatalogShared";

const KIND_LABEL: Record<UniversityCatalogKind, string> = {
  college: "كلية",
  center: "مركز",
  other: "تشكيل آخر",
};

type EntityForm = {
  name: string;
  kind: UniversityCatalogKind;
  branchOnly: boolean;
};

type UnitForm = {
  name: string;
  kind: UniversityCatalogUnitKind;
};

async function readCatalog(response: Response): Promise<UniversityCatalog> {
  const data = (await response.json()) as UniversityCatalog & { error?: string };
  if (!response.ok) throw new Error(data.error || "تعذر حفظ التغيير");
  if (!Array.isArray(data.entities)) throw new Error("تعذر حفظ التغيير");
  return data;
}

export function EntitiesManageClient({
  initialCatalog,
}: {
  initialCatalog: UniversityCatalog;
}) {
  const [catalog, setCatalog] = useState(initialCatalog);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState(initialCatalog.entities[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [entityDialog, setEntityDialog] = useState<"create" | "edit" | null>(null);
  const [unitDialog, setUnitDialog] = useState<"create" | "edit" | null>(null);
  const [entityForm, setEntityForm] = useState<EntityForm>({
    name: "",
    kind: "college",
    branchOnly: false,
  });
  const [unitForm, setUnitForm] = useState<UnitForm>({ name: "", kind: "department" });
  const [editingUnit, setEditingUnit] = useState<UniversityCatalogUnit | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim();
    if (!q) return catalog.entities;
    return catalog.entities.filter((entity) => {
      if (entity.name.includes(q)) return true;
      return entity.units.some((unit) => unit.name.includes(q));
    });
  }, [catalog.entities, query]);

  const selected =
    catalog.entities.find((entity) => entity.id === selectedId) ?? filtered[0] ?? null;

  const applyCatalog = (next: UniversityCatalog, preferId?: string) => {
    setCatalog(next);
    const nextId =
      (preferId && next.entities.some((entity) => entity.id === preferId) && preferId) ||
      next.entities.find((entity) => entity.id === selectedId)?.id ||
      next.entities[0]?.id ||
      "";
    setSelectedId(nextId);
  };

  const run = async (work: () => Promise<UniversityCatalog>, preferId?: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const next = await work();
      applyCatalog(next, preferId);
      setEntityDialog(null);
      setUnitDialog(null);
      setEditingUnit(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر حفظ التغيير");
    } finally {
      setBusy(false);
    }
  };

  const openCreateEntity = () => {
    setEntityForm({ name: "", kind: "college", branchOnly: false });
    setEntityDialog("create");
    setError(null);
  };

  const openEditEntity = (entity: UniversityCatalogEntity) => {
    setEntityForm({
      name: entity.name,
      kind: entity.kind,
      branchOnly: entity.branchOnly,
    });
    setEntityDialog("edit");
    setError(null);
  };

  const openCreateUnit = () => {
    setUnitForm({
      name: "",
      kind: selected?.branchOnly ? "branch" : "department",
    });
    setEditingUnit(null);
    setUnitDialog("create");
    setError(null);
  };

  const openEditUnit = (unit: UniversityCatalogUnit) => {
    setUnitForm({ name: unit.name, kind: unit.kind });
    setEditingUnit(unit);
    setUnitDialog("edit");
    setError(null);
  };

  return (
    <div className="space-y-5 md:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <AdminPageHeader
          title="إدارة التشكيلات"
          description="عرض الكليات والمراكز وتشكيلاتها التابعة، مع الإضافة والتعديل والحذف"
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" className="h-9 rounded-lg">
            <Link href="/admin/entities">
              <ArrowRight className="h-4 w-4" />
              دليل التشكيلات
            </Link>
          </Button>
          <Button type="button" className="h-9 rounded-lg" onClick={openCreateEntity}>
            <Plus className="h-4 w-4" />
            إضافة تشكيل
          </Button>
        </div>
      </div>

      {error ? <p className="text-sm text-red-600">{error}</p> : null}

      <div className="grid gap-4 lg:grid-cols-12">
        <aside className="lg:col-span-4">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-100 p-3">
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="ابحث باسم التشكيل أو القسم أو الفرع..."
              />
            </div>
            <ul className="max-h-[34rem] divide-y divide-slate-100 overflow-y-auto">
              {filtered.map((entity) => {
                const active = selected?.id === entity.id;
                return (
                  <li key={entity.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(entity.id)}
                      className={`flex w-full flex-col items-start gap-1 px-3.5 py-3 text-right ${
                        active ? "bg-blue-50" : "hover:bg-slate-50"
                      }`}
                    >
                      <span className="text-[13px] font-semibold text-slate-900">{entity.name}</span>
                      <span className="text-xs text-slate-500">
                        {KIND_LABEL[entity.kind]} · {formatNumber(entity.units.length)} وحدة
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </aside>

        <section className="lg:col-span-8">
          {selected ? (
            <div className="rounded-xl border border-slate-200 bg-white">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-4 py-3.5">
                <div>
                  <p className="text-xs font-semibold text-primary">{KIND_LABEL[selected.kind]}</p>
                  <h2 className="mt-1 text-base font-semibold text-slate-900">{selected.name}</h2>
                  {selected.branchOnly ? (
                    <p className="mt-1 text-xs text-slate-500">هذا التشكيل يعتمد نظام الفروع فقط</p>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="h-8 rounded-lg"
                    onClick={() => openEditEntity(selected)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    تعديل التشكيل
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-8 rounded-lg text-red-700"
                    disabled={busy}
                    onClick={() => {
                      if (!window.confirm(`حذف التشكيل «${selected.name}»؟`)) return;
                      void run(async () => {
                        const response = await fetch(`/api/admin/entities/manage/${selected.id}`, {
                          method: "DELETE",
                          credentials: "include",
                        });
                        return readCatalog(response);
                      });
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    حذف التشكيل
                  </Button>
                  <Button type="button" className="h-8 rounded-lg" onClick={openCreateUnit}>
                    <Plus className="h-3.5 w-3.5" />
                    إضافة قسم أو فرع
                  </Button>
                </div>
              </div>

              <div className="space-y-2 p-4">
                {selected.units.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
                    لا توجد أقسام أو فروع لهذا التشكيل.
                  </p>
                ) : (
                  selected.units.map((unit, index) => (
                    <div
                      key={unit.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900">
                          {formatNumber(index + 1)}. {unit.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {unit.kind === "branch" ? "فرع" : "قسم"}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          className="h-8 px-2"
                          onClick={() => openEditUnit(unit)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          تعديل
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          className="h-8 px-2 text-red-700"
                          disabled={busy}
                          onClick={() => {
                            if (!window.confirm(`حذف «${unit.name}»؟`)) return;
                            void run(async () => {
                              const response = await fetch(`/api/admin/entities/units/${unit.id}`, {
                                method: "DELETE",
                                credentials: "include",
                              });
                              return readCatalog(response);
                            }, selected.id);
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          حذف
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div className="flex min-h-[22rem] items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-sm text-slate-500">
              لا توجد تشكيلات لعرضها.
            </div>
          )}
        </section>
      </div>

      <Dialog open={entityDialog !== null} onOpenChange={(open) => !open && setEntityDialog(null)}>
        <DialogContent className="text-right sm:max-w-md" dir="rtl">
          <DialogHeader className="text-right sm:text-right">
            <DialogTitle>{entityDialog === "edit" ? "تعديل التشكيل" : "إضافة تشكيل"}</DialogTitle>
            <DialogDescription>حدّد اسم التشكيل ونوعه ثم احفظ.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="entity-name">اسم التشكيل</Label>
              <Input
                id="entity-name"
                value={entityForm.name}
                onChange={(event) => setEntityForm((form) => ({ ...form, name: event.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="entity-kind">النوع</Label>
              <select
                id="entity-kind"
                className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
                value={entityForm.kind}
                onChange={(event) =>
                  setEntityForm((form) => ({
                    ...form,
                    kind: event.target.value as UniversityCatalogKind,
                  }))
                }
              >
                <option value="college">كلية</option>
                <option value="center">مركز</option>
                <option value="other">تشكيل آخر</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={entityForm.branchOnly}
                onChange={(event) =>
                  setEntityForm((form) => ({ ...form, branchOnly: event.target.checked }))
                }
              />
              يعتمد نظام الفروع فقط
            </label>
            <Button
              type="button"
              disabled={busy}
              className="w-full"
              onClick={() =>
                void run(async () => {
                  const response = await fetch(
                    entityDialog === "edit" && selected
                      ? `/api/admin/entities/manage/${selected.id}`
                      : "/api/admin/entities/manage",
                    {
                      method: entityDialog === "edit" ? "PATCH" : "POST",
                      credentials: "include",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify(entityForm),
                    }
                  );
                  return readCatalog(response);
                }, entityDialog === "edit" ? selected?.id : undefined)
              }
            >
              حفظ
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={unitDialog !== null} onOpenChange={(open) => !open && setUnitDialog(null)}>
        <DialogContent className="text-right sm:max-w-md" dir="rtl">
          <DialogHeader className="text-right sm:text-right">
            <DialogTitle>{unitDialog === "edit" ? "تعديل القسم أو الفرع" : "إضافة قسم أو فرع"}</DialogTitle>
            <DialogDescription>
              {selected ? `التشكيل: ${selected.name}` : "اختر تشكيلاً أولاً"}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="unit-name">الاسم</Label>
              <Input
                id="unit-name"
                value={unitForm.name}
                onChange={(event) => setUnitForm((form) => ({ ...form, name: event.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="unit-kind">النوع</Label>
              <select
                id="unit-kind"
                className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
                value={selected?.branchOnly ? "branch" : unitForm.kind}
                disabled={Boolean(selected?.branchOnly)}
                onChange={(event) =>
                  setUnitForm((form) => ({
                    ...form,
                    kind: event.target.value as UniversityCatalogUnitKind,
                  }))
                }
              >
                <option value="department">قسم</option>
                <option value="branch">فرع</option>
              </select>
            </div>
            <Button
              type="button"
              disabled={busy || !selected}
              className="w-full"
              onClick={() =>
                void run(async () => {
                  if (!selected) throw new Error("اختر تشكيلاً أولاً");
                  const response = await fetch(
                    unitDialog === "edit" && editingUnit
                      ? `/api/admin/entities/units/${editingUnit.id}`
                      : `/api/admin/entities/manage/${selected.id}`,
                    {
                      method: unitDialog === "edit" ? "PATCH" : "POST",
                      credentials: "include",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        name: unitForm.name,
                        kind: selected.branchOnly ? "branch" : unitForm.kind,
                      }),
                    }
                  );
                  return readCatalog(response);
                }, selected?.id)
              }
            >
              حفظ
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
