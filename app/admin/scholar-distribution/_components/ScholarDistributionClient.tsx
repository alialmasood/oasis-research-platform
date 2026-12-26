"use client";

import { useEffect, useMemo, useState } from "react";
import { FileSpreadsheet, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/utils";
import type { ScholarScanJobStatus } from "@/lib/admin/scholarDistribution";
import type {
  ScholarMetricExportRow,
  ScholarPublicationExportRow,
  ScholarScanResult,
} from "@/lib/admin/scholarDistributionShared";

async function readWorkbook(file: File) {
  const XLSX = await import("xlsx");
  const buffer = await file.arrayBuffer();
  return XLSX.read(buffer, { type: "array" });
}

async function sheetRowsAsync(file: File) {
  const XLSX = await import("xlsx");
  const workbook = await readWorkbook(file);
  const sheetName =
    workbook.SheetNames.find((name) => name.includes("سكولار")) ||
    workbook.SheetNames[0];
  if (!sheetName) return [];
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[sheetName]!);
}

async function workbookSheets(file: File) {
  const XLSX = await import("xlsx");
  const workbook = await readWorkbook(file);
  const metricsName =
    workbook.SheetNames.find((name) => name.includes("المؤشرات")) ||
    workbook.SheetNames[0];
  const pubsName =
    workbook.SheetNames.find((name) => name.includes("البحوث")) ||
    workbook.SheetNames[1];
  return {
    metrics: metricsName
      ? XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[metricsName]!)
      : [],
    publications: pubsName
      ? XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[pubsName]!)
      : [],
  };
}

function metricExportRows(results: ScholarScanResult[]): ScholarMetricExportRow[] {
  return results.map((row) => ({
    name: row.name,
    email: row.email,
    scholarUrl: row.scholarUrl,
    scholarUserId: row.scholarUserId,
    displayName: row.displayName,
    affiliation: row.affiliation,
    verifiedEmail: row.verifiedEmail,
    interests: row.interests,
    citationsAll: row.citationsAll,
    citationsRecent: row.citationsRecent,
    hIndexAll: row.hIndexAll,
    hIndexRecent: row.hIndexRecent,
    i10IndexAll: row.i10IndexAll,
    i10IndexRecent: row.i10IndexRecent,
    citationsByYear: row.citationsByYear,
    publicationsCount: row.publicationsCount,
    status: row.status,
    error: row.error,
  }));
}

function publicationExportRows(results: ScholarScanResult[]): ScholarPublicationExportRow[] {
  return results.flatMap((row) =>
    row.publications.map((pub) => ({
      email: row.email,
      scholarUrl: row.scholarUrl,
      scholarUserId: row.scholarUserId,
      title: pub.title,
      authors: pub.authors || "",
      venue: pub.venue || "",
      year: pub.year,
      citedBy: pub.citedBy,
      url: pub.url || "",
    }))
  );
}

export function ScholarDistributionClient({
  initialScan,
}: {
  initialScan: ScholarScanJobStatus;
}) {
  const [scan, setScan] = useState(initialScan);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [distributeSummary, setDistributeSummary] = useState<{
    matched: number;
    skipped: number;
    failed: number;
    rows: Array<{ name: string; email: string; status: string }>;
  } | null>(null);

  useEffect(() => {
    void fetch("/api/admin/scholar-distribution", { cache: "no-store" })
      .then((res) => res.json())
      .then((next: ScholarScanJobStatus) => setScan(next))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!scan.running) return;
    const timer = setInterval(() => {
      void fetch("/api/admin/scholar-distribution", { cache: "no-store" })
        .then((res) => res.json())
        .then((next: ScholarScanJobStatus) => setScan(next))
        .catch(() => undefined);
    }, 2000);
    return () => clearInterval(timer);
  }, [scan.running]);

  const successCount = useMemo(
    () => scan.results.filter((row) => row.status === "تم الجلب").length,
    [scan.results]
  );

  async function onScanFile(file: File | null) {
    if (!file) return;
    setBusy(true);
    setNotice(null);
    try {
      const rows = await sheetRowsAsync(file);
      const res = await fetch("/api/admin/scholar-distribution", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "scan", rows }),
      });
      const json = (await res.json()) as ScholarScanJobStatus & { error?: string };
      if (!res.ok) throw new Error(json.error || "تعذّر بدء الفحص.");
      setScan(json);
      if (json.error) setNotice(json.error);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "تعذّر قراءة ملف الروابط.");
    } finally {
      setBusy(false);
    }
  }

  async function downloadResults() {
    const XLSX = await import("xlsx");
    const fullRes = await fetch("/api/admin/scholar-distribution?full=1", {
      cache: "no-store",
    });
    const full = (await fullRes.json()) as ScholarScanJobStatus;
    const metrics = metricExportRows(full.results).map((row) => ({
      الاسم: row.name,
      "البريد الإلكتروني": row.email,
      "رابط سكولار": row.scholarUrl,
      "معرف سكولار": row.scholarUserId,
      "الاسم في سكولار": row.displayName,
      الانتماء: row.affiliation,
      "البريد الموثق": row.verifiedEmail,
      الاهتمامات: row.interests,
      "Citations All": row.citationsAll ?? "",
      "Citations Recent": row.citationsRecent ?? "",
      "h-index All": row.hIndexAll ?? "",
      "h-index Recent": row.hIndexRecent ?? "",
      "i10-index All": row.i10IndexAll ?? "",
      "i10-index Recent": row.i10IndexRecent ?? "",
      "الاستشهادات حسب السنة": row.citationsByYear,
      "عدد البحوث": row.publicationsCount,
      الحالة: row.status,
      الخطأ: row.error,
    }));
    const publications = publicationExportRows(full.results).map((row) => ({
      "البريد الإلكتروني": row.email,
      "رابط سكولار": row.scholarUrl,
      "معرف سكولار": row.scholarUserId,
      العنوان: row.title,
      المؤلفون: row.authors,
      المصدر: row.venue,
      السنة: row.year ?? "",
      الاستشهادات: row.citedBy ?? "",
      الرابط: row.url,
    }));
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.json_to_sheet(metrics),
      "المؤشرات"
    );
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.json_to_sheet(publications),
      "البحوث"
    );
    XLSX.writeFile(workbook, "مؤشرات-سكولار.xlsx");
  }

  async function onDistributeFile(file: File | null) {
    if (!file) return;
    setBusy(true);
    setNotice(null);
    try {
      const sheets = await workbookSheets(file);
      const res = await fetch("/api/admin/scholar-distribution", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "distribute",
          metrics: sheets.metrics,
          publications: sheets.publications,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        matched: number;
        skipped: number;
        failed: number;
        rows: Array<{ name: string; email: string; status: string }>;
      };
      if (!res.ok) throw new Error(json.error || "تعذّر توزيع المؤشرات.");
      setDistributeSummary(json);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "تعذّر قراءة ملف المؤشرات.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {notice ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {notice}
        </p>
      ) : null}

      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">فحص روابط سكولار</h2>
        <p className="text-sm text-slate-600 leading-7">
          ارفع ملف الروابط المصدّر من صفحة الروابط البحثية. يتم الفحص في بيئة
          التطوير بنفس منطق خانة سكولار، ويشمل المؤشرات والبحوث.
        </p>
        {scan.scanEnabled ? (
          <label className="inline-flex">
            <input
              type="file"
              accept=".xlsx,.xls"
              className="hidden"
              disabled={busy || scan.running}
              onChange={(event) => void onScanFile(event.target.files?.[0] ?? null)}
            />
            <span className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-white">
              <Upload className="h-4 w-4" />
              رفع ملف الروابط وبدء الفحص
            </span>
          </label>
        ) : (
          <p className="text-sm text-slate-600">
            فحص الروابط يعمل في بيئة التطوير. في الإنتاج استخدم قسم التوزيع أدناه.
          </p>
        )}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="الروابط" value={scan.total} />
          <Stat label="المكتمل" value={scan.done} />
          <Stat label="نجح الجلب" value={successCount} />
          <Stat label="البحوث" value={scan.results.reduce((sum, row) => sum + row.publicationsCount, 0)} />
        </div>
        {scan.running ? (
          <p className="text-sm text-slate-600">
            جارٍ فحص: {scan.currentName || "—"} ({formatNumber(scan.done)} / {formatNumber(scan.total)}).
            الفحص يتقدم باحثاً بعد باحث. إذا ظهرت نافذة تحقق من Google فأكملها مرة واحدة ثم يُتابع الفحص.
          </p>
        ) : null}
        <Button
          type="button"
          variant="outline"
          disabled={!scan.results.length || scan.running}
          onClick={() => void downloadResults()}
        >
          <FileSpreadsheet className="h-4 w-4" />
          تصدير المؤشرات والبحوث
        </Button>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">توزيع المؤشرات على الحسابات</h2>
        <p className="text-sm text-slate-600 leading-7">
          ارفع ملف المؤشرات والبحوث. يطابق النظام الحساب بالبريد ثم رابط سكولار ثم
          الاسم، ويعرض البيانات في خانة سكولار لدى الباحث.
        </p>
        <label className="inline-flex">
          <input
            type="file"
            accept=".xlsx,.xls"
            className="hidden"
            disabled={busy}
            onChange={(event) => void onDistributeFile(event.target.files?.[0] ?? null)}
          />
          <span className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-800">
            <Upload className="h-4 w-4" />
            رفع ملف المؤشرات والتوزيع
          </span>
        </label>
        {distributeSummary ? (
          <div className="space-y-2">
            <div className="grid grid-cols-3 gap-2">
              <Stat label="تم التوزيع" value={distributeSummary.matched} />
              <Stat label="تم التجاوز" value={distributeSummary.skipped} />
              <Stat label="فشل" value={distributeSummary.failed} />
            </div>
            <div className="max-h-72 overflow-auto rounded-xl border border-slate-200">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 text-start font-medium">الاسم</th>
                    <th className="px-3 py-2 text-start font-medium">البريد</th>
                    <th className="px-3 py-2 text-start font-medium">الحالة</th>
                  </tr>
                </thead>
                <tbody>
                  {distributeSummary.rows.map((row, index) => (
                    <tr key={`${row.email}-${index}`} className="border-t border-slate-100">
                      <td className="px-3 py-2">{row.name || "—"}</td>
                      <td className="px-3 py-2" dir="ltr">
                        {row.email || "—"}
                      </td>
                      <td className="px-3 py-2">{row.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="text-lg font-semibold tabular-nums text-slate-900">
        {formatNumber(value)}
      </p>
    </div>
  );
}
