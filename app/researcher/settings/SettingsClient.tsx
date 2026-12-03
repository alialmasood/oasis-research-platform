"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  FileText,
  Globe,
  Lock,
  Save,
  Share2,
  ShieldAlert,
} from "lucide-react";
import {
  ACADEMIC_SECTION_KEYS,
  SECTION_GROUPS,
  SECTION_LABELS,
  parseSections,
  type AcademicSectionKey,
  type SectionsRecord,
} from "@/lib/cv/visibilityPolicy";
import { saveVisibilitySettings, type VisibilitySettingsDTO } from "./actions";

type Notice = { type: "success" | "error"; text: string } | null;

type FormState = {
  cvPublicEnabled: boolean;
  sections: SectionsRecord;
  showAvatar: boolean;
  showInstitutionalEmail: boolean;
  phoneConsent: boolean;
  dateOfBirthConsent: boolean;
};

const cardClass = "border-slate-200/80 bg-white shadow-sm rounded-xl gap-0 overflow-hidden";
const sectionHeaderClass =
  "flex flex-row items-center justify-between gap-2 md:gap-3 space-y-0 border-b border-slate-100 pb-2.5 md:pb-3";
const titleClass = "text-sm md:text-base font-bold text-[#1e3a5f]";

function toFormState(data: VisibilitySettingsDTO): FormState {
  return {
    cvPublicEnabled: data.cvPublicEnabled === true,
    sections: parseSections(data.sections),
    showAvatar: data.showAvatar !== false,
    showInstitutionalEmail: data.showInstitutionalEmail !== false,
    phoneConsent: data.phoneConsent === true,
    dateOfBirthConsent: data.dateOfBirthConsent === true,
  };
}

/** مفتاح تبديل (Switch) — لا يوجد مكوّن جاهز ضمن components/ui */
function ToggleSwitch({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange?: (next: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange?.(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 ${
        checked ? "bg-[#1e3a5f] border-[#1e3a5f]" : "bg-slate-200 border-slate-300"
      } ${disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}
    >
      <span
        className="pointer-events-none absolute h-4 w-4 rounded-full bg-white shadow transition-all"
        style={{ top: 3, insetInlineStart: checked ? 22 : 3 }}
      />
    </button>
  );
}

function SwitchRow({
  title,
  description,
  checked,
  onChange,
  disabled,
  trailing,
}: {
  title: string;
  description?: string;
  checked: boolean;
  onChange?: (next: boolean) => void;
  disabled?: boolean;
  trailing?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2.5">
      <div className="min-w-0 space-y-0.5">
        <p className="text-sm font-medium text-slate-800">{title}</p>
        {description && <p className="text-xs text-slate-500 leading-relaxed">{description}</p>}
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {trailing}
        <ToggleSwitch checked={checked} onChange={onChange} disabled={disabled} label={title} />
      </div>
    </div>
  );
}

function LinkRow({
  label,
  url,
  disabled,
  copied,
  onCopy,
}: {
  label: string;
  url: string;
  disabled: boolean;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium text-slate-600">{label}</p>
      <div className="flex items-center gap-2">
        <Input
          readOnly
          dir="ltr"
          value={url}
          className="h-9 text-xs bg-slate-50 border-slate-200 text-slate-800 min-w-0"
          onFocus={(e) => e.currentTarget.select()}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-9 shrink-0 gap-1"
          disabled={disabled}
          onClick={onCopy}
        >
          {copied ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
          {copied ? "تم النسخ" : "نسخ"}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-9 shrink-0"
          disabled={disabled}
          onClick={() => window.open(url, "_blank", "noopener,noreferrer")}
          aria-label="فتح الرابط في تبويب جديد"
        >
          <ExternalLink className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

export function SettingsClient({ initialData }: { initialData: VisibilitySettingsDTO }) {
  const [saved, setSaved] = useState<VisibilitySettingsDTO>(initialData);
  const [form, setForm] = useState<FormState>(() => toFormState(initialData));
  const [notice, setNotice] = useState<Notice>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const slug = saved.profileSlug;

  const links = useMemo(() => {
    if (!slug || !origin) return null;
    return {
      cvAr: `${origin}/cv/${slug}`,
      cvEn: `${origin}/cv/${slug}/en`,
      docAr: `${origin}/cv/${slug}/document`,
      docEn: `${origin}/cv/${slug}/document/en`,
    };
  }, [origin, slug]);

  const isDirty = useMemo(() => {
    const base = toFormState(saved);
    if (
      base.cvPublicEnabled !== form.cvPublicEnabled ||
      base.showAvatar !== form.showAvatar ||
      base.showInstitutionalEmail !== form.showInstitutionalEmail ||
      base.phoneConsent !== form.phoneConsent ||
      base.dateOfBirthConsent !== form.dateOfBirthConsent
    ) {
      return true;
    }
    return ACADEMIC_SECTION_KEYS.some((k) => base.sections[k] !== form.sections[k]);
  }, [saved, form]);

  const enabledCount = ACADEMIC_SECTION_KEYS.filter((k) => form.sections[k]).length;
  const publicLive = saved.cvPublicEnabled && !!slug;
  // الروابط تعمل فقط عند التفعيل المحفوظ
  const linksDisabled = !publicLive || !links;

  const setSection = useCallback((key: AcademicSectionKey, value: boolean) => {
    setNotice(null);
    setForm((prev) => ({ ...prev, sections: { ...prev.sections, [key]: value } }));
  }, []);

  const setAllSections = useCallback((value: boolean) => {
    setNotice(null);
    setForm((prev) => {
      const next = { ...prev.sections };
      for (const k of ACADEMIC_SECTION_KEYS) next[k] = value;
      return { ...prev, sections: next };
    });
  }, []);

  const copy = useCallback(async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 2000);
    } catch {
      setNotice({ type: "error", text: "تعذّر النسخ تلقائياً، انسخ الرابط يدوياً." });
    }
  }, []);

  const share = useCallback(async () => {
    if (!links) return;
    const url = links.cvAr;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "السيرة الذاتية الأكاديمية", url });
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    await copy("share", url);
  }, [links, copy]);

  const handleSave = () => {
    setNotice(null);
    startTransition(async () => {
      const result = await saveVisibilitySettings({
        cvPublicEnabled: form.cvPublicEnabled,
        sections: form.sections,
        showAvatar: form.showAvatar,
        showInstitutionalEmail: form.showInstitutionalEmail,
        phoneConsent: form.phoneConsent,
        dateOfBirthConsent: form.dateOfBirthConsent,
      });
      if (!result.success) {
        setNotice({ type: "error", text: result.error });
        return;
      }
      setSaved(result.data);
      setForm(toFormState(result.data));
      setNotice({ type: "success", text: "تم حفظ إعدادات الظهور بنجاح." });
    });
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-3 md:space-y-5 min-w-0" dir="rtl">
      <div className="space-y-1">
        <h1 className="text-lg md:text-xl font-bold text-[#1e3a5f]">إعدادات الظهور الأكاديمي</h1>
        <p className="text-xs md:text-sm text-slate-500">
          تحكّم بما يظهر في صفحتك العامة وسيرتك الأكاديمية المنشورة.
        </p>
      </div>

      {notice && (
        <div
          role="status"
          className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm ${
            notice.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {notice.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* المفتاح الرئيسي */}
      <Card className={cardClass}>
        <CardHeader className={sectionHeaderClass}>
          <CardTitle className={`${titleClass} flex items-center gap-2`}>
            <Globe className="h-4 w-4" />
            النشر العام
          </CardTitle>
          <Badge
            className={`h-7 px-2.5 text-[11px] font-medium border flex items-center gap-1 ${
              publicLive
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-slate-100 text-slate-600 border-slate-200"
            }`}
          >
            {publicLive ? <CheckCircle2 className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
            {publicLive ? "منشور" : "غير منشور"}
          </Badge>
        </CardHeader>
        <CardContent className="p-3 md:p-5 space-y-3">
          <SwitchRow
            title="إتاحة صفحتي الأكاديمية للعامة"
            description="عند الإيقاف لا يمكن لأي زائر الوصول إلى صفحتك أو سيرتك العامة."
            checked={form.cvPublicEnabled}
            onChange={(v) => {
              setNotice(null);
              setForm((p) => ({ ...p, cvPublicEnabled: v }));
            }}
          />
          <p className="text-xs text-slate-500 leading-relaxed">
            ملاحظة: إيقاف النشر العام لا يحذف اختياراتك للأقسام؛ تبقى محفوظة وتُطبَّق عند إعادة التفعيل.
          </p>
          {form.cvPublicEnabled !== saved.cvPublicEnabled && (
            <p className="text-xs text-amber-700">التغيير على النشر العام لن يُطبَّق قبل الضغط على «حفظ».</p>
          )}
        </CardContent>
      </Card>

      {/* الروابط */}
      <Card className={cardClass}>
        <CardHeader className={sectionHeaderClass}>
          <CardTitle className={`${titleClass} flex items-center gap-2`}>
            <FileText className="h-4 w-4" />
            الروابط العامة
          </CardTitle>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1"
              disabled={linksDisabled}
              onClick={() => {
                if (links?.cvAr) window.location.assign(links.cvAr);
              }}
            >
              <Eye className="h-4 w-4" />
              معاينة
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1"
              disabled={linksDisabled}
              onClick={share}
            >
              <Share2 className="h-4 w-4" />
              مشاركة
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-3 md:p-5 space-y-3">
          {linksDisabled && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              {!slug
                ? "سيتم إنشاء رابطك العام عند تفعيل النشر وحفظ الإعدادات."
                : "الروابط غير متاحة للعامة حالياً. فعّل النشر العام واحفظ الإعدادات."}
            </p>
          )}
          <div className="grid gap-3 md:grid-cols-2">
            <LinkRow
              label="الصفحة العامة (عربي)"
              url={links?.cvAr ?? "—"}
              disabled={linksDisabled}
              copied={copiedKey === "cvAr"}
              onCopy={() => links && copy("cvAr", links.cvAr)}
            />
            <LinkRow
              label="الصفحة العامة (English)"
              url={links?.cvEn ?? "—"}
              disabled={linksDisabled}
              copied={copiedKey === "cvEn"}
              onCopy={() => links && copy("cvEn", links.cvEn)}
            />
            <LinkRow
              label="السيرة المطبوعة / المستند (عربي)"
              url={links?.docAr ?? "—"}
              disabled={linksDisabled}
              copied={copiedKey === "docAr"}
              onCopy={() => links && copy("docAr", links.docAr)}
            />
            <LinkRow
              label="السيرة المطبوعة / المستند (English)"
              url={links?.docEn ?? "—"}
              disabled={linksDisabled}
              copied={copiedKey === "docEn"}
              onCopy={() => links && copy("docEn", links.docEn)}
            />
          </div>
          {copiedKey === "share" && (
            <p className="text-xs text-emerald-700">تم نسخ رابط الصفحة العامة للمشاركة.</p>
          )}
        </CardContent>
      </Card>

      {/* الأقسام */}
      <Card className={cardClass}>
        <CardHeader className={sectionHeaderClass}>
          <CardTitle className={titleClass}>
            الأقسام الظاهرة
            <span className="mr-2 text-xs font-normal text-slate-500">
              ({enabledCount} من {ACADEMIC_SECTION_KEYS.length})
            </span>
          </CardTitle>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8"
              onClick={() => setAllSections(true)}
            >
              تفعيل كل الأقسام
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8"
              onClick={() => setAllSections(false)}
            >
              إيقاف الكل
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-3 md:p-5 space-y-5">
          <p className="text-xs text-slate-500">
            «تفعيل كل الأقسام» و«إيقاف الكل» يؤثران على الأقسام فقط، ولا يغيّران الصورة أو البريد أو الموافقات الشخصية.
          </p>
          {SECTION_GROUPS.map((group) => (
            <div key={group.id} className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-700">{group.ar}</h3>
              <div className="grid gap-2 md:grid-cols-2">
                {group.keys.map((key) => (
                  <SwitchRow
                    key={key}
                    title={SECTION_LABELS[key].ar}
                    checked={form.sections[key]}
                    onChange={(v) => setSection(key, v)}
                  />
                ))}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* بيانات التعريف */}
      <Card className={cardClass}>
        <CardHeader className={sectionHeaderClass}>
          <CardTitle className={titleClass}>بيانات التعريف والتواصل</CardTitle>
        </CardHeader>
        <CardContent className="p-3 md:p-5 space-y-3">
          <SwitchRow
            title="إظهار الصورة الشخصية"
            description="تظهر صورتك في الصفحة العامة والسيرة المنشورة."
            checked={form.showAvatar}
            onChange={(v) => {
              setNotice(null);
              setForm((p) => ({ ...p, showAvatar: v }));
            }}
          />
          <SwitchRow
            title="إظهار البريد المؤسسي"
            description={`البريد: ${saved.institutionalEmail}`}
            checked={form.showInstitutionalEmail}
            onChange={(v) => {
              setNotice(null);
              setForm((p) => ({ ...p, showInstitutionalEmail: v }));
            }}
          />

          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 space-y-3">
            <div className="flex items-start gap-2 text-amber-900">
              <ShieldAlert className="h-4 w-4 mt-0.5 shrink-0" />
              <div className="space-y-1">
                <p className="text-sm font-semibold">بيانات شخصية حساسة</p>
                <p className="text-xs leading-relaxed">
                  تفعيل أي خيار أدناه يجعل البيانات متاحة للعامة وقد تتم فهرستها أو نسخها من جهات خارجية.
                  الموافقة مستقلة ولا تُفعَّل تلقائياً مع الظهور العالمي أو «تفعيل كل الأقسام»، ويمكن سحبها في أي وقت.
                </p>
              </div>
            </div>
            <SwitchRow
              title="الموافقة على نشر رقم الهاتف"
              description="سيظهر رقم هاتفك في الملف الأكاديمي العام عند التفعيل."
              checked={form.phoneConsent}
              onChange={(v) => {
                setNotice(null);
                setForm((p) => ({ ...p, phoneConsent: v }));
              }}
            />
            <SwitchRow
              title="الموافقة على نشر تاريخ الميلاد"
              description="سيظهر تاريخ ميلادك في الملف الأكاديمي العام عند التفعيل."
              checked={form.dateOfBirthConsent}
              onChange={(v) => {
                setNotice(null);
                setForm((p) => ({ ...p, dateOfBirthConsent: v }));
              }}
            />
          </div>
        </CardContent>
      </Card>

      {/* تنبيهات الخصوصية */}
      <Card className={cardClass}>
        <CardContent className="p-3 md:p-5 space-y-2 text-xs md:text-sm text-slate-600 leading-relaxed">
          <p className="flex items-start gap-2">
            <Lock className="h-4 w-4 mt-0.5 shrink-0 text-[#1e3a5f]" />
            <span>كل ما تفعّله يصبح مرئياً لأي زائر دون تسجيل دخول، ويمكن لمحركات البحث فهرسته.</span>
          </p>
          <p className="flex items-start gap-2">
            <Lock className="h-4 w-4 mt-0.5 shrink-0 text-[#1e3a5f]" />
            <span>
              بعد إيقاف قسم أو إيقاف النشر العام قد يستغرق اختفاء النسخ المخزنة مؤقتاً في محركات البحث بعض الوقت.
            </span>
          </p>
          <p className="flex items-start gap-2">
            <Lock className="h-4 w-4 mt-0.5 shrink-0 text-[#1e3a5f]" />
            <span>لا تُنشر أي بيانات إدارية أو داخلية (كالتقييمات والنقاط) في الصفحة العامة.</span>
          </p>
        </CardContent>
      </Card>

      {/* الحفظ */}
      <div className="sticky bottom-2 z-10 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white/95 p-3 shadow-md backdrop-blur">
        <p className="text-xs text-slate-500" suppressHydrationWarning>
          {isDirty ? "لديك تغييرات غير محفوظة." : "لا توجد تغييرات غير محفوظة."}
        </p>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={isDirty ? undefined : "invisible pointer-events-none"}
            tabIndex={isDirty ? 0 : -1}
            aria-hidden={!isDirty}
            disabled={isPending || !isDirty}
            onClick={() => {
              setForm(toFormState(saved));
              setNotice(null);
            }}
          >
            تراجع
          </Button>
          <Button
            type="button"
            size="sm"
            className="gap-1 bg-[#1e3a5f] hover:bg-[#1e3a5f]/90 text-white"
            disabled={isPending || !isDirty}
            aria-disabled={isPending || !isDirty}
            onClick={handleSave}
          >
            <Save className="h-4 w-4" />
            {isPending ? "جارٍ الحفظ..." : "حفظ الإعدادات"}
          </Button>
        </div>
      </div>
    </div>
  );
}
