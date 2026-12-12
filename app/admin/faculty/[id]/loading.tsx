export default function AdminFacultyProfileLoading() {
  return (
    <div className="space-y-4">
      <div className="h-4 w-40 animate-pulse rounded bg-slate-200" />
      <div className="h-8 w-64 animate-pulse rounded bg-slate-200" />
      <p className="text-sm text-slate-500">جاري تجهيز الملف الكامل، بما فيه النقاط والمقارنة.</p>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="h-48 animate-pulse rounded-xl bg-slate-100" />
        <div className="h-48 animate-pulse rounded-xl bg-slate-100" />
      </div>
    </div>
  );
}
