"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  PieChart,
  Pie,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
} from "recharts";
import type { CvLocale } from "@/lib/cv/cvLocale";

export type ProfileMetricPoint = {
  key: string;
  label: string;
  value: number;
  color: string;
};

export type ProfileYearPoint = {
  year: string;
  count: number;
};

type Props = {
  locale: CvLocale;
  metrics: ProfileMetricPoint[];
  byYear: ProfileYearPoint[];
  totalActivities: number;
};

export function PublicProfileAnalytics({
  locale,
  metrics,
  byYear,
  totalActivities,
}: Props) {
  const isEn = locale === "en";
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const radarData = useMemo(
    () =>
      metrics.slice(0, 8).map((m) => ({
        subject: m.label.length > 12 ? `${m.label.slice(0, 11)}…` : m.label,
        full: m.label,
        value: m.value,
      })),
    [metrics]
  );

  const maxMetric = Math.max(1, ...metrics.map((m) => m.value));

  if (metrics.length === 0 && byYear.length === 0) return null;

  return (
    <section
      id="section-overview"
      className="overflow-hidden rounded-2xl border border-[#1e3a5f]/12 bg-white shadow-sm"
    >
      <div className="border-b border-slate-100 bg-gradient-to-l from-[#1e3a5f]/5 via-teal-50/40 to-white px-4 py-3 sm:px-6 sm:py-4">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-700">
          {isEn ? "Academic analytics" : "التحليل الأكاديمي"}
        </p>
        <h2 className="mt-1 text-base font-extrabold text-[#1e3a5f] sm:text-xl">
          {isEn
            ? "Published activity at a glance"
            : "لمحة عن النشاط الأكاديمي المنشور"}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-500 sm:text-sm">
          {isEn
            ? `${totalActivities} published academic records visualized for global visibility.`
            : `${totalActivities} سجلاً أكاديمياً منشوراً معروضاً بصرياً للظهور العالمي.`}
        </p>
      </div>

      <div className="grid min-w-0 gap-3 p-3 sm:gap-4 sm:p-5 lg:grid-cols-12">
        {/* شريط مقارنة CSS — يبقى في HTML للفهرسة */}
        <div className="min-w-0 space-y-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3 sm:p-4 lg:col-span-4">
          <h3 className="text-sm font-bold text-[#1e3a5f]">
            {isEn ? "Category comparison" : "مقارنة التصنيفات"}
          </h3>
          <ul className="space-y-2.5">
            {metrics.map((m) => (
              <li key={m.key}>
                <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-700">{m.label}</span>
                  <span className="font-bold tabular-nums text-[#1e3a5f]" dir="ltr">
                    {m.value}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-200/80">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.max(8, (m.value / maxMetric) * 100)}%`,
                      background: m.color,
                    }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* مخطط أعمدة */}
        <div className="min-w-0 overflow-hidden rounded-xl border border-slate-100 bg-white p-3 sm:p-4 lg:col-span-5">
          <h3 className="mb-2 px-1 text-sm font-bold text-[#1e3a5f]">
            {isEn ? "Activity volume" : "حجم النشاط"}
          </h3>
          {mounted ? (
            <div className="h-[200px] w-full sm:h-[220px]" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={metrics}
                  margin={{ top: 8, right: 4, left: -8, bottom: 56 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 9, fill: "#64748b" }}
                    interval={0}
                    angle={-35}
                    textAnchor="end"
                    height={60}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 10, fill: "#64748b" }}
                    width={24}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 10,
                      border: "1px solid #e2e8f0",
                      fontSize: 12,
                    }}
                    formatter={(value) => [
                      value as number,
                      isEn ? "Count" : "العدد",
                    ]}
                  />
                  <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={42}>
                    {metrics.map((m) => (
                      <Cell key={m.key} fill={m.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-[200px] animate-pulse rounded-lg bg-slate-50 sm:h-[220px]" />
          )}
        </div>

        {/* دونات + رادار */}
        <div className="grid min-w-0 gap-3 sm:grid-cols-2 sm:gap-4 lg:col-span-3 lg:grid-cols-1">
          <div className="min-w-0 overflow-hidden rounded-xl border border-slate-100 bg-gradient-to-b from-white to-teal-50/30 p-3">
            <h3 className="mb-1 px-1 text-sm font-bold text-[#1e3a5f]">
              {isEn ? "Share by type" : "التوزيع النسبي"}
            </h3>
            {mounted ? (
              <div className="h-[150px] w-full sm:h-[160px]" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={metrics}
                      dataKey="value"
                      nameKey="label"
                      cx="50%"
                      cy="50%"
                      innerRadius={34}
                      outerRadius={54}
                      paddingAngle={2}
                    >
                      {metrics.map((m) => (
                        <Cell key={m.key} fill={m.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        borderRadius: 10,
                        border: "1px solid #e2e8f0",
                        fontSize: 12,
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-[150px] animate-pulse rounded-lg bg-slate-50 sm:h-[160px]" />
            )}
          </div>

          {radarData.length >= 3 ? (
            <div className="min-w-0 overflow-hidden rounded-xl border border-slate-100 bg-gradient-to-b from-white to-sky-50/40 p-3">
              <h3 className="mb-1 px-1 text-sm font-bold text-[#1e3a5f]">
                {isEn ? "Profile balance" : "توازن الملف"}
              </h3>
              {mounted ? (
                <div className="h-[150px] w-full sm:h-[160px]" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={radarData} cx="50%" cy="50%" outerRadius="65%">
                      <PolarGrid stroke="#cbd5e1" />
                      <PolarAngleAxis
                        dataKey="subject"
                        tick={{ fontSize: 8, fill: "#64748b" }}
                      />
                      <PolarRadiusAxis
                        angle={30}
                        tick={false}
                        axisLine={false}
                      />
                      <Radar
                        name={isEn ? "Activities" : "النشاطات"}
                        dataKey="value"
                        stroke="#1e3a5f"
                        fill="#2563EB"
                        fillOpacity={0.35}
                      />
                      <Tooltip
                        contentStyle={{
                          borderRadius: 10,
                          border: "1px solid #e2e8f0",
                          fontSize: 12,
                        }}
                      />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-[150px] animate-pulse rounded-lg bg-slate-50 sm:h-[160px]" />
              )}
            </div>
          ) : null}
        </div>

        {byYear.length > 0 ? (
          <div className="min-w-0 overflow-hidden rounded-xl border border-slate-100 bg-white p-3 sm:p-4 lg:col-span-12">
            <h3 className="mb-2 px-1 text-sm font-bold text-[#1e3a5f]">
              {isEn ? "Activity by year" : "النشاط عبر السنوات"}
            </h3>
            {mounted ? (
              <div className="h-[180px] w-full sm:h-[200px]" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={byYear}
                    margin={{ top: 8, right: 8, left: -8, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      dataKey="year"
                      tick={{ fontSize: 11, fill: "#64748b" }}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: "#64748b" }}
                      width={28}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: 10,
                        border: "1px solid #e2e8f0",
                        fontSize: 12,
                      }}
                      formatter={(value) => [
                        value as number,
                        isEn ? "Records" : "سجلات",
                      ]}
                    />
                    <Bar
                      dataKey="count"
                      fill="#0d9488"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={48}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-[200px] animate-pulse rounded-lg bg-slate-50" />
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
}
