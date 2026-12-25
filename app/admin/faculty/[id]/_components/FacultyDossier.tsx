"use client";

import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatNumber } from "@/lib/utils";
import type { AdminFacultyDossier, DossierPeer, DossierPublication } from "@/lib/admin/facultyDossier";

function Num({ value }: { value: number | null | undefined }) {
  if (value == null || !Number.isFinite(value)) return <span>—</span>;
  return <span dir="ltr">{formatNumber(value)}</span>;
}

function Stat({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-0.5 text-lg font-semibold tabular-nums text-slate-900">
        <Num value={value} />
      </p>
    </div>
  );
}

function PublicationList({
  items,
  total,
}: {
  items: DossierPublication[];
  total: number;
}) {
  if (items.length === 0) {
    return <p className="text-sm text-slate-500">لا توجد منشورات مخزّنة من هذا المصدر.</p>;
  }
  return (
    <div>
      <ul className="max-h-80 space-y-2 overflow-y-auto">
        {items.map((item, index) => (
          <li key={`${item.title}-${index}`} className="rounded-lg border border-slate-100 px-3 py-2">
            <p className="text-sm font-medium leading-snug text-slate-900">
              {item.url ? (
                <a href={item.url} target="_blank" rel="noopener noreferrer" className="hover:text-primary">
                  {item.title}
                </a>
              ) : (
                item.title
              )}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {item.year != null ? <span dir="ltr">{item.year}</span> : "بدون سنة"}
              {item.detail ? ` · ${item.detail}` : ""}
            </p>
          </li>
        ))}
      </ul>
      {total > items.length ? (
        <p className="mt-2 text-xs text-slate-500">
          يُعرض أحدث <span dir="ltr">{formatNumber(items.length)}</span> من{" "}
          <span dir="ltr">{formatNumber(total)}</span>
        </p>
      ) : null}
    </div>
  );
}

export function FacultyDossier({
  dossier,
  portalBase = "/admin",
}: {
  dossier: AdminFacultyDossier;
  portalBase?: "/admin" | "/dean";
}) {
  const comparison = dossier.comparison;

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">الملف البحثي الكامل</h2>
          <p className="mt-1 text-sm text-slate-500">
            السيرة والنشاط المسجّل، ومؤشرات المصادر الخارجية، والنقاط والترتيب مقارنة بالزملاء لعام{" "}
            <span dir="ltr">{comparison?.year ?? new Date().getFullYear()}</span>.
          </p>
        </div>
        {dossier.cvPath ? (
          <a
            href={dossier.cvPath}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-navy px-3 text-sm font-medium text-white hover:bg-[#1e40af]"
          >
            <ExternalLink className="h-4 w-4" />
            فتح السيرة الذاتية
          </a>
        ) : (
          <p className="text-sm text-slate-500">السيرة الذاتية غير منشورة للعامة. محتواها ظاهر هنا للإدارة.</p>
        )}
      </div>

      <Tabs defaultValue="cv" className="gap-3">
        <TabsList className="grid h-auto w-full grid-cols-1 gap-1 bg-slate-100 p-1 sm:grid-cols-3">
          <TabsTrigger value="cv" className="text-xs sm:text-sm">
            السيرة والنشاط
          </TabsTrigger>
          <TabsTrigger value="research" className="text-xs sm:text-sm">
            البيانات البحثية
          </TabsTrigger>
          <TabsTrigger value="compare" className="text-xs sm:text-sm">
            المقارنة والنقاط
          </TabsTrigger>
        </TabsList>

        <TabsContent value="cv" className="space-y-4">
          {dossier.headline || dossier.bio ? (
            <Card className="border-slate-100 bg-white shadow-sm">
              <CardHeader className="border-b border-slate-100 pb-2">
                <CardTitle className="text-base text-slate-800">نبذة السيرة</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 pt-3 text-sm leading-relaxed text-slate-700">
                {dossier.headline ? <p className="font-medium text-slate-900">{dossier.headline}</p> : null}
                {dossier.bio ? <p>{dossier.bio}</p> : null}
              </CardContent>
            </Card>
          ) : null}

          <Card className="border-slate-100 bg-white shadow-sm">
            <CardHeader className="border-b border-slate-100 pb-2">
              <CardTitle className="text-base text-slate-800">الروابط البحثية</CardTitle>
            </CardHeader>
            <CardContent className="pt-3">
              {dossier.links.length === 0 ? (
                <p className="text-sm text-slate-500">لا توجد روابط بحثية مسجّلة.</p>
              ) : (
                <ul className="flex flex-wrap gap-2">
                  {dossier.links.map((link) => (
                    <li key={`${link.label}-${link.url}`}>
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-navy hover:bg-slate-100"
                      >
                        {link.label}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {dossier.experiences.length > 0 ? (
            <Card className="border-slate-100 bg-white shadow-sm">
              <CardHeader className="border-b border-slate-100 pb-2">
                <CardTitle className="text-base text-slate-800">الخبرات</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 pt-3">
                {dossier.experiences.map((item, index) => (
                  <div key={`${item.title}-${index}`} className="border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                    <p className="text-sm font-medium text-slate-900">{item.title}</p>
                    <p className="text-xs text-slate-500">
                      {[item.organization, item.period].filter(Boolean).join(" · ")}
                    </p>
                    {item.description ? <p className="mt-1 text-sm text-slate-600">{item.description}</p> : null}
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}

          {dossier.languages.length > 0 || dossier.skills.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Card className="border-slate-100 bg-white shadow-sm">
                <CardHeader className="border-b border-slate-100 pb-2">
                  <CardTitle className="text-base text-slate-800">اللغات</CardTitle>
                </CardHeader>
                <CardContent className="pt-3">
                  {dossier.languages.length === 0 ? (
                    <p className="text-sm text-slate-500">لا توجد لغات مسجّلة.</p>
                  ) : (
                    <ul className="space-y-1 text-sm text-slate-800">
                      {dossier.languages.map((item) => (
                        <li key={item.name}>
                          {item.name} <span className="text-slate-500">· {item.level}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
              <Card className="border-slate-100 bg-white shadow-sm">
                <CardHeader className="border-b border-slate-100 pb-2">
                  <CardTitle className="text-base text-slate-800">المهارات</CardTitle>
                </CardHeader>
                <CardContent className="pt-3">
                  {dossier.skills.length === 0 ? (
                    <p className="text-sm text-slate-500">لا توجد مهارات مسجّلة.</p>
                  ) : (
                    <ul className="space-y-1 text-sm text-slate-800">
                      {dossier.skills.map((item) => (
                        <li key={item.name}>
                          {item.name} <span className="text-slate-500">· {item.level}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </div>
          ) : null}

          {dossier.activities.length === 0 ? (
            <Card className="border-slate-100 bg-white shadow-sm">
              <CardContent className="py-8 text-center text-sm text-slate-500">
                لا يوجد نشاط مسجّل على المنصة لهذا التدريسي.
              </CardContent>
            </Card>
          ) : (
            dossier.activities.map((section) => (
              <Card key={section.key} className="border-slate-100 bg-white shadow-sm">
                <CardHeader className="border-b border-slate-100 pb-2">
                  <CardTitle className="flex items-center justify-between gap-2 text-base text-slate-800">
                    <span>{section.label}</span>
                    <span className="text-sm font-medium tabular-nums text-slate-500" dir="ltr">
                      {formatNumber(section.totalCount)}
                    </span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-3">
                  {section.items.length === 0 ? (
                    <p className="text-sm text-slate-500">العدد مسجّل دون عناوين ظاهرة في هذه القائمة.</p>
                  ) : (
                    <ul className="space-y-2">
                      {section.items.map((item, index) => (
                        <li key={`${item.title}-${index}`} className="text-sm text-slate-800">
                          <span className="font-medium">{item.title}</span>
                          {item.year != null ? (
                            <span className="text-slate-500" dir="ltr">
                              {" "}
                              · {item.year}
                            </span>
                          ) : null}
                          {item.subtitle ? <span className="block text-xs text-slate-500">{item.subtitle}</span> : null}
                        </li>
                      ))}
                    </ul>
                  )}
                  {section.totalCount > section.items.length ? (
                    <p className="mt-2 text-xs text-slate-500">
                      تُعرض أحدث <span dir="ltr">{formatNumber(section.items.length)}</span> سجلات من أصل{" "}
                      <span dir="ltr">{formatNumber(section.totalCount)}</span>.
                    </p>
                  ) : null}
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="research" className="space-y-4">
          {dossier.sources.length === 0 ? (
            <Card className="border-slate-100 bg-white shadow-sm">
              <CardContent className="py-8 text-center text-sm text-slate-500">
                لا توجد بيانات مصادر بحثية لهذا التدريسي.
              </CardContent>
            </Card>
          ) : (
            dossier.sources.map((source) => (
              <Card key={source.source} className="border-slate-100 bg-white shadow-sm">
                <CardHeader className="border-b border-slate-100 pb-2">
                  <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base text-slate-800">
                    <span>{source.label}</span>
                    <span className="text-xs font-medium text-slate-500">{source.statusLabel}</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 pt-3">
                  {source.profileUrl ? (
                    <a
                      href={source.profileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-primary"
                    >
                      فتح صفحة المصدر
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : null}
                  {source.note ? <p className="text-sm text-slate-500">{source.note}</p> : null}
                  {source.metrics.length > 0 ? (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {source.metrics.map((metric) => (
                        <Stat key={metric.label} label={metric.label} value={metric.value} />
                      ))}
                    </div>
                  ) : null}
                  <PublicationList items={source.publications} total={source.publicationsTotal} />
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="compare" className="space-y-4">
          {!comparison ? (
            <Card className="border-slate-100 bg-white shadow-sm">
              <CardContent className="py-8 text-center text-sm text-slate-500">
                تعذّر حساب نقاط هذا التدريسي وموقعه بين زملائه.
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Stat label="مجموع النقاط" value={comparison.totalPoints} />
                <Stat label="ترتيب الجامعة" value={comparison.universityRank} />
                <Stat label="ترتيب الكلية" value={comparison.collegeRank} />
                <Stat label="ترتيب القسم" value={comparison.departmentRank} />
              </div>
              <p className="text-xs text-slate-500">
                من أصل <Num value={comparison.totalResearchers} /> تدريسي. متوسط الكلية{" "}
                <Num value={comparison.collegeAveragePoints} /> نقطة، ومتوسط القسم{" "}
                <Num value={comparison.departmentAveragePoints} /> نقطة. البحوث{" "}
                <Num value={comparison.researchCount} /> والنشاطات الأخرى{" "}
                <Num value={comparison.activitiesCount} />.
              </p>

              {comparison.badges.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {comparison.badges.map((badge) => (
                    <span
                      key={badge.label}
                      title={badge.description ?? undefined}
                      className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs text-amber-800"
                    >
                      {badge.label}
                    </span>
                  ))}
                </div>
              ) : null}

              <div className="grid gap-4 lg:grid-cols-2">
                {comparison.categories.map((category) => (
                  <Card key={category.label} className="border-slate-100 bg-white shadow-sm">
                    <CardHeader className="border-b border-slate-100 pb-2">
                      <CardTitle className="flex items-center justify-between text-base text-slate-800">
                        <span>{category.label}</span>
                        <span className="tabular-nums text-sm text-slate-500" dir="ltr">
                          {formatNumber(category.total)}
                        </span>
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="pt-2">
                      <ul>
                        {category.metrics.map((metric) => (
                          <li
                            key={metric.label}
                            className="flex items-center justify-between gap-3 border-b border-slate-100 py-2 text-sm last:border-0"
                          >
                            <span className="text-slate-700">{metric.label}</span>
                            <span className="shrink-0 tabular-nums text-slate-900" dir="ltr">
                              {formatNumber(metric.count)} · {formatNumber(metric.points)} نقطة
                            </span>
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                  </Card>
                ))}
              </div>

              <Card className="border-slate-100 bg-white shadow-sm">
                <CardHeader className="border-b border-slate-100 pb-2">
                  <CardTitle className="text-base text-slate-800">الترتيب حسب المعيار</CardTitle>
                </CardHeader>
                <CardContent className="pt-2">
                  <ul>
                    {comparison.metricRanks.map((row) => (
                      <li
                        key={row.label}
                        className="flex items-center justify-between gap-3 border-b border-slate-100 py-2 text-sm last:border-0"
                      >
                        <span className="text-slate-700">{row.label}</span>
                        <span className="shrink-0 text-slate-900">
                          <span dir="ltr">{formatNumber(row.value)}</span>
                          <span className="text-slate-500"> · الترتيب </span>
                          <span dir="ltr">{formatNumber(row.rank)}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>

              <div className="grid gap-4 lg:grid-cols-2">
                <PeerCard title="أعلى 5 في الكلية" peers={comparison.collegePeers} portalBase={portalBase} />
                <PeerCard title="أعلى 3 في القسم" peers={comparison.departmentPeers} portalBase={portalBase} />
              </div>

              <Card className="border-slate-100 bg-white shadow-sm">
                <CardHeader className="border-b border-slate-100 pb-2">
                  <CardTitle className="text-base text-slate-800">زملاء قريبون في النقاط</CardTitle>
                </CardHeader>
                <CardContent className="pt-3">
                  {comparison.similar.length === 0 ? (
                    <p className="text-sm text-slate-500">لا يوجد زملاء ضمن نطاق نقاط قريب.</p>
                  ) : (
                    <ul className="space-y-2">
                      {comparison.similar.map((peer) => (
                        <li key={peer.userId} className="rounded-lg border border-slate-100 px-3 py-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <Link href={`${portalBase}/faculty/${peer.userId}`} className="text-sm font-medium text-navy">
                                {peer.name}
                              </Link>
                              <p className="text-xs text-slate-500">{peer.department}</p>
                              {peer.sharedTags.length > 0 ? (
                                <p className="text-xs text-slate-500">{peer.sharedTags.join(" · ")}</p>
                              ) : null}
                            </div>
                            <p className="shrink-0 text-sm tabular-nums text-slate-900" dir="ltr">
                              {formatNumber(peer.points)}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </TabsContent>
      </Tabs>
    </section>
  );
}

function PeerCard({
  title,
  peers,
  portalBase = "/admin",
}: {
  title: string;
  peers: DossierPeer[];
  portalBase?: "/admin" | "/dean";
}) {
  return (
    <Card className="border-slate-100 bg-white shadow-sm">
      <CardHeader className="border-b border-slate-100 pb-2">
        <CardTitle className="text-base text-slate-800">{title}</CardTitle>
      </CardHeader>
      <CardContent className="pt-3">
        {peers.length === 0 ? (
          <p className="text-sm text-slate-500">لا توجد بيانات.</p>
        ) : (
          <ol className="space-y-2">
            {peers.map((peer, index) => (
              <li key={peer.id} className="flex items-start justify-between gap-2 text-sm">
                <div className="min-w-0">
                  <span className="text-slate-500" dir="ltr">
                    {index + 1}.{" "}
                  </span>
                  <Link href={`${portalBase}/faculty/${peer.id}`} className="font-medium text-navy">
                    {peer.name}
                  </Link>
                  <p className="text-xs text-slate-500">{peer.department}</p>
                </div>
                <span className="shrink-0 tabular-nums text-slate-900" dir="ltr">
                  {formatNumber(peer.points)}
                </span>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
