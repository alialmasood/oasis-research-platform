"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { FacultyAvatarMenu } from "./FacultyAvatarMenu";
import { FacultyDeleteButton } from "./FacultyDeleteButton";
import { FacultyNotifyButton } from "./FacultyNotifyButton";
import { FacultyPasswordButton } from "./FacultyPasswordButton";
import { FacultyPaginationBar } from "./FacultyPaginationBar";
import type { FacultyListFilters, FacultyMember, FacultyPagination } from "@/lib/admin/facultyTypes";

interface FacultyTableProps {
  faculty: FacultyMember[];
  rowOffset?: number;
  pagination?: FacultyPagination;
  filters?: FacultyListFilters;
  portalBase?: "/admin" | "/dean";
  readOnly?: boolean;
}

function PhoneField({
  label,
  children,
  wide = false,
}: {
  label: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={cn("rounded-lg bg-slate-50 px-2.5 py-2", wide && "col-span-2")}>
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <div className="mt-0.5 break-words text-xs leading-snug text-slate-800">{children}</div>
    </div>
  );
}

function FacultyPhoneList({
  faculty,
  rowOffset,
  portalBase = "/admin",
  readOnly = false,
}: {
  faculty: FacultyMember[];
  rowOffset: number;
  portalBase?: "/admin" | "/dean";
  readOnly?: boolean;
}) {
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    setOpenId(null);
  }, [rowOffset]);

  return (
    <ul className="divide-y divide-slate-100 sm:hidden">
      {faculty.map((member, index) => {
        const open = openId === member.id;
        return (
          <li key={member.id} className="bg-white">
            <div className="flex items-center gap-2 px-3 py-2">
              <FacultyAvatarMenu member={member} portalBase={portalBase} />
              <button
                type="button"
                className="min-w-0 flex-1 text-right"
                aria-expanded={open}
                onClick={() => setOpenId(open ? null : member.id)}
              >
                <span className="flex items-center gap-1">
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900">
                    {member.displayName}
                  </span>
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 shrink-0 text-slate-500 transition-transform",
                      open && "rotate-180"
                    )}
                  />
                </span>
                <span className="mt-0.5 block truncate text-xs text-slate-500">
                  {member.entity || "بدون تشكيل"}
                </span>
              </button>
              <CompletionBadge percent={member.profileCompletePercent} />
            </div>
            {open ? (
              <div className="grid grid-cols-2 gap-1.5 px-3 pb-3">
                {member.fullNameEn && member.fullNameAr ? (
                  <PhoneField label="الاسم بالإنجليزية" wide>
                    <span dir="ltr">{member.fullNameEn}</span>
                  </PhoneField>
                ) : null}
                <PhoneField label="اللقب العلمي" wide>
                  {member.academicTitle || "—"}
                </PhoneField>
                <PhoneField label="البريد الجامعي" wide>
                  <span dir="ltr">{member.email}</span>
                </PhoneField>
                <PhoneField label="التشكيل" wide>
                  {member.entity || "—"}
                </PhoneField>
                <PhoneField label="القسم" wide>
                  {member.department || "—"}
                </PhoneField>
                <PhoneField label="التخصص العام">{member.generalSpecialization || "—"}</PhoneField>
                <PhoneField label="التخصص الدقيق">{member.specificSpecialization || "—"}</PhoneField>
                <PhoneField label="أعلى شهادة">{member.highestDegree || "—"}</PhoneField>
                <PhoneField label="عدد الشهادات">
                  <span dir="ltr">{member.degreesCount}</span>
                </PhoneField>
                <PhoneField label="سنة التعيين">
                  <span dir="ltr">{member.appointmentYear ?? "—"}</span>
                </PhoneField>
                <PhoneField label="الجنس">{member.gender || "—"}</PhoneField>
                <div className="col-span-2 flex items-center justify-between gap-2 pt-1">
                  <span className="text-xs tabular-nums text-slate-500" dir="ltr">
                    {rowOffset + index + 1}
                  </span>
                  {!readOnly ? (
                  <span className="flex items-center gap-0.5">
                    <FacultyNotifyButton
                      memberId={member.id}
                      displayName={member.displayName}
                      sentCount={member.privateNoticeCount}
                    />
                    <FacultyPasswordButton memberId={member.id} displayName={member.displayName} />
                    <FacultyDeleteButton memberId={member.id} displayName={member.displayName} />
                  </span>
                  ) : null}
                </div>
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

function CompletionBadge({ percent }: { percent: number }) {
  const cls = "text-xs px-1.5 py-0 font-medium";
  if (percent === 100) {
    return (
      <Badge className={cn("bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-50", cls)}>
        مكتمل
      </Badge>
    );
  }
  if (percent >= 66) {
    return (
      <Badge className={cn("bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-50", cls)}>
        {percent}%
      </Badge>
    );
  }
  return (
    <Badge className={cn("bg-red-50 text-red-700 border-red-200 hover:bg-red-50", cls)}>
      {percent}%
    </Badge>
  );
}

export function FacultyTable({
  faculty,
  rowOffset = 0,
  pagination,
  filters,
  portalBase = "/admin",
  readOnly = false,
}: FacultyTableProps) {
  if (faculty.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 sm:p-12">
        لا يوجد تدريسيون مسجلون في النظام حالياً
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm sm:shadow-sm">
      <FacultyPhoneList faculty={faculty} rowOffset={rowOffset} portalBase={portalBase} readOnly={readOnly} />
      <div className="hidden overflow-x-auto sm:block">
        <Table className="w-full table-fixed text-xs">
          <colgroup>
            <col className="w-[36px]" />
            <col className="w-[170px]" />
            <col className="w-[88px]" />
            <col className="w-[175px]" />
            <col className="w-[130px]" />
            <col className="w-[105px]" />
            <col className="w-[105px]" />
            <col className="w-[105px]" />
            <col className="w-[82px]" />
            <col className="w-[52px]" />
            <col className="w-[64px]" />
            <col className="w-[52px]" />
            <col className="w-[78px]" />
            <col className="w-[152px]" />
          </colgroup>
          <TableHeader>
            <TableRow className="bg-navy hover:bg-navy border-0">
              <TableHead className="text-white font-semibold text-center px-1.5 py-2.5">#</TableHead>
              <TableHead className="text-white font-semibold text-right px-2 py-2.5">الاسم</TableHead>
              <TableHead className="text-white font-semibold text-right px-2 py-2.5 whitespace-nowrap">
                اللقب العلمي
              </TableHead>
              <TableHead className="text-white font-semibold text-right px-2 py-2.5">البريد الجامعي</TableHead>
              <TableHead className="text-white font-semibold text-right px-2 py-2.5">التشكيل</TableHead>
              <TableHead className="text-white font-semibold text-right px-2 py-2.5">القسم</TableHead>
              <TableHead className="text-white font-semibold text-right px-2 py-2.5">التخصص العام</TableHead>
              <TableHead className="text-white font-semibold text-right px-2 py-2.5">التخصص الدقيق</TableHead>
              <TableHead className="text-white font-semibold text-center px-1.5 py-2.5 whitespace-nowrap">
                أعلى شهادة
              </TableHead>
              <TableHead className="text-white font-semibold text-center px-1.5 py-2.5 whitespace-nowrap">
                الشهادات
              </TableHead>
              <TableHead className="text-white font-semibold text-center px-1.5 py-2.5 whitespace-nowrap">
                سنة التعيين
              </TableHead>
              <TableHead className="text-white font-semibold text-center px-1.5 py-2.5 whitespace-nowrap">
                الجنس
              </TableHead>
              <TableHead className="text-white font-semibold text-center px-1.5 py-2.5 whitespace-nowrap">
                اكتمال الملف
              </TableHead>
              <TableHead className="text-white font-semibold text-center px-1.5 py-2.5 whitespace-nowrap">
                إجراءات
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {faculty.map((member, index) => (
              <TableRow
                key={member.id}
                className={cn(
                  "border-b border-slate-100 transition-colors",
                  index % 2 === 0 ? "bg-white" : "bg-slate-50/60",
                  "hover:bg-blue-50/40"
                )}
              >
                <TableCell className="text-center text-slate-500 font-medium px-1.5 py-2">
                  {rowOffset + index + 1}
                </TableCell>
                <TableCell className="px-2 py-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <FacultyAvatarMenu member={member} portalBase={portalBase} />
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate text-xs leading-tight">
                        {member.displayName}
                      </p>
                      {member.fullNameEn && member.fullNameAr && (
                        <p className="text-xs text-slate-500 truncate leading-tight" dir="ltr">
                          {member.fullNameEn}
                        </p>
                      )}
                    </div>
                  </div>
                </TableCell>
                <TableCell className="text-right text-slate-700 px-2 py-2 whitespace-nowrap">
                  {member.academicTitle || "—"}
                </TableCell>
                <TableCell className="text-right px-2 py-2">
                  <span className="text-slate-700 font-mono truncate block" dir="ltr" title={member.email}>
                    {member.email}
                  </span>
                </TableCell>
                <TableCell className="text-right text-slate-700 px-2 py-2 truncate" title={member.entity ?? undefined}>
                  {member.entity || "—"}
                </TableCell>
                <TableCell className="text-right text-slate-700 px-2 py-2 truncate" title={member.department ?? undefined}>
                  {member.department || "—"}
                </TableCell>
                <TableCell className="text-right text-slate-700 px-2 py-2 truncate" title={member.generalSpecialization ?? undefined}>
                  {member.generalSpecialization || "—"}
                </TableCell>
                <TableCell className="text-right text-slate-700 px-2 py-2 truncate" title={member.specificSpecialization ?? undefined}>
                  {member.specificSpecialization || "—"}
                </TableCell>
                <TableCell className="text-center text-slate-700 px-1.5 py-2 whitespace-nowrap">
                  {member.highestDegree || "—"}
                </TableCell>
                <TableCell className="text-center font-semibold text-slate-800 px-1.5 py-2">
                  {member.degreesCount}
                </TableCell>
                <TableCell className="text-center text-slate-700 px-1.5 py-2">
                  {member.appointmentYear ?? "—"}
                </TableCell>
                <TableCell className="text-center text-slate-700 px-1.5 py-2">
                  {member.gender || "—"}
                </TableCell>
                <TableCell className="text-center px-1.5 py-2">
                  <CompletionBadge percent={member.profileCompletePercent} />
                </TableCell>
                <TableCell className="text-center px-1 py-2">
                  {!readOnly ? (
                  <span className="inline-flex items-center justify-center gap-0.5">
                    <FacultyNotifyButton
                      memberId={member.id}
                      displayName={member.displayName}
                      sentCount={member.privateNoticeCount}
                    />
                    <FacultyPasswordButton memberId={member.id} displayName={member.displayName} />
                    <FacultyDeleteButton memberId={member.id} displayName={member.displayName} />
                  </span>
                  ) : (
                    <span className="text-xs text-slate-400">عرض</span>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {pagination && filters ? (
        <FacultyPaginationBar pagination={pagination} filters={filters} portalBase={portalBase} />
      ) : (
        <div className="border-t border-slate-200 bg-slate-50/80 px-4 py-2.5 flex items-center justify-between text-xs text-slate-500">
          <span>جامعة البصرة — سجل أعضاء هيئة التدريس</span>
          <span>إجمالي السجلات: {faculty.length}</span>
        </div>
      )}
    </div>
  );
}
