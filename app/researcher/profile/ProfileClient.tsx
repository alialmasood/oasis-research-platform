"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Edit, CheckCircle2, AlertCircle, Building2, ImagePlus, Save, X } from "lucide-react";
import Image from "next/image";
import type { ProfileData, BasicInfoForm, AcademicAffiliationForm } from "./actions";
import { uploadAvatar, updateBasicInfo, updateAcademicAffiliation } from "./actions";
import { useUniversityCatalog } from "@/lib/useUniversityCatalog";
import { resolveCvNameHonorific } from "@/lib/cv/cvNameHonorific";
import {
  isCompleteTripleArabicName,
  splitArabicFullNameParts,
} from "@/lib/fullNameAr";

const ACADEMIC_TITLES = ["أستاذ", "أستاذ مساعد", "مدرس", "مدرس مساعد"];

const emptyBasicForm: BasicInfoForm = {
  fullNameAr: "",
  fullNameEn: "",
  academicTitle: "",
  phone: "",
  employeeNumber: "",
  appointmentYear: "",
};

export function ProfileClient({ initialData }: { initialData: ProfileData }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [profile, setProfile] = useState(initialData);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(profile.profile.avatarUrl);
  const [uploading, setUploading] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [editingBasicField, setEditingBasicField] = useState<
    "fullNameAr" | "fullNameEn" | "academicTitle" | "phone" | "appointmentYear" | null
  >(null);
  const [basicInfoForm, setBasicInfoForm] = useState<BasicInfoForm>(emptyBasicForm);
  const [basicInfoSaving, setBasicInfoSaving] = useState(false);
  const [basicInfoError, setBasicInfoError] = useState<string | null>(null);
  const [isEditingAcademic, setIsEditingAcademic] = useState(false);
  const [academicForm, setAcademicForm] = useState<AcademicAffiliationForm>({
    entity: "",
    department: "",
    generalSpecialization: "",
    specificSpecialization: "",
  });
  const [academicSaving, setAcademicSaving] = useState(false);
  const [academicError, setAcademicError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const basicInfoCardRef = useRef<HTMLDivElement>(null);
  const catalog = useUniversityCatalog();
  const avatarSectionRef = useRef<HTMLDivElement>(null);
  const autoEditStarted = useRef(false);

  const isBasicInfoComplete = !!(
    (profile.user.fullNameAr || profile.user.fullNameEn) &&
    profile.user.academicTitle &&
    profile.user.phone
  );

  const isAcademicComplete =
    !!(
      profile.user.entity &&
      (profile.user.department || (catalog.departmentsByEntity[profile.user.entity ?? ""] ?? []).length === 0) &&
      profile.user.generalSpecialization &&
      profile.user.specificSpecialization
    );

  const isAdminInfoComplete = !!profile.user.appointmentYear;

  const completionItems = [
    { label: "المعلومات الأساسية", shortLabel: "أساسي", completed: isBasicInfoComplete },
    { label: "الانتماء الأكاديمي", shortLabel: "انتماء", completed: isAcademicComplete },
    { label: "المعلومات الإدارية", shortLabel: "إداري", completed: isAdminInfoComplete },
  ];

  const completionPercent = Math.round(
    (completionItems.filter((item) => item.completed).length / completionItems.length) * 100
  );

  const displayName =
    profile.user.fullNameAr || profile.user.fullNameEn || "—";
  const nameHonorific = profile.user.nameHonorific;
  const nameForInitials = profile.user.fullNameAr || profile.user.fullNameEn || "";
  const initials = nameForInitials
    ? nameForInitials
        .split(" ")
        .map((n) => n[0])
        .join("")
        .slice(0, 2)
    : "—";

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarError(null);

    const maxBytes = 1 * 1024 * 1024;
    if (file.size > maxBytes) {
      setAvatarError("حجم الصورة يجب أن يكون أقل من 1 ميجابايت.");
      e.target.value = "";
      return;
    }

    setUploading(true);
    const formData = new FormData();
    formData.set("avatar", file);
    const result = await uploadAvatar(formData);
    setUploading(false);
    if (result.error) {
      setAvatarError(result.error);
      e.target.value = "";
      return;
    }
    if (result.url) {
      setAvatarUrl(result.url + "?t=" + Date.now());
      router.refresh();
    }
    e.target.value = "";
  };

  const openFileInput = () => fileInputRef.current?.click();

  const arabicNameIncomplete = !isCompleteTripleArabicName(
    editingBasicField === "fullNameAr" ? basicInfoForm.fullNameAr : profile.user.fullNameAr
  );
  const arabicNamePartCount = splitArabicFullNameParts(
    editingBasicField === "fullNameAr" ? basicInfoForm.fullNameAr : profile.user.fullNameAr
  ).length;
  const avatarMissing = !avatarUrl;

  const startEditingBasicField = (
    field: "fullNameAr" | "fullNameEn" | "academicTitle" | "phone" | "appointmentYear"
  ) => {
    setBasicInfoError(null);
    setBasicInfoForm({
      fullNameAr: profile.user.fullNameAr ?? "",
      fullNameEn: profile.user.fullNameEn ?? "",
      academicTitle: profile.user.academicTitle ?? "",
      phone: profile.user.phone ?? "",
      employeeNumber: profile.user.employeeNumber ?? "",
      appointmentYear: profile.user.appointmentYear?.toString() ?? "",
    });
    setEditingBasicField(field);
  };

  useEffect(() => {
    if (autoEditStarted.current) return;
    const wantName = searchParams.get("completeName") === "1";
    const wantAvatar = searchParams.get("completeAvatar") === "1";
    if (!wantName && !wantAvatar) return;

    autoEditStarted.current = true;
    const nameNeeded = !isCompleteTripleArabicName(profile.user.fullNameAr);
    const avatarNeeded = !avatarUrl;

    if (wantName && nameNeeded) {
      startEditingBasicField("fullNameAr");
      requestAnimationFrame(() => {
        basicInfoCardRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      });
    } else if ((wantAvatar || wantName) && avatarNeeded) {
      requestAnimationFrame(() => {
        avatarSectionRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      });
    }

    router.replace("/researcher/profile", { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- تشغيل لمرة واحدة عند القدوم من تنبيه الإكمال
  }, [searchParams, profile.user.fullNameAr, avatarUrl, router]);

  const cancelEditingBasicInfo = () => {
    setEditingBasicField(null);
    setBasicInfoError(null);
  };

  const saveBasicInfo = async () => {
    if (!editingBasicField) return;
    setBasicInfoError(null);
    if (
      editingBasicField === "fullNameAr" &&
      !isCompleteTripleArabicName(basicInfoForm.fullNameAr)
    ) {
      setBasicInfoError(
        "يرجى إدخال الاسم الثلاثي بالعربية كاملاً (ثلاثة أسماء على الأقل)."
      );
      return;
    }
    if (editingBasicField !== "fullNameAr" && !(profile.user.fullNameAr ?? "").trim()) {
      setBasicInfoError("أكمل الاسم الثلاثي بالعربية أولاً.");
      return;
    }
    if (editingBasicField !== "fullNameEn" && !(profile.user.fullNameEn ?? "").trim()) {
      setBasicInfoError("أكمل الاسم الثلاثي بالإنجليزية أولاً.");
      return;
    }
    const payload = {
      fullNameAr:
        editingBasicField === "fullNameAr"
          ? basicInfoForm.fullNameAr
          : (profile.user.fullNameAr ?? ""),
      fullNameEn:
        editingBasicField === "fullNameEn"
          ? basicInfoForm.fullNameEn
          : (profile.user.fullNameEn ?? ""),
      academicTitle:
        editingBasicField === "academicTitle"
          ? basicInfoForm.academicTitle
          : (profile.user.academicTitle ?? ""),
      phone:
        editingBasicField === "phone"
          ? basicInfoForm.phone
          : (profile.user.phone ?? ""),
      employeeNumber: profile.user.employeeNumber ?? "",
      appointmentYear:
        editingBasicField === "appointmentYear"
          ? basicInfoForm.appointmentYear
          : (profile.user.appointmentYear?.toString() ?? ""),
    };
    setBasicInfoSaving(true);
    const result = await updateBasicInfo(payload);
    setBasicInfoSaving(false);
    if (result.error) {
      setBasicInfoError(result.error);
      return;
    }
    try {
      sessionStorage.removeItem("oasis:triple-name-reminder-dismissed");
    } catch {
      /* ignore */
    }
    const nextTitle = payload.academicTitle || null;
    setProfile((prev) => ({
      ...prev,
      user: {
        ...prev.user,
        fullNameAr: payload.fullNameAr.trim() || null,
        fullNameEn: payload.fullNameEn.trim() || null,
        academicTitle: nextTitle,
        nameHonorific: resolveCvNameHonorific({
          academicTitle: nextTitle,
          hasPhd: prev.hasPhd,
          locale: "ar",
        }),
        phone: payload.phone || null,
        employeeNumber: payload.employeeNumber || null,
        appointmentYear: payload.appointmentYear
          ? parseInt(payload.appointmentYear, 10)
          : null,
      },
    }));
    setEditingBasicField(null);
    router.refresh();
  };

  const startEditingAcademic = () => {
    setAcademicError(null);
    const depts = catalog.departmentsByEntity[profile.user.entity ?? ""] ?? [];
    const noDepts = depts.length === 0;
    setAcademicForm({
      entity: profile.user.entity ?? "",
      department: noDepts ? "لا توجد أقسام" : (profile.user.department ?? ""),
      generalSpecialization: profile.user.generalSpecialization ?? "",
      specificSpecialization: profile.user.specificSpecialization ?? "",
    });
    setIsEditingAcademic(true);
  };

  const cancelEditingAcademic = () => {
    setIsEditingAcademic(false);
    setAcademicError(null);
  };

  const saveAcademic = async () => {
    setAcademicError(null);
    setAcademicSaving(true);
    const result = await updateAcademicAffiliation(academicForm);
    setAcademicSaving(false);
    if (result.error) {
      setAcademicError(result.error);
      return;
    }
    setProfile((prev) => ({
      ...prev,
      user: {
        ...prev.user,
        entity: academicForm.entity || null,
        department:
          academicForm.department && academicForm.department !== "لا توجد أقسام"
            ? academicForm.department
            : null,
        generalSpecialization: academicForm.generalSpecialization || null,
        specificSpecialization: academicForm.specificSpecialization || null,
      },
    }));
    setIsEditingAcademic(false);
  };

  const academicDepts = catalog.departmentsByEntity[academicForm.entity] ?? [];
  const academicHasNoDepts = academicDepts.length === 0;

  const isProfileComplete = completionPercent === 100;

  const labelClass = "text-xs font-medium text-slate-500";
  const readonlyInputClass =
    "h-9 md:h-10 text-sm md:text-sm bg-slate-50 border-slate-200 text-slate-800 w-full min-w-0";
  const editInputClass = "h-9 md:h-10 text-sm w-full min-w-0";
  const cardClass =
    "border-slate-200/80 bg-white shadow-sm rounded-xl gap-0 overflow-hidden";
  const sectionHeaderClass =
    "flex flex-row items-center justify-between gap-2 md:gap-3 space-y-0 border-b border-slate-100 pb-2.5 md:pb-3";

  return (
    <div className="w-full space-y-3 md:space-y-5 min-w-0">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* هوية الباحث */}
      <div ref={avatarSectionRef} id="profile-avatar" className="scroll-mt-20">
      <Card className={`${cardClass} bg-gradient-to-b from-blue-50/70 via-white to-white md:bg-white md:bg-none`}>
        <CardContent className="p-3 md:p-5">
          {avatarMissing ? (
            <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50/90 px-3 py-2.5 text-sm leading-relaxed text-amber-950">
              <p className="font-semibold text-amber-900">
                نرجو رفع الصورة الشخصية
              </p>
              <p className="mt-1 text-xs text-amber-800/90 sm:text-sm">
                الصورة الشخصية مطلوبة لإكمال الملف الأكاديمي. يُرجى اختيار صورة
                واضحة بصيغة JPG أو PNG أو WebP، على أن يكون حجمها{" "}
                <span className="font-bold">أقل من 1 ميجابايت</span>. اضغط على
                دائرة الصورة ثم اختر «رفع صورة».
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="mt-2 h-8 border-amber-300 bg-white text-amber-900 hover:bg-amber-100"
                onClick={openFileInput}
                disabled={uploading}
              >
                <ImagePlus className="ml-1 h-3.5 w-3.5" />
                رفع الصورة الآن
              </Button>
            </div>
          ) : null}
          {/* موبايل */}
          <div className="md:hidden space-y-3">
            <div className="flex items-start gap-3">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className={`relative flex-shrink-0 rounded-full overflow-hidden shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2 ${
                      avatarMissing
                        ? "ring-2 ring-amber-400 focus:ring-amber-400"
                        : "ring-2 ring-white focus:ring-blue-400"
                    }`}
                    aria-label="الصورة الشخصية - رفع أو تغيير"
                  >
                    {avatarUrl ? (
                      <div className="h-[4.5rem] w-[4.5rem] rounded-full overflow-hidden">
                        <Image
                          src={avatarUrl}
                          alt={displayName}
                          width={72}
                          height={72}
                          className="h-full w-full object-cover"
                          unoptimized={avatarUrl.startsWith("/avatars/") || avatarUrl.startsWith("/api/avatar/")}
                        />
                      </div>
                    ) : (
                      <div className="h-[4.5rem] w-[4.5rem] rounded-full bg-blue-100 flex items-center justify-center">
                        <span className="text-xl font-bold text-blue-700">{initials}</span>
                      </div>
                    )}
                    {uploading && (
                      <span className="absolute inset-0 rounded-full bg-black/40 flex items-center justify-center text-white text-xs">
                        ...
                      </span>
                    )}
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-[180px]">
                  <DropdownMenuItem onClick={openFileInput} disabled={uploading}>
                    <ImagePlus className="h-4 w-4 ml-2" />
                    {avatarUrl ? "تغيير الصورة" : "رفع صورة"}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <div className="flex-1 min-w-0 space-y-1 pt-0.5">
                {nameHonorific ? (
                  <p className="text-xs font-bold leading-snug text-navy break-words">
                    {nameHonorific}
                  </p>
                ) : null}
                <h1 className="text-base font-bold text-slate-900 leading-snug break-words">
                  {displayName}
                </h1>
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {profile.user.department && (
                    <span className="inline-flex max-w-full truncate rounded-md bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">
                      {profile.user.department}
                    </span>
                  )}
                  {profile.user.entity && (
                    <span className="inline-flex max-w-full truncate rounded-md bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">
                      {profile.user.entity}
                    </span>
                  )}
                  <span className="inline-flex rounded-md bg-blue-50 px-1.5 py-0.5 text-xs text-blue-700 font-medium">
                    جامعة البصرة
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-4 overflow-hidden rounded-lg border border-slate-200 bg-white">
              <div
                className={`flex min-w-0 flex-col items-center justify-center gap-0.5 px-1 py-1.5 ${
                  isProfileComplete ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"
                }`}
              >
                <span className="text-[11px] font-bold tabular-nums leading-none">
                  {completionPercent}%
                </span>
                <span className="text-[10px] font-medium leading-none">
                  {isProfileComplete ? "مكتمل" : "قيد الإكمال"}
                </span>
              </div>
              {completionItems.map((item) => (
                <div
                  key={item.label}
                  className={`flex min-w-0 flex-col items-center justify-center gap-0.5 border-r border-slate-200 px-1 py-1.5 ${
                    item.completed ? "bg-emerald-50/70 text-emerald-800" : "bg-amber-50/80 text-amber-800"
                  }`}
                >
                  {item.completed ? (
                    <CheckCircle2 className="h-3 w-3" />
                  ) : (
                    <AlertCircle className="h-3 w-3" />
                  )}
                  <span className="max-w-full truncate text-[10px] font-medium leading-none">
                    {item.shortLabel}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* حاسوب */}
          <div className="hidden md:flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-4 flex-1 min-w-0">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className={`relative flex-shrink-0 rounded-full overflow-hidden focus:outline-none focus:ring-2 focus:ring-offset-2 ${
                      avatarMissing
                        ? "ring-2 ring-amber-400 focus:ring-amber-400"
                        : "ring-2 ring-slate-100 focus:ring-blue-400"
                    }`}
                    aria-label="الصورة الشخصية - رفع أو تغيير"
                  >
                    {avatarUrl ? (
                      <div className="h-[72px] w-[72px] rounded-full overflow-hidden">
                        <Image
                          src={avatarUrl}
                          alt={displayName}
                          width={72}
                          height={72}
                          className="h-full w-full object-cover"
                          unoptimized={avatarUrl.startsWith("/avatars/") || avatarUrl.startsWith("/api/avatar/")}
                        />
                      </div>
                    ) : (
                      <div className="h-[72px] w-[72px] rounded-full bg-blue-50 flex items-center justify-center">
                        <span className="text-xl font-semibold text-blue-700">{initials}</span>
                      </div>
                    )}
                    {uploading && (
                      <span className="absolute inset-0 rounded-full bg-black/40 flex items-center justify-center text-white text-xs">
                        ...
                      </span>
                    )}
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-[180px]">
                  <DropdownMenuItem onClick={openFileInput} disabled={uploading}>
                    <ImagePlus className="h-4 w-4 ml-2" />
                    {avatarUrl ? "تغيير الصورة" : "رفع صورة"}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <div className="flex-1 min-w-0 space-y-1">
                {nameHonorific ? (
                  <p className="text-sm font-bold leading-snug text-navy break-words">
                    {nameHonorific}
                  </p>
                ) : null}
                <h1 className="text-2xl font-bold text-slate-900 leading-tight break-words">
                  {displayName}
                </h1>
                <p className="text-sm text-slate-500 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                  {profile.user.department && <span>{profile.user.department}</span>}
                  {profile.user.department && profile.user.entity && (
                    <span className="text-slate-300">|</span>
                  )}
                  {profile.user.entity && <span>{profile.user.entity}</span>}
                  {(profile.user.department || profile.user.entity) && (
                    <span className="text-slate-300">|</span>
                  )}
                  <span>جامعة البصرة</span>
                </p>
              </div>
            </div>

          </div>
          <div className="mt-4 hidden md:grid grid-cols-4 overflow-hidden rounded-lg border border-slate-200">
            <div
              className={`flex min-w-0 flex-col items-center justify-center gap-0.5 px-2 py-2 ${
                isProfileComplete ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"
              }`}
            >
              <span className="text-sm font-bold tabular-nums leading-none">
                {completionPercent}%
              </span>
              <span className="text-[11px] font-medium leading-none">
                {isProfileComplete ? "مكتمل" : "قيد الإكمال"}
              </span>
            </div>
            {completionItems.map((item) => (
              <div
                key={item.label}
                title={item.label}
                className={`flex min-w-0 items-center justify-center gap-1.5 border-r border-slate-200 px-2 py-2 ${
                  item.completed ? "bg-emerald-50/70 text-emerald-800" : "bg-amber-50/80 text-amber-800"
                }`}
              >
                {item.completed ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                )}
                <span className="truncate text-xs font-medium leading-none">
                  {item.label}
                </span>
              </div>
            ))}
          </div>
          {avatarError && (
            <p className="text-sm text-red-600 mt-3">{avatarError}</p>
          )}
        </CardContent>
      </Card>
      </div>

      <div className="space-y-3 md:space-y-5 min-w-0">
          {/* المعلومات الأساسية */}
          <div ref={basicInfoCardRef} id="basic-info" className="scroll-mt-20">
          <Card className={cardClass}>
            <CardHeader className={`px-3 md:px-5 pt-3 md:pt-5 ${sectionHeaderClass}`}>
              <CardTitle className="text-sm md:text-base font-semibold text-slate-900 min-w-0">
                المعلومات الأساسية
              </CardTitle>
            </CardHeader>
            <CardContent className="px-3 md:px-5 py-3 md:py-4 space-y-3.5 md:space-y-5">
              {basicInfoError && (
                <p className="text-sm text-red-600">{basicInfoError}</p>
              )}
              {arabicNameIncomplete ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50/90 px-3 py-2.5 text-sm leading-relaxed text-amber-950">
                  <p className="font-semibold text-amber-900">
                    نرجو إكمال الاسم الثلاثي بالعربية
                  </p>
                  <p className="mt-1 text-xs text-amber-800/90 sm:text-sm">
                    {arabicNamePartCount === 0
                      ? "لم يُدخل الاسم الثلاثي بعد."
                      : arabicNamePartCount === 1
                        ? "المدخل الحالي يتكون من جزء واحد فقط."
                        : "المدخل الحالي يتكون من جزأين فقط."}{" "}
                    نرجو إدخال ثلاثة أسماء على الأقل لضمان اكتمال السجلات
                    الأكاديمية.
                  </p>
                  {editingBasicField !== "fullNameAr" ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="mt-2 h-8 border-amber-300 bg-white text-amber-900 hover:bg-amber-100"
                      onClick={() => startEditingBasicField("fullNameAr")}
                      disabled={editingBasicField !== null}
                    >
                      تعديل الاسم الآن
                    </Button>
                  ) : null}
                </div>
              ) : null}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-2.5 md:gap-x-4 gap-y-2.5 md:gap-y-3.5">
                <div className="space-y-1 md:space-y-1.5 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <Label className={labelClass}>الاسم الثلاثي (عربي)</Label>
                    {editingBasicField === "fullNameAr" ? (
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          size="sm"
                          className="h-7 px-2 text-xs"
                          onClick={saveBasicInfo}
                          disabled={basicInfoSaving}
                        >
                          <Save className="h-3.5 w-3.5 ml-1" />
                          {basicInfoSaving ? "..." : "حفظ"}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs"
                          onClick={cancelEditingBasicInfo}
                          disabled={basicInfoSaving}
                        >
                          إلغاء
                        </Button>
                      </div>
                    ) : (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs text-slate-600"
                        onClick={() => startEditingBasicField("fullNameAr")}
                        disabled={editingBasicField !== null}
                      >
                        <Edit className="h-3.5 w-3.5 ml-1" />
                        تعديل
                      </Button>
                    )}
                  </div>
                  <Input
                    value={
                      editingBasicField === "fullNameAr"
                        ? basicInfoForm.fullNameAr
                        : (profile.user.fullNameAr ?? displayName)
                    }
                    readOnly={editingBasicField !== "fullNameAr"}
                    onChange={(e) =>
                      editingBasicField === "fullNameAr" &&
                      setBasicInfoForm((f) => ({
                        ...f,
                        fullNameAr: e.target.value,
                      }))
                    }
                    className={
                      editingBasicField === "fullNameAr"
                        ? `${editInputClass}${
                            arabicNameIncomplete
                              ? " border-amber-300 focus-visible:ring-amber-200"
                              : ""
                          }`
                        : `${readonlyInputClass}${
                            arabicNameIncomplete ? " border-amber-200" : ""
                          }`
                    }
                    placeholder="الاسم الثلاثي بالعربية"
                    aria-invalid={arabicNameIncomplete}
                  />
                  {editingBasicField === "fullNameAr" && arabicNameIncomplete ? (
                    <p className="text-xs text-amber-700">
                      أدخل ثلاثة أسماء مفصولة بمسافات.
                    </p>
                  ) : null}
                </div>
                <div className="space-y-1 md:space-y-1.5 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <Label className={labelClass}>الاسم الثلاثي (إنجليزي)</Label>
                    {editingBasicField === "fullNameEn" ? (
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          size="sm"
                          className="h-7 px-2 text-xs"
                          onClick={saveBasicInfo}
                          disabled={basicInfoSaving}
                        >
                          <Save className="h-3.5 w-3.5 ml-1" />
                          {basicInfoSaving ? "..." : "حفظ"}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs"
                          onClick={cancelEditingBasicInfo}
                          disabled={basicInfoSaving}
                        >
                          إلغاء
                        </Button>
                      </div>
                    ) : (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs text-slate-600"
                        onClick={() => startEditingBasicField("fullNameEn")}
                        disabled={editingBasicField !== null}
                      >
                        <Edit className="h-3.5 w-3.5 ml-1" />
                        تعديل
                      </Button>
                    )}
                  </div>
                  <Input
                    value={
                      editingBasicField === "fullNameEn"
                        ? basicInfoForm.fullNameEn
                        : (profile.user.fullNameEn ?? "")
                    }
                    readOnly={editingBasicField !== "fullNameEn"}
                    onChange={(e) =>
                      editingBasicField === "fullNameEn" &&
                      setBasicInfoForm((f) => ({
                        ...f,
                        fullNameEn: e.target.value,
                      }))
                    }
                    className={
                      editingBasicField === "fullNameEn" ? editInputClass : readonlyInputClass
                    }
                    placeholder="Full name in English"
                    dir="ltr"
                  />
                </div>
                <div className="space-y-1 md:space-y-1.5 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <Label className={labelClass}>اللقب العلمي</Label>
                    {editingBasicField === "academicTitle" ? (
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          size="sm"
                          className="h-7 px-2 text-xs"
                          onClick={saveBasicInfo}
                          disabled={basicInfoSaving}
                        >
                          <Save className="h-3.5 w-3.5 ml-1" />
                          {basicInfoSaving ? "..." : "حفظ"}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs"
                          onClick={cancelEditingBasicInfo}
                          disabled={basicInfoSaving}
                        >
                          إلغاء
                        </Button>
                      </div>
                    ) : (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs text-slate-600"
                        onClick={() => startEditingBasicField("academicTitle")}
                        disabled={editingBasicField !== null}
                      >
                        <Edit className="h-3.5 w-3.5 ml-1" />
                        تعديل
                      </Button>
                    )}
                  </div>
                  {editingBasicField === "academicTitle" ? (
                    <Select
                      value={basicInfoForm.academicTitle || ""}
                      onValueChange={(value) =>
                        setBasicInfoForm((f) => ({ ...f, academicTitle: value }))
                      }
                    >
                      <SelectTrigger className={editInputClass}>
                        <SelectValue placeholder="اختر اللقب العلمي" />
                      </SelectTrigger>
                      <SelectContent>
                        {ACADEMIC_TITLES.map((title) => (
                          <SelectItem key={title} value={title}>
                            {title}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Input
                      value={profile.user.academicTitle ?? ""}
                      readOnly
                      className={readonlyInputClass}
                    />
                  )}
                </div>
                <div className="space-y-1 md:space-y-1.5 min-w-0">
                  <Label className={labelClass}>البريد الجامعي</Label>
                  <Input
                    value={profile.user.email}
                    readOnly
                    title={profile.user.email}
                    className={`${readonlyInputClass} text-xs md:text-sm tracking-tight overflow-x-auto`}
                    dir="ltr"
                  />
                </div>

                {/* موبايل: الهاتف ثم الجنس + الميلاد بنفس السطر. حاسوب: 3 أعمدة كما كانت */}
                <div className="sm:col-span-2 space-y-2.5 sm:space-y-0 sm:grid sm:grid-cols-3 sm:gap-x-4 sm:gap-y-3.5">
                  <div className="space-y-1 md:space-y-1.5 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <Label className={labelClass}>رقم الهاتف</Label>
                      {editingBasicField === "phone" ? (
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={saveBasicInfo}
                            disabled={basicInfoSaving}
                          >
                            <Save className="h-3.5 w-3.5 ml-1" />
                            {basicInfoSaving ? "..." : "حفظ"}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={cancelEditingBasicInfo}
                            disabled={basicInfoSaving}
                          >
                            إلغاء
                          </Button>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs text-slate-600"
                          onClick={() => startEditingBasicField("phone")}
                          disabled={editingBasicField !== null}
                        >
                          <Edit className="h-3.5 w-3.5 ml-1" />
                          تعديل
                        </Button>
                      )}
                    </div>
                    <Input
                      value={
                        editingBasicField === "phone"
                          ? basicInfoForm.phone
                          : (profile.user.phone ?? "")
                      }
                      readOnly={editingBasicField !== "phone"}
                      onChange={(e) =>
                        editingBasicField === "phone" &&
                        setBasicInfoForm((f) => ({ ...f, phone: e.target.value }))
                      }
                      className={
                        editingBasicField === "phone" ? editInputClass : readonlyInputClass
                      }
                      dir="ltr"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 sm:contents">
                    <div className="space-y-1 md:space-y-1.5 min-w-0">
                      <Label className={labelClass}>الجنس</Label>
                      <Input
                        value={profile.cvPersonal.gender ?? ""}
                        readOnly
                        className={readonlyInputClass}
                        placeholder="من السيرة الذاتية"
                      />
                    </div>
                    <div className="space-y-1 md:space-y-1.5 min-w-0">
                      <Label className={labelClass}>تاريخ الميلاد</Label>
                      <Input
                        value={
                          profile.cvPersonal.dateOfBirth
                            ? new Date(profile.cvPersonal.dateOfBirth).toISOString().slice(0, 10)
                            : ""
                        }
                        readOnly
                        className={readonlyInputClass}
                        placeholder="من السيرة الذاتية"
                        dir="ltr"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-3 md:pt-4 space-y-2 md:space-y-3">
                <p className="text-xs font-semibold text-slate-500 tracking-wide">
                  المعلومات الإدارية
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-2.5 md:gap-x-4 gap-y-3 md:gap-y-3.5">
                  <div className="space-y-1 md:space-y-1.5 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <Label className={labelClass}>سنة التعيين</Label>
                      {editingBasicField === "appointmentYear" ? (
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={saveBasicInfo}
                            disabled={basicInfoSaving}
                          >
                            <Save className="h-3.5 w-3.5 ml-1" />
                            {basicInfoSaving ? "..." : "حفظ"}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={cancelEditingBasicInfo}
                            disabled={basicInfoSaving}
                          >
                            إلغاء
                          </Button>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs text-slate-600"
                          onClick={() => startEditingBasicField("appointmentYear")}
                          disabled={editingBasicField !== null}
                        >
                          <Edit className="h-3.5 w-3.5 ml-1" />
                          تعديل
                        </Button>
                      )}
                    </div>
                    <Input
                      value={
                        editingBasicField === "appointmentYear"
                          ? basicInfoForm.appointmentYear
                          : (profile.user.appointmentYear?.toString() ?? "")
                      }
                      readOnly={editingBasicField !== "appointmentYear"}
                      onChange={(e) =>
                        editingBasicField === "appointmentYear" &&
                        setBasicInfoForm((f) => ({ ...f, appointmentYear: e.target.value }))
                      }
                      placeholder="مثال: 2020"
                      className={
                        editingBasicField === "appointmentYear"
                          ? editInputClass
                          : readonlyInputClass
                      }
                      dir="ltr"
                    />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
          </div>

          {/* الانتماء الأكاديمي */}
          <Card className={cardClass}>
            <CardHeader className={`px-3 md:px-5 pt-3 md:pt-5 ${sectionHeaderClass}`}>
              <CardTitle className="text-sm md:text-base font-semibold text-slate-900 min-w-0">
                الانتماء الأكاديمي
              </CardTitle>
              {!isEditingAcademic ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 shrink-0 border-slate-200 text-slate-700 px-2.5 md:px-3 text-xs"
                  onClick={startEditingAcademic}
                >
                  <Edit className="h-3.5 w-3.5 ml-1 md:ml-1.5" />
                  <span className="md:hidden">{isAcademicComplete ? "تحديث" : "إكمال"}</span>
                  <span className="hidden md:inline">
                    {isAcademicComplete ? "تحديث البيانات" : "إكمال البيانات"}
                  </span>
                </Button>
              ) : (
                <div className="flex items-center gap-1.5 md:gap-2 shrink-0">
                  <Button
                    size="sm"
                    className="h-8 px-2.5 md:px-3 text-xs"
                    onClick={saveAcademic}
                    disabled={academicSaving}
                  >
                    <Save className="h-3.5 w-3.5 ml-1" />
                    {academicSaving ? "..." : "حفظ"}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 px-2.5 md:px-3 text-xs"
                    onClick={cancelEditingAcademic}
                    disabled={academicSaving}
                  >
                    <X className="h-3.5 w-3.5 ml-1" />
                    إلغاء
                  </Button>
                </div>
              )}
            </CardHeader>
            <CardContent className="px-3 md:px-5 py-3 md:py-4">
              {academicError && (
                <p className="text-sm text-red-600 mb-3">{academicError}</p>
              )}

              {/* موبايل: مجموعات أوضح. حاسوب من sm: شبكة عمودين كما كانت */}
              <div className="space-y-2.5 sm:space-y-0 sm:grid sm:grid-cols-2 sm:gap-x-4 sm:gap-y-3.5">
                {/* الجامعة + الكلية بنفس السطر على الموبايل */}
                <div className="grid grid-cols-2 gap-2.5 sm:contents rounded-xl sm:rounded-none border border-slate-200/80 sm:border-0 bg-slate-50/60 sm:bg-transparent p-2.5 sm:p-0">
                  <div className="space-y-1 md:space-y-1.5 min-w-0">
                    <Label className={`${labelClass} flex items-center gap-1`}>
                      <Building2 className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                      الجامعة
                    </Label>
                    <Input value="جامعة البصرة" readOnly className={readonlyInputClass} />
                  </div>
                  <div className="space-y-1 md:space-y-1.5 min-w-0">
                    <Label className={`${labelClass} flex items-center gap-1`}>
                      <Building2 className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                      <span className="sm:hidden">الكلية</span>
                      <span className="hidden sm:inline">الكلية / التشكيل</span>
                    </Label>
                    {isEditingAcademic ? (
                      <Select
                        value={academicForm.entity || ""}
                        onValueChange={(value) => {
                          const depts = catalog.departmentsByEntity[value] ?? [];
                          const noDepts = depts.length === 0;
                          setAcademicForm((f) => ({
                            ...f,
                            entity: value,
                            department: noDepts ? "لا توجد أقسام" : "",
                          }));
                        }}
                      >
                        <SelectTrigger className={editInputClass}>
                          <SelectValue placeholder="اختر الكلية/التشكيل" />
                        </SelectTrigger>
                        <SelectContent>
                          {catalog.names.map((entity) => (
                            <SelectItem key={entity} value={entity}>
                              {entity}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input
                        value={profile.user.entity || ""}
                        readOnly
                        className={readonlyInputClass}
                      />
                    )}
                  </div>
                </div>

                {/* القسم بعرض كامل على الموبايل */}
                <div className="rounded-xl sm:rounded-none border border-slate-200/80 sm:border-0 bg-slate-50/60 sm:bg-transparent p-2.5 sm:p-0 space-y-1 md:space-y-1.5 min-w-0">
                  <Label className={`${labelClass} flex items-center gap-1`}>
                    <Building2 className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                    القسم
                  </Label>
                  {isEditingAcademic ? (
                    academicHasNoDepts ? (
                      <Input
                        value="لا توجد أقسام"
                        readOnly
                        className={readonlyInputClass}
                      />
                    ) : (
                      <Select
                        value={academicForm.department || ""}
                        onValueChange={(value) =>
                          setAcademicForm((f) => ({ ...f, department: value }))
                        }
                      >
                        <SelectTrigger className={editInputClass}>
                          <SelectValue placeholder="اختر القسم" />
                        </SelectTrigger>
                        <SelectContent>
                          {academicDepts.map((dept) => (
                            <SelectItem key={dept} value={dept}>
                              {dept}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )
                  ) : (
                    <Input
                      value={profile.user.department || ""}
                      readOnly
                      className={readonlyInputClass}
                    />
                  )}
                </div>

                {/* التخصص العام — عمود مستقل على الحاسوب */}
                <div className="hidden sm:block space-y-1.5 min-w-0">
                  <Label className={labelClass}>التخصص العام</Label>
                  <Input
                    value={
                      isEditingAcademic
                        ? academicForm.generalSpecialization
                        : (profile.user.generalSpecialization ?? "")
                    }
                    readOnly={!isEditingAcademic}
                    onChange={(e) =>
                      isEditingAcademic &&
                      setAcademicForm((f) => ({
                        ...f,
                        generalSpecialization: e.target.value,
                      }))
                    }
                    placeholder="يتم ملؤه من التدريسي"
                    className={isEditingAcademic ? editInputClass : readonlyInputClass}
                  />
                </div>

                {/* الموبايل: التخصص العام + الدقيق معاً */}
                <div className="sm:hidden rounded-xl border border-slate-200/80 bg-slate-50/60 p-2.5 space-y-2.5">
                  <div className="space-y-1 min-w-0">
                    <Label className={labelClass}>التخصص العام</Label>
                    <Input
                      value={
                        isEditingAcademic
                          ? academicForm.generalSpecialization
                          : (profile.user.generalSpecialization ?? "")
                      }
                      readOnly={!isEditingAcademic}
                      onChange={(e) =>
                        isEditingAcademic &&
                        setAcademicForm((f) => ({
                          ...f,
                          generalSpecialization: e.target.value,
                        }))
                      }
                      placeholder="يتم ملؤه من التدريسي"
                      className={isEditingAcademic ? editInputClass : readonlyInputClass}
                    />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <Label className={labelClass}>التخصص الدقيق</Label>
                    <Input
                      value={
                        isEditingAcademic
                          ? academicForm.specificSpecialization
                          : (profile.user.specificSpecialization ?? "")
                      }
                      readOnly={!isEditingAcademic}
                      onChange={(e) =>
                        isEditingAcademic &&
                        setAcademicForm((f) => ({
                          ...f,
                          specificSpecialization: e.target.value,
                        }))
                      }
                      placeholder="يتم ملؤه من التدريسي"
                      className={isEditingAcademic ? editInputClass : readonlyInputClass}
                    />
                  </div>
                </div>

                {/* التخصص الدقيق — حاسوب فقط (صف كامل) */}
                <div className="hidden sm:block sm:col-span-2 space-y-1.5 min-w-0">
                  <Label className={labelClass}>التخصص الدقيق</Label>
                  <Input
                    value={
                      isEditingAcademic
                        ? academicForm.specificSpecialization
                        : (profile.user.specificSpecialization ?? "")
                    }
                    readOnly={!isEditingAcademic}
                    onChange={(e) =>
                      isEditingAcademic &&
                      setAcademicForm((f) => ({
                        ...f,
                        specificSpecialization: e.target.value,
                      }))
                    }
                    placeholder="يتم ملؤه من التدريسي"
                    className={isEditingAcademic ? editInputClass : readonlyInputClass}
                  />
                </div>
              </div>
            </CardContent>
          </Card>
      </div>
    </div>
  );
}
