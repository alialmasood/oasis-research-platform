"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Toast } from "@/components/ui/toast";
import { cn, formatNumber } from "@/lib/utils";
import {
  Plus,
  Loader2,
  Users,
  FolderOpen,
  Inbox,
  Sparkles,
  Search,
  Filter,
  RotateCcw,
  ChevronLeft,
  Check,
  X,
  Send,
  Pencil,
  Lock,
  Trash2,
  Unlock,
  Play,
  CheckCircle2,
  User,
  Tag,
  Briefcase,
  LayoutGrid,
  List,
  ChevronDown,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuCheckboxItem,
} from "@/components/ui/dropdown-menu";

const STATUS_LABELS: Record<string, string> = {
  DRAFT: "مسودة",
  OPEN: "مفتوح",
  IN_PROGRESS: "قيد التنفيذ",
  COMPLETED: "مكتمل",
  ARCHIVED: "مؤرشف",
};
const VISIBILITY_LABELS: Record<string, string> = {
  UNIVERSITY: "جامعي",
  COLLEGE_ONLY: "نفس الكلية",
  PRIVATE: "خاص",
};
const STATUS_BAR_COLORS: Record<string, string> = {
  OPEN: "bg-emerald-500",
  IN_PROGRESS: "bg-blue-500",
  COMPLETED: "bg-slate-400",
  DRAFT: "bg-amber-400",
  ARCHIVED: "bg-slate-300",
};
const AVAILABILITY_LABELS: Record<string, string> = {
  AVAILABLE: "متاح",
  LIMITED: "محدود",
  BUSY: "مشغول",
};

type Project = {
  id: string;
  title: string;
  summary: string | null;
  description: string | null;
  status: string;
  visibility: string;
  fields: string[];
  requiredRoles: string[];
  capacity: number;
  departmentId: string | null;
  tags: { tag: string }[];
  owner: { id: string; fullNameAr: string | null; fullNameEn: string | null };
  _count?: { members: number; joinRequests: number };
  updatedAt?: string;
};

type ProjectDetail = Project & {
  members: { researcherId: string; role: string; researcher: { fullNameAr: string | null; fullNameEn: string | null; email?: string } }[];
  joinRequests: { id: string; message: string | null; requester: { fullNameAr: string | null; fullNameEn: string | null } }[];
};

type KpiStats = {
  activeProjects: number;
  completedProjects: number;
  openProjects: number;
  pendingRequests: number;
  totalResearchers: number;
  availableResearchers: number;
  totalRecommendations: number;
  highPriorityRecommendations: number;
};

function AnimatedNumber({ value, loading }: { value: number; loading?: boolean }) {
  const [display, setDisplay] = useState(0);
  useEffect(() => {
    if (loading) return;
    const to = value;
    const step = to - display;
    if (step === 0) return;
    const t = 300;
    const steps = 10;
    const inc = step / steps;
    let i = 0;
    const id = setInterval(() => {
      i++;
      setDisplay((d) => Math.round(d + inc));
      if (i >= steps) {
        setDisplay(to);
        clearInterval(id);
      }
    }, t / steps);
    return () => clearInterval(id);
  }, [value, loading]);
  if (loading) return <span className="inline-block h-7 w-10 animate-pulse rounded bg-slate-200" />;
  return (
    <span className="tabular-nums" dir="ltr">
      {formatNumber(display)}
    </span>
  );
}

function MetricBoard({
  title,
  caption,
  items,
}: {
  title: string;
  caption: string;
  items: {
    label: string;
    note: string;
    value: number;
    loading?: boolean;
    icon: React.ElementType;
    tone: string;
    iconColor: string;
  }[];
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-baseline justify-between gap-3 border-b border-slate-100 px-3 py-2.5 sm:px-4">
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
        <p className="text-xs text-slate-500">{caption}</p>
      </div>
      <div className="grid grid-cols-2 gap-px bg-slate-100 sm:grid-cols-4">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="bg-white px-3 py-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xl font-bold text-slate-900">
                  <AnimatedNumber value={item.value} loading={item.loading} />
                </p>
                <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", item.tone)}>
                  <Icon className={cn("h-4 w-4", item.iconColor)} />
                </span>
              </div>
              <p className="mt-2 text-sm font-medium text-slate-800">{item.label}</p>
              <p className="text-xs leading-snug text-slate-500">{item.note}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
}

const TAB_ITEMS = [
  { value: "discover", label: "استكشاف", hint: "المشاريع المتاحة", icon: Search },
  { value: "my", label: "مشاريعي", hint: "ما تديره أو تشارك فيه", icon: FolderOpen },
  { value: "requests", label: "الطلبات", hint: "واردة وصادرة", icon: Inbox },
  { value: "recommendations", label: "التوصيات", hint: "مناسبة لتخصصك", icon: Sparkles },
] as const;

const GUIDE_STEPS = [
  { n: "1", title: "استكشف", text: "تصفح المشاريع المفتوحة واختر ما يوافق تخصصك." },
  { n: "2", title: "انضم أو أنشئ", text: "أرسل طلب انضمام، أو أنشئ مشروعاً وحدد الأدوار المطلوبة." },
  { n: "3", title: "تابع القرار", text: "راجع الطلبات والباحثين المقترحين من التبويبات أسفل الصفحة." },
] as const;

export function CollaborationPageClient() {
  const [stats, setStats] = useState<KpiStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [myProjects, setMyProjects] = useState<Project[]>([]);
  const [myProjectsLoading, setMyProjectsLoading] = useState(false);
  const [incomingRequests, setIncomingRequests] = useState<any[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<any[]>([]);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [requestsSubTab, setRequestsSubTab] = useState<"incoming" | "outgoing">("incoming");
  const [recommendations, setRecommendations] = useState<{ highPriority: any[]; recommended: any[] }>({ highPriority: [], recommended: [] });
  const [recsLoading, setRecsLoading] = useState(false);
  const [availableResearchers, setAvailableResearchers] = useState<any[]>([]);
  const [availableResearchersLoading, setAvailableResearchersLoading] = useState(false);
  const [suggestedResearchersByProject, setSuggestedResearchersByProject] = useState<Record<string, any[]>>({});
  const [suggestedLoadingByProject, setSuggestedLoadingByProject] = useState<Record<string, boolean>>({});
  const [researcherDetailOpen, setResearcherDetailOpen] = useState(false);
  const [selectedResearcher, setSelectedResearcher] = useState<any | null>(null);
  const [allResearchersOpen, setAllResearchersOpen] = useState(false);

  const [activeTab, setActiveTab] = useState("discover");
  const [createOpen, setCreateOpen] = useState(false);
  const [detailProject, setDetailProject] = useState<ProjectDetail | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [joinModalProjectId, setJoinModalProjectId] = useState<string | null>(null);
  const [joinMessage, setJoinMessage] = useState("");
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [filters, setFilters] = useState({
    search: "",
    status: "__all__",
    sort: "newest",
    tags: [] as string[],
    departmentId: "__all__",
    slotsLeftMin: "" as "" | number,
  });
  const [filtersApplied, setFiltersApplied] = useState(false);
  const [discoverViewMode, setDiscoverViewMode] = useState<"grid" | "list">("grid");
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  const showToast = (msg: string, type: "success" | "error" = "success") => setToast({ message: msg, type });

  useEffect(() => {
    fetch("/api/auth/me", { credentials: "include" })
      .then((r) => r.ok ? r.json() : null)
      .then((d) => d?.user?.id && setCurrentUserId(d.user.id))
      .catch(() => {});
  }, []);

  const fetchStats = useCallback(async () => {
    setStatsLoading(true);
    try {
      const res = await fetch("/api/collaboration/stats", { credentials: "include" });
      if (res.ok) setStats(await res.json());
    } finally {
      setStatsLoading(false);
    }
  }, []);

  const fetchProjects = useCallback(async () => {
    setProjectsLoading(true);
    try {
      const params = new URLSearchParams();
      if (filters.status && filters.status !== "__all__") params.set("status", filters.status);
      const res = await fetch(`/api/collaboration/projects?${params}`, { credentials: "include" });
      if (res.ok) setProjects(await res.json());
    } finally {
      setProjectsLoading(false);
    }
  }, [filters.status]);

  const fetchMyProjects = useCallback(async () => {
    setMyProjectsLoading(true);
    try {
      const res = await fetch("/api/collaboration/projects?mine=1", { credentials: "include" });
      if (res.ok) setMyProjects(await res.json());
    } finally {
      setMyProjectsLoading(false);
    }
  }, []);

  const fetchRequests = useCallback(async () => {
    setRequestsLoading(true);
    try {
      const [inRes, outRes] = await Promise.all([
        fetch("/api/collaboration/requests?type=incoming", { credentials: "include" }),
        fetch("/api/collaboration/requests?type=outgoing", { credentials: "include" }),
      ]);
      if (inRes.ok) setIncomingRequests(await inRes.json());
      if (outRes.ok) setOutgoingRequests(await outRes.json());
    } finally {
      setRequestsLoading(false);
    }
  }, []);

  const fetchRecommendations = useCallback(async () => {
    setRecsLoading(true);
    try {
      const res = await fetch("/api/collaboration/recommendations", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setRecommendations({ highPriority: data.highPriority ?? [], recommended: data.recommended ?? [] });
      }
    } finally {
      setRecsLoading(false);
    }
  }, []);

  const fetchAvailableResearchers = useCallback(async () => {
    setAvailableResearchersLoading(true);
    try {
      const res = await fetch("/api/collaboration/available-researchers", { credentials: "include" });
      if (res.ok) setAvailableResearchers(await res.json());
    } finally {
      setAvailableResearchersLoading(false);
    }
  }, []);

  const fetchSuggestedForProject = useCallback(async (projectId: string) => {
    setSuggestedLoadingByProject((prev) => ({ ...prev, [projectId]: true }));
    try {
      const res = await fetch(`/api/collaboration/projects/${projectId}/suggested-researchers`, { credentials: "include" });
      if (res.ok) {
        const list = await res.json();
        setSuggestedResearchersByProject((prev) => ({ ...prev, [projectId]: list ?? [] }));
      }
    } finally {
      setSuggestedLoadingByProject((prev) => ({ ...prev, [projectId]: false }));
    }
  }, []);

  useEffect(() => {
    fetchStats();
    fetchRecommendations();
  }, [fetchStats, fetchRecommendations]);

  useEffect(() => {
    if (activeTab === "discover") {
      fetchProjects();
      fetchAvailableResearchers();
    } else if (activeTab === "my") fetchMyProjects();
    else if (activeTab === "requests") fetchRequests();
    else if (activeTab === "recommendations") fetchRecommendations();
  }, [activeTab, fetchProjects, fetchMyProjects, fetchRequests, fetchRecommendations, fetchAvailableResearchers]);

  useEffect(() => {
    myProjects.forEach((p) => fetchSuggestedForProject(p.id));
  }, [myProjects, fetchSuggestedForProject]);

  const openDetail = async (id: string) => {
    const res = await fetch(`/api/collaboration/projects/${id}`, { credentials: "include" });
    if (!res.ok) return;
    const data = await res.json();
    setDetailProject(data);
    setDetailOpen(true);
  };

  const closeDetail = () => {
    setDetailOpen(false);
    setDetailProject(null);
    fetchStats();
    fetchProjects();
    fetchMyProjects();
    fetchRequests();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const form = createForm;
    const err: typeof createFormErrors = {};
    if (form.visibility === "COLLEGE_ONLY" && (form.departmentId === "__none__" || !form.departmentId)) {
      showToast("عند اختيار ظهور «نفس الكلية» يجب تحديد القسم / الكلية", "error");
      return;
    }
    if (form.title.trim().length < 5) err.title = "العنوان 5 أحرف على الأقل";
    if (form.summary.trim().length < 20) err.summary = "الملخص 20 حرفاً على الأقل";
    if (form.description.trim().length < 1) err.description = "الوصف مطلوب";
    if (form.tags.length > 12) err.tags = "الحد الأقصى 12 وسم";
    setCreateFormErrors(err);
    if (Object.keys(err).length > 0) return;

    setCreateSaving(true);
    const res = await fetch("/api/collaboration/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        title: form.title.trim(),
        summary: form.summary.trim() || null,
        description: form.description.trim() || null,
        status: form.status,
        visibility: form.visibility,
        departmentId: form.departmentId === "__none__" || !form.departmentId ? null : form.departmentId,
        fields: [],
        requiredRoles: form.requiredRoles.filter(Boolean),
        capacity: Number(form.capacity) || 5,
        tags: form.tags.filter(Boolean),
      }),
    });
    const data = await res.json().catch(() => null);
    setCreateSaving(false);
    if (!res.ok) {
      showToast(data?.error ?? "فشل الإنشاء", "error");
      return;
    }
    showToast("تم إنشاء المشروع بنجاح");
    setCreateOpen(false);
    setCreateForm(createFormInit);
    setTagInput("");
    setRoleInput("");
    setCreateFormErrors({});
    fetchStats();
    fetchMyProjects();
    fetchProjects();
    if (data?.id) {
      setDetailProject(data);
      setDetailOpen(true);
    }
  };

  const handleJoinRequest = async (projectId: string) => {
    setJoiningId(projectId);
    try {
      const res = await fetch(`/api/collaboration/projects/${projectId}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ message: joinMessage.trim() || null }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error ?? "فشل إرسال الطلب", "error");
        setJoiningId(null);
        return;
      }
      showToast("تم إرسال طلب الانضمام");
      setJoinMessage("");
      setJoinModalProjectId(null);
      closeDetail();
      fetchProjects();
      fetchRecommendations();
    } catch {
      showToast("حدث خطأ", "error");
    }
    setJoiningId(null);
  };

  const handleRequestDecision = async (requestId: string, status: "APPROVED" | "REJECTED" | "CANCELED") => {
    const res = await fetch(`/api/collaboration/requests/${requestId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      showToast(err?.error ?? "فشل في تنفيذ الإجراء", "error");
      return;
    }
    if (status === "APPROVED") showToast("تم قبول الطلب");
    else if (status === "REJECTED") showToast("تم رفض الطلب");
    else showToast("تم إلغاء الطلب");
    if (detailProject) openDetail(detailProject.id);
    fetchRequests();
    fetchStats();
  };

  const handleUpdateStatus = async (projectId: string, status: string) => {
    const res = await fetch(`/api/collaboration/projects/${projectId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      showToast("فشل التحديث", "error");
      return;
    }
    showToast("تم تحديث الحالة");
    if (detailProject?.id === projectId) openDetail(projectId);
    fetchMyProjects();
    fetchStats();
  };

  const confirmDeleteProject = async () => {
    if (!deleteTarget || deleting) return;
    const { id } = deleteTarget;
    setDeleting(true);
    try {
      const res = await fetch(`/api/collaboration/projects/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) {
        showToast("لا يمكن حذف هذا المشروع. الحذف متاح لمالكه فقط.", "error");
        return;
      }
      showToast("تم حذف المشروع");
      setDeleteTarget(null);
      if (detailProject?.id === id) {
        setDetailOpen(false);
        setDetailProject(null);
      }
      setSuggestedResearchersByProject((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      fetchMyProjects();
      fetchProjects();
      fetchStats();
      fetchRequests();
      fetchRecommendations();
    } catch {
      showToast("حدث خطأ أثناء الحذف", "error");
    } finally {
      setDeleting(false);
    }
  };

  const createFormInit = {
    title: "",
    summary: "",
    description: "",
    status: "OPEN",
    visibility: "UNIVERSITY",
    departmentId: "__none__",
    capacity: 5,
    tags: [] as string[],
    requiredRoles: [] as string[],
  };
  const [createForm, setCreateForm] = useState(createFormInit);
  const [createFormErrors, setCreateFormErrors] = useState<{ title?: string; summary?: string; description?: string; tags?: string }>({});
  const [createSaving, setCreateSaving] = useState(false);
  const [departments, setDepartments] = useState<{ id: string; name: string }[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [roleInput, setRoleInput] = useState("");

  useEffect(() => {
    if (createOpen || activeTab === "discover") {
      fetch("/api/departments", { credentials: "include" })
        .then((r) => r.ok ? r.json() : [])
        .then(setDepartments)
        .catch(() => []);
    }
  }, [createOpen, activeTab]);

  const recommendedProjectIds = new Set([
    ...(recommendations.highPriority ?? []).map((r: any) => r.project?.id).filter(Boolean),
    ...(recommendations.recommended ?? []).map((r: any) => r.project?.id).filter(Boolean),
  ]);
  const highPriorityProjectIds = new Set((recommendations.highPriority ?? []).map((r: any) => r.project?.id).filter(Boolean));

  const availableTags = useMemo(() => {
    const set = new Set<string>();
    projects.forEach((p) => (p.tags ?? []).forEach((t) => set.add(t.tag)));
    return Array.from(set).sort();
  }, [projects]);

  const filteredDiscover = useMemo(() => {
    let list = projects;
    if (filtersApplied) {
      if (filters.search.trim()) {
        const q = filters.search.toLowerCase();
        list = list.filter(
          (p) =>
            p.title.toLowerCase().includes(q) ||
            (p.summary ?? "").toLowerCase().includes(q) ||
            (p.tags ?? []).some((t) => t.tag.toLowerCase().includes(q))
        );
      }
      if (filters.status && filters.status !== "__all__") list = list.filter((p) => p.status === filters.status);
      if ((filters.tags ?? []).length > 0) list = list.filter((p) => (p.tags ?? []).some((t) => filters.tags!.includes(t.tag)));
      if (filters.departmentId && filters.departmentId !== "__all__") list = list.filter((p) => p.departmentId === filters.departmentId);
      const minSlots = filters.slotsLeftMin;
      if (minSlots !== "" && typeof minSlots === "number") {
        list = list.filter((p) => (p.capacity ?? 0) - (p._count?.members ?? 0) >= minSlots);
      }
    }
    return list;
  }, [projects, filtersApplied, filters.search, filters.status, filters.tags, filters.departmentId, filters.slotsLeftMin]);

  const sortedDiscover = useMemo(() => {
    if (filters.sort === "newest") {
      return [...filteredDiscover].sort((a, b) => new Date((b as any).updatedAt || 0).getTime() - new Date((a as any).updatedAt || 0).getTime());
    }
    if (filters.sort === "closing") {
      return [...filteredDiscover].sort((a, b) => {
        const slotsA = (a.capacity ?? 0) - (a._count?.members ?? 0);
        const slotsB = (b.capacity ?? 0) - (b._count?.members ?? 0);
        return slotsA - slotsB;
      });
    }
    return filteredDiscover;
  }, [filteredDiscover, filters.sort]);

  return (
    <div className="min-w-0 space-y-5" dir="rtl">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <header className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-end sm:justify-between sm:p-5">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#2563EB]">جامعة البصرة · واحة الباحث</p>
          <h1 className="mt-1 text-xl font-bold text-slate-900 sm:text-2xl">التعاون الأكاديمي المشترك</h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-500">
            ابحث عن مشروع للانضمام إليه، أو أنشئ مشروعاً وادعُ زملاءك. الطلبات والتوصيات في التبويبات أسفل الصفحة.
          </p>
        </div>
        <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
          <Button
            onClick={() => { setCreateOpen(true); setCreateForm(createFormInit); setTagInput(""); setRoleInput(""); setCreateFormErrors({}); }}
            className="h-10 bg-[#2563EB] text-white hover:bg-[#1D4ED8]"
          >
            <Plus className="ml-2 h-4 w-4" />
            إنشاء مشروع
          </Button>
          <Button variant="outline" className="h-10 border-slate-200" onClick={() => setActiveTab("requests")}>
            <Inbox className="ml-2 h-4 w-4" />
            الطلبات
            {stats && stats.pendingRequests > 0 && (
              <Badge className="mr-2 bg-amber-500">{formatNumber(stats.pendingRequests)}</Badge>
            )}
          </Button>
        </div>
      </header>

      <ol className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {GUIDE_STEPS.map((step) => (
          <li key={step.n} className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white px-3 py-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#2563EB] text-xs font-bold text-white" dir="ltr">
              {step.n}
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900">{step.title}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>

      <div className="grid gap-3 lg:grid-cols-2">
        <MetricBoard
          title="المشاريع"
          caption="حالة التعاون"
          items={[
            { label: "نشطة", note: "قيد التنفيذ الآن", value: stats?.activeProjects ?? 0, loading: statsLoading, icon: Play, tone: "bg-blue-50", iconColor: "text-blue-600" },
            { label: "مكتملة", note: "أُنجز العمل فيها", value: stats?.completedProjects ?? 0, loading: statsLoading, icon: CheckCircle2, tone: "bg-emerald-50", iconColor: "text-emerald-600" },
            { label: "مفتوحة", note: "تقبل طلبات الانضمام", value: stats?.openProjects ?? 0, loading: statsLoading, icon: Unlock, tone: "bg-sky-50", iconColor: "text-sky-600" },
            { label: "طلبات معلّقة", note: "بانتظار قرارك", value: stats?.pendingRequests ?? 0, loading: statsLoading, icon: Inbox, tone: "bg-amber-50", iconColor: "text-amber-600" },
          ]}
        />
        <MetricBoard
          title="الباحثون"
          caption="من يمكن التعاون معهم"
          items={[
            { label: "الإجمالي", note: "باحثون في المنصة", value: stats?.totalResearchers ?? 0, loading: statsLoading, icon: Users, tone: "bg-slate-100", iconColor: "text-slate-600" },
            { label: "متاحون", note: "جاهزون للانضمام", value: stats?.availableResearchers ?? 0, loading: statsLoading, icon: User, tone: "bg-teal-50", iconColor: "text-teal-600" },
            { label: "التوصيات", note: "مشاريع مناسبة لك", value: stats?.totalRecommendations ?? 0, loading: statsLoading, icon: Sparkles, tone: "bg-violet-50", iconColor: "text-violet-600" },
            { label: "أولوية عالية", note: "الأقرب لتخصصك", value: stats?.highPriorityRecommendations ?? 0, loading: statsLoading, icon: Sparkles, tone: "bg-amber-50", iconColor: "text-amber-600" },
          ]}
        />
      </div>

      {/* (2.5) التوصيات الذكية لك */}
      <Card className="gap-0 overflow-hidden border-slate-200 py-0 shadow-sm">
        <CardHeader className="px-3 py-3 sm:px-5 sm:py-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <CardTitle className="flex items-center gap-2 text-sm sm:text-base">
                <Sparkles className="h-4 w-4 shrink-0 text-amber-500" />
                مقترحات تناسبك
              </CardTitle>
              <CardDescription className="mt-0.5 text-xs">مشاريع قريبة من اهتماماتك. افتح التفاصيل لطلب الانضمام.</CardDescription>
            </div>
            <Button variant="outline" size="sm" className="h-9 shrink-0 text-xs sm:text-sm" onClick={() => setActiveTab("recommendations")}>
              كل التوصيات
            </Button>
          </div>
        </CardHeader>
        <CardContent className="pt-0 px-3 pb-3 md:px-6 md:pb-6">
          {recsLoading ? (
            <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 gap-2 md:gap-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-[72px] md:h-[88px] rounded-lg bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : (() => {
            const topRecs = [
              ...(recommendations.highPriority ?? []).slice(0, 6),
              ...(recommendations.recommended ?? []).filter((r: any) => !(recommendations.highPriority ?? []).some((h: any) => h.project?.id === r.project?.id)).slice(0, Math.max(0, 6 - (recommendations.highPriority ?? []).length)),
            ].slice(0, 6);
            if (topRecs.length === 0) {
              return (
                <div className="min-h-[100px] md:min-h-[160px] rounded-lg border border-dashed border-slate-200 bg-slate-50/80 px-3 md:px-4 py-4 md:py-6 flex flex-col items-center justify-center text-center">
                  <Sparkles className="h-6 w-6 md:h-8 md:w-8 text-slate-400 mb-1.5 md:mb-2" />
                  <p className="text-xs md:text-sm font-medium text-slate-700">لا توجد توصيات بعد</p>
                  <p className="text-xs sm:text-sm text-slate-500 mt-0.5 max-w-xs">أكمل اهتماماتك ومهاراتك في الملف الشخصي</p>
                  <Button variant="outline" size="sm" className="mt-2 md:mt-3 h-7 md:h-8 text-sm" onClick={() => (window.location.href = "/researcher/profile")}>
                    أكمل ملفك
                  </Button>
                </div>
              );
            }
            return (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {topRecs.slice(0, 6).map((item: any, idx: number) => {
                  const isHigh = (recommendations.highPriority ?? []).some((h: any) => h.project?.id === item.project?.id);
                  return (
                    <Card key={item.project?.id ?? idx} className={cn("h-full gap-0 overflow-hidden py-0", isHigh ? "border-amber-200 bg-amber-50/40" : "border-slate-200")}>
                      <CardContent className="flex h-full flex-col gap-2 p-3 sm:p-4">
                        {isHigh && <Badge className="w-fit border-0 bg-amber-500 text-xs">أولوية عالية</Badge>}
                        <h3 className="line-clamp-2 text-sm font-semibold text-slate-900">{item.project?.title ?? "—"}</h3>
                        <p className="line-clamp-2 text-xs leading-relaxed text-slate-600">{item.project?.summary ?? "لا يوجد ملخص"}</p>
                        <Button size="sm" className="mt-auto h-9 w-full text-sm" variant={isHigh ? "default" : "outline"} onClick={() => openDetail(item.project?.id)}>
                          عرض التفاصيل
                        </Button>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            );
          })()}
        </CardContent>
      </Card>

      {/* (3) Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid h-auto w-full grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 sm:grid-cols-4">
          {TAB_ITEMS.map(({ value, label, hint, icon: Icon }) => {
            const count =
              value === "discover"
                ? projects.length
                : value === "my"
                  ? myProjects.length
                  : value === "requests"
                    ? incomingRequests.length + outgoingRequests.length
                    : (recommendations.highPriority?.length ?? 0) + (recommendations.recommended?.length ?? 0);
            return (
              <TabsTrigger
                key={value}
                value={value}
                className="h-auto min-h-11 flex-col gap-0.5 whitespace-normal rounded-lg px-2 py-2 text-slate-600 data-[state=active]:bg-white data-[state=active]:text-[#2563EB] sm:min-h-12"
              >
                <span className="flex items-center gap-1.5 text-sm font-semibold">
                  <Icon className="h-4 w-4" />
                  {label}
                  <Badge
                    variant={activeTab === value ? "default" : "secondary"}
                    className="h-5 min-w-5 rounded-full px-1.5 text-[11px]"
                  >
                    <span dir="ltr">{formatNumber(count)}</span>
                  </Badge>
                </span>
                <span className="text-[11px] font-normal text-slate-500">{hint}</span>
              </TabsTrigger>
            );
          })}
        </TabsList>

        {/* Discover */}
        <TabsContent value="discover" className="mt-4 space-y-4">
          <Card className="gap-0 border-slate-200 bg-white py-0 shadow-sm">
            <CardContent className="p-3 sm:p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-900">بحث وتصفية</p>
                  <p className="text-xs text-slate-500">اختر المعايير ثم اضغط تطبيق</p>
                </div>
                <div className="flex shrink-0 overflow-hidden rounded-lg border border-slate-200">
                  <Button size="sm" variant={discoverViewMode === "grid" ? "secondary" : "ghost"} className="h-9 rounded-none px-2.5" onClick={() => setDiscoverViewMode("grid")} title="شبكة"><LayoutGrid className="h-4 w-4" /></Button>
                  <Button size="sm" variant={discoverViewMode === "list" ? "secondary" : "ghost"} className="h-9 rounded-none px-2.5" onClick={() => setDiscoverViewMode("list")} title="قائمة"><List className="h-4 w-4" /></Button>
                </div>
              </div>
              <div className="grid grid-cols-2 items-end gap-2 lg:grid-cols-12 lg:gap-3">
                <div className="col-span-2 lg:col-span-4">
                  <Label className="text-xs">بحث</Label>
                  <Input
                    placeholder="عنوان، ملخص، وسم..."
                    value={filters.search}
                    onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
                    className="mt-1 h-9"
                  />
                </div>
                <div className="lg:col-span-2">
                  <Label className="text-xs">الحالة</Label>
                  <Select value={filters.status} onValueChange={(v) => setFilters((f) => ({ ...f, status: v }))}>
                    <SelectTrigger className="mt-1 h-9 w-full min-w-0">
                      <SelectValue placeholder="الكل" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__all__">الكل</SelectItem>
                      {Object.entries(STATUS_LABELS).map(([k, v]) => (
                        <SelectItem key={k} value={k}>{v}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="lg:col-span-2">
                  <Label className="text-xs">الكلية / القسم</Label>
                  <Select value={filters.departmentId} onValueChange={(v) => setFilters((f) => ({ ...f, departmentId: v }))}>
                    <SelectTrigger className="mt-1 h-9 w-full min-w-0">
                      <SelectValue placeholder="الكل" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__all__">الكل</SelectItem>
                      {departments.map((d) => (
                        <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="lg:col-span-2">
                  <Label className="text-xs">الوسوم</Label>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" className="mt-1 h-9 w-full min-w-0 justify-between">
                        <span className="truncate">{(filters.tags?.length ?? 0) > 0 ? `تم اختيار ${filters.tags!.length}` : "الكل"}</span>
                        <ChevronDown className="h-4 w-4 shrink-0" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="max-h-64 overflow-y-auto">
                      {availableTags.length === 0 ? (
                        <div className="px-2 py-2 text-sm text-slate-500">لا وسوم متاحة</div>
                      ) : (
                        availableTags.map((tag) => (
                          <DropdownMenuCheckboxItem
                            key={tag}
                            checked={(filters.tags ?? []).includes(tag)}
                            onCheckedChange={(checked) => {
                              setFilters((f) => ({
                                ...f,
                                tags: checked ? [...(f.tags ?? []), tag] : (f.tags ?? []).filter((t) => t !== tag),
                              }));
                            }}
                          >
                            {tag}
                          </DropdownMenuCheckboxItem>
                        ))
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <div className="lg:col-span-2">
                  <Label className="text-xs">الترتيب</Label>
                  <Select value={filters.sort} onValueChange={(v) => setFilters((f) => ({ ...f, sort: v }))}>
                    <SelectTrigger className="mt-1 h-9 w-full min-w-0">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="newest">الأحدث</SelectItem>
                      <SelectItem value="relevant">الأكثر صلة</SelectItem>
                      <SelectItem value="closing">قريب الإغلاق</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="col-span-2 flex flex-wrap items-center gap-2 pt-1 lg:col-span-12">
                  <Button size="sm" className="h-9 bg-[#2563EB] hover:bg-[#1D4ED8]" onClick={() => { setFiltersApplied(true); fetchProjects(); }}>
                    <Filter className="ml-2 h-4 w-4" /> تطبيق
                  </Button>
                  <Button size="sm" variant="outline" className="h-9" onClick={() => { setFilters({ search: "", status: "__all__", sort: "newest", tags: [], departmentId: "__all__", slotsLeftMin: "" }); setFiltersApplied(false); fetchProjects(); }}>
                    <RotateCcw className="ml-2 h-4 w-4" /> إعادة تعيين
                  </Button>
                  <span className="text-xs text-slate-500" dir="ltr">
                    {formatNumber(sortedDiscover.length)} مشروع
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          {projectsLoading ? (
            <div className="grid gap-2 md:gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <Card key={i} className="overflow-hidden min-h-[96px] md:min-h-0">
                  <CardContent className="p-3 md:p-4 space-y-2 md:space-y-3">
                    <div className="h-4 md:h-5 bg-slate-200 rounded animate-pulse w-3/4" />
                    <div className="h-3 md:h-4 bg-slate-100 rounded animate-pulse w-full" />
                    <div className="h-3 md:h-4 bg-slate-100 rounded animate-pulse w-2/3 hidden md:block" />
                    <div className="h-7 md:h-9 bg-slate-100 rounded animate-pulse w-full" />
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : discoverViewMode === "list" ? (
            <div className="space-y-2">
              {sortedDiscover.map((p) => (
                <Card key={p.id} className="overflow-hidden border-slate-200 shadow-sm transition-shadow hover:shadow-md">
                  <CardContent className="flex h-full flex-col items-stretch gap-3 p-3 sm:flex-row sm:items-center sm:p-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-slate-900 sm:text-base">{p.title}</h3>
                        {recommendedProjectIds.has(p.id) && <Badge className="border-amber-200 bg-amber-100 text-xs text-amber-800">موصى لك</Badge>}
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-500 sm:text-sm">{p.summary}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <Badge variant="outline" className="text-xs">{STATUS_LABELS[p.status] ?? p.status}</Badge>
                        <span>{p.owner?.fullNameAr || p.owner?.fullNameEn || "—"}</span>
                        <span dir="ltr">{formatNumber(p._count?.members ?? 0)}/{formatNumber(p.capacity)}</span>
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <Button size="sm" variant="outline" className="h-9 flex-1 text-sm sm:flex-none" onClick={() => openDetail(p.id)}>التفاصيل</Button>
                      <Button size="sm" className="h-9 flex-1 bg-[#2563EB] text-sm hover:bg-[#1D4ED8] sm:flex-none" onClick={() => { setJoinModalProjectId(p.id); setJoinMessage(""); }}>طلب انضمام</Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <div className="grid gap-2 md:gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
              {sortedDiscover.map((p) => {
                const members = p._count?.members ?? (p as any).members?.length ?? 0;
                const capacity = p.capacity || 1;
                const statusBarClass = STATUS_BAR_COLORS[p.status] ?? "bg-slate-300";
                const isRecommended = recommendedProjectIds.has(p.id);
                const tags = p.tags ?? [];
                const tagsShow = tags.slice(0, 3);
                const tagsExtra = tags.length > 3 ? tags.length - 3 : 0;
                const joinRequests = p._count?.joinRequests ?? 0;
                return (
                  <Card
                    key={p.id}
                    className="gap-0 overflow-hidden border-slate-200 py-0 shadow-sm transition-shadow hover:shadow-md"
                  >
                    <div className={cn("h-1 shrink-0", statusBarClass)} />
                    <CardContent className="flex h-full flex-col p-3 sm:p-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline" className="text-xs">{STATUS_LABELS[p.status] ?? p.status}</Badge>
                        <Badge variant="outline" className="text-xs">{VISIBILITY_LABELS[p.visibility] ?? p.visibility}</Badge>
                        {isRecommended && <Badge className="border-0 bg-amber-500 text-xs text-white">موصى لك</Badge>}
                      </div>
                      <h3 className="mt-2 line-clamp-2 text-sm font-semibold leading-snug text-slate-900 sm:text-base">{p.title}</h3>
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600 sm:text-sm">{p.summary ?? "لا يوجد ملخص"}</p>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {tagsShow.map((t) => (
                          <span key={t.tag} className="rounded-md bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">{t.tag}</span>
                        ))}
                        {tagsExtra > 0 && <span className="text-xs text-slate-400">+{tagsExtra}</span>}
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        <span className="flex min-w-0 items-center gap-1"><User className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">{p.owner?.fullNameAr || p.owner?.fullNameEn || "—"}</span></span>
                        <span className="flex items-center gap-1" dir="ltr"><Users className="h-3.5 w-3.5" /> {formatNumber(members)}/{formatNumber(capacity)}</span>
                        {joinRequests > 0 && <span className="flex items-center gap-1"><Inbox className="h-3.5 w-3.5" /> {formatNumber(joinRequests)} طلب</span>}
                      </div>
                      <div className="mt-3 flex gap-2 border-t border-slate-100 pt-3">
                        <Button size="sm" variant="outline" className="h-9 flex-1 text-xs sm:text-sm" onClick={() => openDetail(p.id)}>التفاصيل</Button>
                        <Button size="sm" className="h-9 flex-1 bg-[#2563EB] text-xs text-white hover:bg-[#1D4ED8] sm:text-sm" onClick={() => { setJoinModalProjectId(p.id); setJoinMessage(""); }}>طلب انضمام</Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
          {!projectsLoading && sortedDiscover.length === 0 && (
            <Card className="border-slate-200"><CardContent className="py-8 md:py-12 text-center text-sm text-slate-500">لا توجد مشاريع تطابق البحث</CardContent></Card>
          )}

          {/* باحثون متاحون حالياً */}
          <Card className="mt-4 md:mt-6 border-slate-200 gap-0 overflow-hidden">
            <CardHeader className="pb-2 px-3 py-2.5 md:px-6 md:py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <CardTitle className="flex items-center gap-1.5 md:gap-2 text-sm md:text-base">
                    <User className="h-3.5 w-3.5 md:h-4 md:w-4 text-slate-600 shrink-0" />
                    <span className="truncate">باحثون متاحون حالياً</span>
                  </CardTitle>
                  <CardDescription className="mt-0.5 text-xs">اعرض الملف أو ادعُ الباحث إلى مشروعك</CardDescription>
                </div>
                {availableResearchers.length > 0 && (
                  <Button variant="ghost" size="sm" className="text-primary h-7 md:h-8 px-2 text-sm shrink-0" onClick={() => setAllResearchersOpen(true)}>
                    عرض الكل
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="px-3 pb-3 md:px-6 md:pb-6">
              {availableResearchersLoading ? (
                <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
                  {[1, 2, 3, 4, 5, 6].map((i) => (
                    <div key={i} className="h-24 md:h-32 rounded-lg bg-slate-100 animate-pulse" />
                  ))}
                </div>
              ) : availableResearchers.length === 0 ? (
                <p className="text-slate-500 text-center py-4 md:py-6 text-sm">لا يوجد باحثون متاحون لعرضهم حالياً</p>
              ) : (
                <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
                  {availableResearchers.slice(0, 8).map((r: any) => (
                    <Card key={r.id} className="border-slate-100 overflow-hidden hover:shadow-sm transition-shadow h-full min-h-[96px] md:min-h-0">
                      <CardContent className="p-2 md:p-2.5 h-full flex flex-col">
                        <div className="flex items-center gap-1.5 md:gap-2">
                          {r.avatarUrl ? (
                            <img src={r.avatarUrl} alt="" className="w-8 h-8 md:w-10 md:h-10 rounded-full object-cover shrink-0" />
                          ) : (
                            <div className="w-8 h-8 md:w-10 md:h-10 rounded-full bg-slate-200 flex items-center justify-center text-slate-600 text-xs md:text-sm font-semibold shrink-0">
                              {(r.fullNameAr || r.fullNameEn || "?")[0]}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <h4 className="font-medium text-slate-800 text-xs sm:text-sm truncate">{r.fullNameAr || r.fullNameEn || "—"}</h4>
                            {r.college && <p className="text-xs text-slate-500 truncate">{r.college}</p>}
                          </div>
                        </div>
                        {r.specialization && <p className="text-xs text-slate-600 mt-1 line-clamp-1">{r.specialization}</p>}
                        <div className="flex items-center gap-1.5 mt-1 md:mt-1.5 flex-wrap">
                          <span className="text-xs text-slate-500">{r.researchCount ?? 0} بحث</span>
                          {r.availabilityStatus && (
                            <Badge variant="secondary" className="text-xs px-1 md:px-1.5 py-0">{AVAILABILITY_LABELS[r.availabilityStatus] ?? r.availabilityStatus}</Badge>
                          )}
                        </div>
                        <div className="flex gap-1 md:gap-1.5 mt-auto pt-1.5 md:pt-2">
                          <Button size="sm" variant="outline" className="h-9 flex-1 text-xs" onClick={() => { setSelectedResearcher(r); setResearcherDetailOpen(true); }}>الملف</Button>
                          <Button size="sm" className="h-9 flex-1 bg-[#2563EB] text-xs hover:bg-[#1D4ED8]" onClick={() => showToast("دعوة للمشروع قريباً", "success")}>دعوة</Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="my" className="mt-3 md:mt-4">
          {myProjectsLoading ? (
            <div className="grid gap-2 md:gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <Card key={i} className="min-h-[96px] md:min-h-0"><CardContent className="p-3 md:p-4"><div className="h-16 md:h-20 bg-slate-100 rounded animate-pulse" /></CardContent></Card>
              ))}
            </div>
          ) : (
            <div className="space-y-4 md:space-y-6">
              {myProjects.map((p) => (
                <div key={p.id}>
                  <Card className="border-slate-100 hover:shadow-md transition-shadow min-h-[96px] md:min-h-0">
                    <CardContent className="p-2.5 md:p-4">
                      <h3 className="font-semibold text-slate-800 text-sm md:text-base line-clamp-1">{p.title}</h3>
                      <p className="text-xs sm:text-sm text-slate-500 mt-1 line-clamp-1 md:line-clamp-2">{p.summary}</p>
                      <div className="flex items-center gap-2 mt-1.5 md:mt-2 flex-wrap">
                        <Badge variant="outline" className="text-xs">{STATUS_LABELS[p.status]}</Badge>
                        {currentUserId && (
                          <Badge variant="outline" className={cn("text-xs", p.owner?.id === currentUserId ? "border-blue-200 bg-blue-50 text-blue-800" : "")}>
                            {p.owner?.id === currentUserId ? "مالك" : "عضو"}
                          </Badge>
                        )}
                        <div className="flex items-center gap-1 text-xs sm:text-sm text-slate-500"><Users className="h-3.5 w-3.5 md:h-4 md:w-4" /><span>{p._count?.members ?? 0} / {p.capacity}</span></div>
                      </div>
                      <div className="mt-2 flex gap-2 md:mt-3">
                        <Button size="sm" variant="outline" className="h-9 flex-1 text-sm" onClick={() => openDetail(p.id)}>عرض / إدارة</Button>
                        {currentUserId && p.owner?.id === currentUserId && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-9 shrink-0 border-red-200 px-3 text-red-700 hover:bg-red-50"
                            onClick={() => setDeleteTarget({ id: p.id, title: p.title })}
                          >
                            <Trash2 className="ml-1.5 h-4 w-4" />
                            حذف
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                  <div className="mt-2 md:mt-3 pr-2 border-r-2 border-slate-200">
                    <h4 className="text-sm font-medium text-slate-700 mb-1.5 md:mb-2">باحثون مناسبون لهذا المشروع</h4>
                    {suggestedLoadingByProject[p.id] ? (
                      <div className="flex gap-2 overflow-x-auto pb-2">
                        {[1, 2, 3, 4, 5].map((i) => (
                          <div key={i} className="w-28 md:w-36 shrink-0 h-20 md:h-28 rounded-lg bg-slate-100 animate-pulse" />
                        ))}
                      </div>
                    ) : (suggestedResearchersByProject[p.id] ?? []).length === 0 ? (
                      <p className="text-xs sm:text-sm text-slate-500 py-2">لا توجد توصيات حالياً</p>
                    ) : (
                      <div className="flex gap-2 md:gap-3 overflow-x-auto md:flex-wrap pb-1">
                        {(suggestedResearchersByProject[p.id] ?? []).map((r: any) => (
                          <Card key={r.id} className="w-32 md:w-40 shrink-0 border-slate-100 min-h-[96px] md:min-h-0">
                            <CardContent className="p-1.5 md:p-2 h-full flex flex-col">
                              <div className="flex items-center gap-1.5 md:gap-2">
                                <div className="w-7 h-7 md:w-9 md:h-9 rounded-full bg-slate-200 flex items-center justify-center text-slate-600 text-xs md:text-sm font-semibold shrink-0">
                                  {(r.fullNameAr || r.fullNameEn || "?")[0]}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="font-medium text-slate-800 text-xs sm:text-sm truncate">{r.fullNameAr || r.fullNameEn || "—"}</p>
                                  <Badge className="mt-0.5 bg-emerald-100 text-xs text-emerald-800">{r.scorePercent}%</Badge>
                                </div>
                              </div>
                              {r.college && <p className="text-xs text-slate-500 mt-1 truncate">{r.college}</p>}
                              <div className="flex gap-1 mt-auto pt-1.5 md:pt-2">
                                <Button size="sm" variant="ghost" className="h-9 flex-1 text-xs" onClick={() => { setSelectedResearcher(r); setResearcherDetailOpen(true); }}>الملف</Button>
                                <Button size="sm" className="h-9 flex-1 bg-[#2563EB] text-xs hover:bg-[#1D4ED8]" onClick={() => showToast("دعوة قريباً", "success")}>دعوة</Button>
                              </div>
                            </CardContent>
                          </Card>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
          {!myProjectsLoading && myProjects.length === 0 && (
            <Card className="border-slate-200"><CardContent className="py-8 md:py-12 text-center text-sm text-slate-500">لا توجد مشاريع خاصة بك بعد</CardContent></Card>
          )}
        </TabsContent>

        <TabsContent value="requests" className="mt-3 md:mt-4">
          {requestsLoading ? (
            <Card><CardContent className="p-4 md:p-6"><div className="h-24 md:h-32 bg-slate-100 rounded animate-pulse" /></CardContent></Card>
          ) : (
            <Card className="border-slate-200 gap-0 overflow-hidden">
              <CardHeader className="px-3 py-2.5 md:px-6 md:py-4">
                <CardTitle className="text-sm sm:text-base">إدارة الطلبات</CardTitle>
                <CardDescription>الواردة تصل إلى مشاريعك، والصادرة هي طلباتك للانضمام إلى مشاريع الآخرين.</CardDescription>
              </CardHeader>
              <CardContent className="px-3 pb-3 md:px-6 md:pb-6">
                <Tabs value={requestsSubTab} onValueChange={(v) => setRequestsSubTab(v as "incoming" | "outgoing")} className="w-full">
                  <TabsList className="grid h-10 w-full grid-cols-2 sm:max-w-md">
                    <TabsTrigger value="incoming" className="text-sm">واردة إليّ</TabsTrigger>
                    <TabsTrigger value="outgoing" className="text-sm">صادرة مني</TabsTrigger>
                  </TabsList>
                  <TabsContent value="incoming" className="mt-3 md:mt-4 space-y-2 md:space-y-3">
                    {incomingRequests.length === 0 ? (
                      <p className="text-slate-500 text-center py-6 md:py-8 text-sm">لا توجد طلبات واردة</p>
                    ) : (
                      incomingRequests.map((r: any) => (
                        <div key={r.id} className="border rounded-lg p-2.5 md:p-4 space-y-1.5 md:space-y-2 min-h-[96px] md:min-h-0">
                          <div className="flex flex-wrap items-center gap-1.5 md:gap-2">
                            <span className="font-medium text-sm md:text-base">{r.requester?.fullNameAr || r.requester?.fullNameEn || "—"}</span>
                            <Badge className="text-xs" variant={r.status === "PENDING" ? "secondary" : r.status === "APPROVED" ? "default" : "destructive"}>{r.status === "PENDING" ? "معلق" : r.status === "APPROVED" ? "مقبول" : r.status === "REJECTED" ? "مرفوض" : "ملغى"}</Badge>
                          </div>
                          {r.requester?.departmentRelation?.name && <p className="text-xs sm:text-sm text-slate-500">القسم: {r.requester.departmentRelation.name}</p>}
                          {(r.requesterSkills?.length ?? 0) > 0 && (
                            <p className="text-xs sm:text-sm text-slate-600 line-clamp-1 md:line-clamp-none">مهارات: {(r.requesterSkills ?? []).map((s: any) => s.skill).join("، ").slice(0, 80)}{(r.requesterSkills?.length > 2 ? "…" : "")}</p>
                          )}
                          <p className="text-xs md:text-sm text-slate-700">المشروع: {r.project?.title}</p>
                          {r.message && <p className="text-sm text-slate-600 bg-slate-50 p-1.5 md:p-2 rounded line-clamp-2">"{r.message}"</p>}
                          {r.status === "PENDING" && (
                            <div className="flex gap-1.5 md:gap-2 pt-1.5 md:pt-2">
                              <Button size="sm" className="h-7 md:h-8 text-sm flex-1 md:flex-none" onClick={() => handleRequestDecision(r.id, "APPROVED")}><Check className="h-3.5 w-3.5 md:h-4 md:w-4 ml-1" /> قبول</Button>
                              <Button size="sm" variant="destructive" className="h-7 md:h-8 text-sm flex-1 md:flex-none" onClick={() => handleRequestDecision(r.id, "REJECTED")}><X className="h-3.5 w-3.5 md:h-4 md:w-4 ml-1" /> رفض</Button>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </TabsContent>
                  <TabsContent value="outgoing" className="mt-3 md:mt-4 space-y-2 md:space-y-3">
                    {outgoingRequests.length === 0 ? (
                      <p className="text-slate-500 text-center py-6 md:py-8 text-sm">لا توجد طلبات صادرة</p>
                    ) : (
                      outgoingRequests.map((r: any) => (
                        <div key={r.id} className="border rounded-lg p-2.5 md:p-4 space-y-1.5 md:space-y-2 min-h-[96px] md:min-h-0">
                          <div className="flex flex-wrap items-center gap-1.5 md:gap-2">
                            <span className="font-medium text-sm md:text-base line-clamp-1">{r.project?.title}</span>
                            <Badge className="text-xs" variant={r.status === "PENDING" ? "secondary" : r.status === "APPROVED" ? "default" : r.status === "REJECTED" ? "destructive" : "outline"}>{r.status === "PENDING" ? "معلق" : r.status === "APPROVED" ? "مقبول" : r.status === "REJECTED" ? "مرفوض" : "ملغى"}</Badge>
                          </div>
                          {r.message && <p className="text-sm text-slate-600 bg-slate-50 p-1.5 md:p-2 rounded line-clamp-2">"{r.message}"</p>}
                          {r.status === "PENDING" && (
                            <Button size="sm" variant="outline" className="h-7 md:h-8 text-sm" onClick={() => handleRequestDecision(r.id, "CANCELED")}>إلغاء الطلب</Button>
                          )}
                        </div>
                      ))
                    )}
                  </TabsContent>
                </Tabs>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="recommendations" className="mt-3 md:mt-4">
          {recsLoading ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"><Card className="min-h-[96px]"><CardContent className="p-3 md:p-6"><div className="h-16 md:h-24 bg-slate-100 rounded animate-pulse" /></CardContent></Card></div>
          ) : (
            <div className="space-y-4 md:space-y-6">
              {((recommendations.highPriority ?? []).length > 0) && (
                <div>
                  <h3 className="text-sm font-semibold text-slate-700 mb-2 md:mb-3">أولوية عالية</h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {(recommendations.highPriority ?? []).map((item: any) => (
                      <Card key={item.project?.id} className="border-amber-200/80 bg-amber-50/30 min-h-[96px] md:min-h-0 h-full">
                        <CardContent className="p-2.5 md:p-4 h-full flex flex-col">
                          <Badge className="mb-1.5 md:mb-2 bg-amber-500 text-xs w-fit">موصى لك</Badge>
                          <h3 className="font-semibold text-slate-800 text-xs md:text-base line-clamp-1">{item.project?.title}</h3>
                          <p className="text-xs sm:text-sm text-slate-600 mt-1 line-clamp-1 md:line-clamp-2">{item.project?.summary}</p>
                          <Button size="sm" className="mt-auto pt-2 md:mt-3 w-full h-7 md:h-8 text-sm" onClick={() => openDetail(item.project?.id)}>التفاصيل</Button>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </div>
              )}
              <div>
                <h3 className="text-sm font-semibold text-slate-700 mb-2 md:mb-3">موصى به</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {(recommendations.recommended ?? []).map((item: any) => (
                    <Card key={item.project?.id} className="border-slate-100 min-h-[96px] md:min-h-0 h-full">
                      <CardContent className="p-2.5 md:p-4 h-full flex flex-col">
                        <h3 className="font-semibold text-slate-800 text-xs md:text-base line-clamp-1">{item.project?.title}</h3>
                        <p className="text-xs sm:text-sm text-slate-500 mt-1 line-clamp-1 md:line-clamp-2">{item.project?.summary}</p>
                        <Button size="sm" variant="outline" className="mt-auto pt-2 md:mt-3 w-full h-7 md:h-8 text-sm" onClick={() => openDetail(item.project?.id)}>التفاصيل</Button>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
              {(recommendations.highPriority ?? []).length === 0 && (recommendations.recommended ?? []).length === 0 && (
                <Card className="border-slate-200"><CardContent className="py-8 md:py-12 text-center text-sm text-slate-500">لا توجد توصيات حالياً. أضف اهتماماتك ومهاراتك في الملف الشخصي</CardContent></Card>
              )}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Create Project Modal */}
      <Dialog open={createOpen} onOpenChange={(open) => { if (!open) setCreateFormErrors({}); setCreateOpen(open); }}>
        <DialogContent className="w-[calc(100vw-1.5rem)] max-w-lg max-h-[90vh] overflow-y-auto p-4 md:p-6" dir="rtl">
          <DialogHeader>
            <DialogTitle className="text-base md:text-lg">إنشاء مشروع جديد</DialogTitle>
            <DialogDescription className="text-sm">العنوان والملخص والوصف مطلوبة. الوسوم حد أقصى 12.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3 md:space-y-4">
            <div>
              <Label className="text-xs md:text-sm">العنوان * (5 أحرف على الأقل)</Label>
              <Input
                value={createForm.title}
                onChange={(e) => { setCreateForm((f) => ({ ...f, title: e.target.value })); setCreateFormErrors((er) => ({ ...er, title: undefined })); }}
                placeholder="عنوان المشروع"
                className={`mt-1 h-10 text-sm ${createFormErrors.title ? "border-red-500" : ""}`}
              />
              {createFormErrors.title && <p className="text-xs sm:text-sm text-red-600 mt-1">{createFormErrors.title}</p>}
            </div>
            <div>
              <Label className="text-xs md:text-sm">ملخص * (20 حرفاً على الأقل)</Label>
              <Input
                value={createForm.summary}
                onChange={(e) => { setCreateForm((f) => ({ ...f, summary: e.target.value })); setCreateFormErrors((er) => ({ ...er, summary: undefined })); }}
                placeholder="ملخص قصير عن المشروع"
                className={`mt-1 h-10 text-sm ${createFormErrors.summary ? "border-red-500" : ""}`}
              />
              {createFormErrors.summary && <p className="text-xs sm:text-sm text-red-600 mt-1">{createFormErrors.summary}</p>}
            </div>
            <div>
              <Label className="text-xs md:text-sm">الوصف *</Label>
              <textarea
                className={`w-full min-h-[64px] md:min-h-[88px] border rounded-md px-3 py-2 text-sm mt-1 ${createFormErrors.description ? "border-red-500" : ""}`}
                value={createForm.description}
                onChange={(e) => { setCreateForm((f) => ({ ...f, description: e.target.value })); setCreateFormErrors((er) => ({ ...er, description: undefined })); }}
                placeholder="وصف تفصيلي للمشروع"
              />
              {createFormErrors.description && <p className="text-xs sm:text-sm text-red-600 mt-1">{createFormErrors.description}</p>}
            </div>
            <div className="grid grid-cols-2 gap-2 md:gap-4">
              <div>
                <Label className="text-xs md:text-sm">الحالة</Label>
                <select className="w-full border rounded-md px-2 md:px-3 py-1.5 md:py-2 text-sm mt-1 h-8 md:h-auto" value={createForm.status} onChange={(e) => setCreateForm((f) => ({ ...f, status: e.target.value }))}>
                  <option value="DRAFT">مسودة</option>
                  <option value="OPEN">مفتوح</option>
                  <option value="IN_PROGRESS">قيد التنفيذ</option>
                </select>
              </div>
              <div>
                <Label className="text-xs md:text-sm">الظهور</Label>
                <select className="w-full border rounded-md px-2 md:px-3 py-1.5 md:py-2 text-sm mt-1 h-8 md:h-auto" value={createForm.visibility} onChange={(e) => setCreateForm((f) => ({ ...f, visibility: e.target.value }))}>
                  {Object.entries(VISIBILITY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
            </div>
            <div className={`grid gap-2 md:gap-4 ${departments.length > 0 ? "grid-cols-2" : "grid-cols-1"}`}>
              <div>
                <Label className="text-xs md:text-sm">السعة</Label>
                <Input type="number" min={1} max={50} value={createForm.capacity} onChange={(e) => setCreateForm((f) => ({ ...f, capacity: Number(e.target.value) || 5 }))} className="mt-1 h-10 text-sm" />
              </div>
              {departments.length > 0 && (
                <div>
                  <Label className="text-xs md:text-sm">القسم / الكلية</Label>
                  <Select value={createForm.departmentId} onValueChange={(v) => setCreateForm((f) => ({ ...f, departmentId: v }))}>
                    <SelectTrigger className="mt-1 w-full h-10 text-sm">
                      <SelectValue placeholder="اختر القسم" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">بدون تحديد قسم</SelectItem>
                      {departments.map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-slate-500 mt-1 leading-snug">
                    يُستخدم للتصفية ولظهور «نفس الكلية». مع الظهور الجامعي يمكن تركه بدون تحديد.
                  </p>
                </div>
              )}
            </div>
            <div>
              <Label className="text-xs md:text-sm">وسوم (حد أقصى 12)</Label>
              <div className="flex flex-wrap gap-1.5 md:gap-2 mt-1 p-1.5 md:p-2 border rounded-md bg-slate-50/50 min-h-[36px] md:min-h-[44px]">
                {createForm.tags.map((t) => (
                  <Badge key={t} variant="secondary" className="gap-1 text-xs">
                    {t}
                    <button type="button" onClick={() => setCreateForm((f) => ({ ...f, tags: f.tags.filter((x) => x !== t) }))} className="hover:bg-slate-300 rounded-full p-0.5"><X className="h-3 w-3" /></button>
                  </Badge>
                ))}
                {createForm.tags.length < 12 && (
                  <Input
                    placeholder="أضف وسم ثم Enter"
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === "," || e.key === "،") {
                        e.preventDefault();
                        const v = (e.key === "Enter" ? tagInput : tagInput.replace(/[,،]$/, "")).trim();
                        if (v && createForm.tags.length < 12 && !createForm.tags.includes(v)) {
                          setCreateForm((f) => ({ ...f, tags: [...f.tags, v] }));
                          setTagInput("");
                          setCreateFormErrors((er) => ({ ...er, tags: undefined }));
                        }
                      }
                    }}
                    className="flex-1 min-w-[100px] md:min-w-[120px] border-0 bg-transparent shadow-none focus-visible:ring-0 h-7 md:h-8 text-sm"
                  />
                )}
              </div>
              {(createFormErrors.tags || createForm.tags.length > 0) && <p className="text-xs sm:text-sm text-slate-500 mt-1">{createForm.tags.length} / 12</p>}
              {createFormErrors.tags && <p className="text-xs sm:text-sm text-red-600">{createFormErrors.tags}</p>}
            </div>
            <div>
              <Label className="text-xs md:text-sm">الأدوار المطلوبة</Label>
              <div className="flex flex-wrap gap-1.5 md:gap-2 mt-1 p-1.5 md:p-2 border rounded-md bg-slate-50/50 min-h-[36px] md:min-h-[44px]">
                {createForm.requiredRoles.map((r) => (
                  <Badge key={r} variant="secondary" className="gap-1 text-xs">
                    {r}
                    <button type="button" onClick={() => setCreateForm((f) => ({ ...f, requiredRoles: f.requiredRoles.filter((x) => x !== r) }))} className="hover:bg-slate-300 rounded-full p-0.5"><X className="h-3 w-3" /></button>
                  </Badge>
                ))}
                <Input
                  placeholder="مثل: مشرف مشارك، محلل بيانات ثم Enter"
                  value={roleInput}
                  onChange={(e) => setRoleInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === "," || e.key === "،") {
                      e.preventDefault();
                      const v = (e.key === "Enter" ? roleInput : roleInput.replace(/[,،]$/, "")).trim();
                      if (v && !createForm.requiredRoles.includes(v)) {
                        setCreateForm((f) => ({ ...f, requiredRoles: [...f.requiredRoles, v] }));
                        setRoleInput("");
                      }
                    }
                  }}
                  className="flex-1 min-w-[120px] md:min-w-[140px] border-0 bg-transparent shadow-none focus-visible:ring-0 h-7 md:h-8 text-sm"
                />
              </div>
            </div>
            <div className="flex gap-2 justify-end pt-2">
              <Button type="button" variant="outline" className="h-10 text-sm" onClick={() => setCreateOpen(false)}>إلغاء</Button>
              <Button type="submit" disabled={createSaving} className="h-10 text-sm">{createSaving ? <Loader2 className="h-4 w-4 animate-spin ml-2" /> : null} إنشاء</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleteTarget} onOpenChange={(open) => { if (!open && !deleting) setDeleteTarget(null); }}>
        <DialogContent className="w-[calc(100vw-1.5rem)] max-w-md p-4 sm:p-6" dir="rtl">
          <DialogHeader>
            <DialogTitle>حذف المشروع</DialogTitle>
            <DialogDescription className="text-sm leading-relaxed">
              سيُحذف «{deleteTarget?.title}» نهائياً مع أعضائه وطلبات الانضمام. الحذف متاح لمالك المشروع فقط، ولا يمكن التراجع عنه.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" className="h-10" disabled={deleting} onClick={() => setDeleteTarget(null)}>
              إلغاء
            </Button>
            <Button variant="destructive" className="h-10" disabled={deleting} onClick={confirmDeleteProject}>
              {deleting ? <Loader2 className="ml-2 h-4 w-4 animate-spin" /> : <Trash2 className="ml-2 h-4 w-4" />}
              حذف المشروع
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Join Request Modal */}
      <Dialog open={!!joinModalProjectId} onOpenChange={(open) => !open && setJoinModalProjectId(null)}>
        <DialogContent className="w-[calc(100vw-1.5rem)] max-w-sm p-4 md:p-6">
          <DialogHeader>
            <DialogTitle className="text-base md:text-lg">طلب انضمام</DialogTitle>
            <DialogDescription className="text-sm">أضف رسالة قصيرة (اختياري)</DialogDescription>
          </DialogHeader>
          <Input value={joinMessage} onChange={(e) => setJoinMessage(e.target.value)} placeholder="لماذا تريد الانضمام؟" className="mt-2 h-10 text-sm" />
          <div className="flex gap-2 justify-end mt-3 md:mt-4">
            <Button variant="outline" className="h-10 text-sm" onClick={() => setJoinModalProjectId(null)}>إلغاء</Button>
            <Button className="h-10 text-sm" disabled={!!joiningId} onClick={() => joinModalProjectId && handleJoinRequest(joinModalProjectId)}>{joiningId ? <Loader2 className="h-4 w-4 animate-spin ml-2" /> : <Send className="h-4 w-4 ml-2" />} إرسال</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Project Details Drawer */}
      <Sheet open={detailOpen} onOpenChange={(open) => !open && closeDetail()}>
        <SheetContent side="right" className="w-full sm:max-w-lg overflow-y-auto p-4 md:p-6">
          {detailProject && (
            <>
              <SheetHeader className="text-right">
                <SheetTitle className="text-base md:text-lg leading-snug">{detailProject.title}</SheetTitle>
                <SheetDescription className="text-sm line-clamp-2 md:line-clamp-none">{detailProject.summary}</SheetDescription>
              </SheetHeader>
              <div className="space-y-3 md:space-y-4 mt-3 md:mt-4 pr-2 md:pr-4">
                {detailProject.description && <p className="text-xs md:text-sm text-slate-600">{detailProject.description}</p>}
                <div className="flex flex-wrap gap-1.5 md:gap-2">
                  <Badge className="text-xs">{STATUS_LABELS[detailProject.status]}</Badge>
                  <Badge variant="outline" className="text-xs">{VISIBILITY_LABELS[detailProject.visibility]}</Badge>
                  <span className="text-sm text-slate-500">{detailProject._count?.members ?? detailProject.members?.length ?? 0} / {detailProject.capacity ?? 0} عضو</span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {(detailProject.tags ?? []).map((t: { tag: string }) => (
                    <span key={t.tag} className="text-xs bg-slate-100 px-1.5 md:px-2 py-0.5 rounded">{t.tag}</span>
                  ))}
                </div>
                {(detailProject.requiredRoles ?? []).length > 0 && (
                  <div>
                    <h4 className="text-xs md:text-sm font-medium text-slate-700 flex items-center gap-1"><Briefcase className="h-3.5 w-3.5 md:h-4 md:w-4" /> الأدوار المطلوبة</h4>
                    <p className="text-xs md:text-sm text-slate-600 mt-1">{(detailProject.requiredRoles ?? []).join("، ")}</p>
                  </div>
                )}
                <div>
                  <h4 className="text-xs md:text-sm font-medium text-slate-700 flex items-center gap-1"><Users className="h-3.5 w-3.5 md:h-4 md:w-4" /> الأعضاء</h4>
                  <ul className="mt-1.5 md:mt-2 space-y-1">
                    {(detailProject.members ?? []).map((m: any) => (
                      <li key={m.researcherId} className="flex items-center gap-2 text-xs md:text-sm">
                        <div className="h-7 w-7 md:h-8 md:w-8 rounded-full bg-slate-200 flex items-center justify-center text-xs sm:text-sm font-medium text-slate-600">
                          {(m.researcher?.fullNameAr || m.researcher?.fullNameEn || "?").slice(0, 1)}
                        </div>
                        <span className="truncate">{m.researcher?.fullNameAr || m.researcher?.fullNameEn}</span>
                        <Badge variant="secondary" className="text-xs shrink-0">{m.role === "OWNER" ? "مالك" : m.role === "CO_LEAD" ? "قائد مشارك" : "عضو"}</Badge>
                      </li>
                    ))}
                  </ul>
                </div>
                {(detailProject.joinRequests ?? []).length > 0 && (
                  <div>
                    <h4 className="text-xs md:text-sm font-medium text-slate-700">طلبات الانضمام</h4>
                    <ul className="mt-1.5 md:mt-2 space-y-1.5 md:space-y-2">
                      {(detailProject.joinRequests ?? []).map((r: any) => (
                        <li key={r.id} className="flex items-center justify-between gap-2 text-xs md:text-sm border rounded p-1.5 md:p-2">
                          <span className="truncate">{r.requester?.fullNameAr || r.requester?.fullNameEn}</span>
                          <div className="flex gap-1 shrink-0">
                            <Button size="sm" className="h-7 w-7 p-0" onClick={() => handleRequestDecision(r.id, "APPROVED")}><Check className="h-3.5 w-3.5 md:h-4 md:w-4" /></Button>
                            <Button size="sm" variant="destructive" className="h-7 w-7 p-0" onClick={() => handleRequestDecision(r.id, "REJECTED")}><X className="h-3.5 w-3.5 md:h-4 md:w-4" /></Button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {((detailProject._count?.members ?? detailProject.members?.length ?? 0) < (detailProject.capacity ?? 0)) && (
                  <div>
                    <Label className="text-xs md:text-sm">طلب انضمام</Label>
                    <Input value={joinMessage} onChange={(e) => setJoinMessage(e.target.value)} placeholder="رسالة (اختياري)" className="mt-1 h-10 text-sm" />
                    <Button className="w-full mt-2 h-10 text-sm" disabled={!!joiningId} onClick={() => handleJoinRequest(detailProject.id)}>{joiningId ? <Loader2 className="h-4 w-4 animate-spin ml-2" /> : <Send className="h-4 w-4 ml-2" />} طلب الانضمام</Button>
                  </div>
                )}
                {(detailProject as any).ownerId === currentUserId && (
                  <div className="flex flex-wrap gap-1.5 md:gap-2 pt-3 md:pt-4 border-t">
                    {detailProject.status === "OPEN" && <Button size="sm" variant="outline" className="h-7 md:h-8 text-sm" onClick={() => handleUpdateStatus(detailProject.id, "IN_PROGRESS")}><Play className="h-3.5 w-3.5 md:h-4 md:w-4 ml-1 md:ml-2" /> بدء التنفيذ</Button>}
                    {detailProject.status === "IN_PROGRESS" && <Button size="sm" variant="outline" className="h-7 md:h-8 text-sm" onClick={() => handleUpdateStatus(detailProject.id, "COMPLETED")}><CheckCircle2 className="h-3.5 w-3.5 md:h-4 md:w-4 ml-1 md:ml-2" /> تحديد مكتمل</Button>}
                    {(detailProject.status === "OPEN" || detailProject.status === "IN_PROGRESS") && <Button size="sm" variant="outline" className="h-7 md:h-8 text-sm" onClick={() => handleUpdateStatus(detailProject.id, "ARCHIVED")}><Lock className="h-3.5 w-3.5 md:h-4 md:w-4 ml-1 md:ml-2" /> أرشفة</Button>}
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-9 border-red-200 text-red-700 hover:bg-red-50"
                      onClick={() => setDeleteTarget({ id: detailProject.id, title: detailProject.title })}
                    >
                      <Trash2 className="ml-1.5 h-4 w-4" />
                      حذف المشروع
                    </Button>
                  </div>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* عرض ملف الباحث */}
      <Sheet open={researcherDetailOpen} onOpenChange={(open) => { if (!open) setSelectedResearcher(null); setResearcherDetailOpen(open); }}>
        <SheetContent side="right" className="w-full sm:max-w-md overflow-y-auto p-4 md:p-6">
          {selectedResearcher && (
            <>
              <SheetHeader className="text-right">
                <SheetTitle className="text-base md:text-lg">ملف الباحث</SheetTitle>
                <SheetDescription className="text-sm">معلومات عامة للتعاون</SheetDescription>
              </SheetHeader>
              <div className="mt-4 md:mt-6 space-y-3 md:space-y-4 pr-2">
                <div className="flex justify-center">
                  {selectedResearcher.avatarUrl ? (
                    <img src={selectedResearcher.avatarUrl} alt="" className="w-16 h-16 md:w-24 md:h-24 rounded-full object-cover" />
                  ) : (
                    <div className="w-16 h-16 md:w-24 md:h-24 rounded-full bg-slate-200 flex items-center justify-center text-2xl md:text-3xl font-semibold text-slate-500">
                      {(selectedResearcher.fullNameAr || selectedResearcher.fullNameEn || "?")[0]}
                    </div>
                  )}
                </div>
                <h3 className="text-base md:text-lg font-semibold text-slate-900 text-center">{selectedResearcher.fullNameAr || selectedResearcher.fullNameEn || "—"}</h3>
                <div className="grid grid-cols-1 md:grid-cols-1 gap-2 text-xs md:text-sm text-slate-600">
                  {selectedResearcher.college && <p><span className="font-medium">الكلية / القسم:</span> {selectedResearcher.college}</p>}
                  {(selectedResearcher.specialization || selectedResearcher.headline) && (
                    <p><span className="font-medium">التخصص / الاهتمام:</span> {selectedResearcher.headline || selectedResearcher.specialization}</p>
                  )}
                  <p><span className="font-medium">عدد البحوث:</span> {selectedResearcher.researchCount ?? 0}</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selectedResearcher.availabilityStatus && (
                    <Badge variant="secondary" className="text-xs">{AVAILABILITY_LABELS[selectedResearcher.availabilityStatus] ?? selectedResearcher.availabilityStatus}</Badge>
                  )}
                  {selectedResearcher.scorePercent != null && (
                    <Badge className="bg-emerald-100 text-emerald-800 text-xs">متوافق بنسبة {selectedResearcher.scorePercent}%</Badge>
                  )}
                </div>
                <div className="flex gap-2 pt-3 md:pt-4">
                  <Button variant="outline" className="flex-1 h-10 text-sm" onClick={() => setResearcherDetailOpen(false)}>إغلاق</Button>
                  <Button className="flex-1 h-10 text-sm bg-blue-600 hover:bg-blue-700" onClick={() => { showToast("دعوة للمشروع قريباً", "success"); setResearcherDetailOpen(false); }}>دعوة لمشروع</Button>
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* عرض الكل — باحثون متاحون */}
      <Sheet open={allResearchersOpen} onOpenChange={setAllResearchersOpen}>
        <SheetContent side="right" className="w-full sm:max-w-xl overflow-y-auto p-4 md:p-6">
          <SheetHeader className="text-right">
            <SheetTitle className="text-base md:text-lg">باحثون متاحون للتعاون</SheetTitle>
            <SheetDescription className="text-sm">اعرض الملف أو ادعُ أي باحث لمشروعك</SheetDescription>
          </SheetHeader>
          <div className="grid gap-2 md:gap-3 grid-cols-2 mt-3 md:mt-4 pr-1 md:pr-2">
            {availableResearchers.map((r: any) => (
              <Card key={r.id} className="border-slate-100 overflow-hidden hover:shadow-sm transition-shadow min-h-[96px] md:min-h-0 h-full">
                <CardContent className="p-2 md:p-2.5 h-full flex flex-col">
                  <div className="flex items-center gap-1.5 md:gap-2">
                    {r.avatarUrl ? (
                      <img src={r.avatarUrl} alt="" className="w-8 h-8 md:w-10 md:h-10 rounded-full object-cover shrink-0" />
                    ) : (
                      <div className="w-8 h-8 md:w-10 md:h-10 rounded-full bg-slate-200 flex items-center justify-center text-slate-600 text-xs md:text-sm font-semibold shrink-0">
                        {(r.fullNameAr || r.fullNameEn || "?")[0]}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <h4 className="font-medium text-slate-800 text-xs sm:text-sm truncate">{r.fullNameAr || r.fullNameEn || "—"}</h4>
                      {r.college && <p className="text-xs text-slate-500 truncate">{r.college}</p>}
                    </div>
                  </div>
                  {r.specialization && <p className="text-xs text-slate-600 mt-1 line-clamp-1">{r.specialization}</p>}
                  <div className="flex items-center gap-1.5 mt-1 md:mt-1.5 flex-wrap">
                    <span className="text-xs text-slate-500">{r.researchCount ?? 0} بحث</span>
                    {r.availabilityStatus && (
                      <Badge variant="secondary" className="text-xs px-1 md:px-1.5 py-0">{AVAILABILITY_LABELS[r.availabilityStatus] ?? r.availabilityStatus}</Badge>
                    )}
                  </div>
                  <div className="flex gap-1 md:gap-1.5 mt-auto pt-1.5 md:pt-2">
                    <Button size="sm" variant="outline" className="h-9 flex-1 text-xs" onClick={() => { setSelectedResearcher(r); setResearcherDetailOpen(true); setAllResearchersOpen(false); }}>الملف</Button>
                    <Button size="sm" className="h-9 flex-1 bg-[#2563EB] text-xs hover:bg-[#1D4ED8]" onClick={() => showToast("دعوة للمشروع قريباً", "success")}>دعوة</Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
