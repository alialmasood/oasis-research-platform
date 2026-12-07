import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/middleware";
import { getComparisonData, type ComparisonFilters } from "@/lib/comparisonRepo";
import { ComparisonHeader } from "./_components/ComparisonHeader";
import { ActivityTrendsCard } from "./_components/ActivityTrendsCard";
import { RankOverviewCards } from "./_components/RankOverviewCards";
import { LeaderboardTop } from "./_components/LeaderboardTop";
import { BadgesPanel } from "./_components/BadgesPanel";
import { SimilarFaculty } from "./_components/SimilarFaculty";
import { MetricTabs } from "./_components/MetricTabs";
import { LeaderboardCardRow } from "./_components/LeaderboardCardRow";
import { RaisePointsHelpButton } from "./_components/RaisePointsHelpButton";
import { CollegeDepartmentLeaders } from "./_components/CollegeDepartmentLeaders";
import { Top10UniversityStrip } from "./_components/Top10UniversityStrip";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import Link from "next/link";

type ComparisonSearchParams = { year?: string; period?: string; metric?: string };

export default async function ResearcherComparisonPage({
  searchParams,
}: {
  searchParams: Promise<ComparisonSearchParams>;
}) {
  const resolvedSearchParams = await searchParams;
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }

  if (!user.roles.includes("RESEARCHER")) {
    redirect("/login");
  }

  const currentYear = new Date().getFullYear();
  const yearParam = typeof resolvedSearchParams?.year === "string" ? resolvedSearchParams.year : undefined;
  const periodParam = typeof resolvedSearchParams?.period === "string" ? resolvedSearchParams.period : undefined;
  const metricParam = typeof resolvedSearchParams?.metric === "string" ? resolvedSearchParams.metric : undefined;

  const filters: ComparisonFilters = {
    year: yearParam && yearParam !== "all" ? Number(yearParam) : yearParam ? undefined : currentYear,
    period: periodParam === "first" || periodParam === "second" ? periodParam : "all",
    metric: metricParam ?? "all",
  };

  const data = await getComparisonData(user.id, filters);
  const linkQuery = {
    year: yearParam ?? String(currentYear),
    period: filters.period ?? "all",
    metric: filters.metric ?? "all",
  };

  const sortedTrendYears = [...data.activityTrends.yearly].sort((a, b) => a.year - b.year);
  const lastTrendYear = sortedTrendYears.at(-1);
  const prevTrendYear = sortedTrendYears.at(-2);
  let positionTrendLabel = "لا تتوفر بيانات كافية لتحديد الاتجاه.";
  let positionMotivationLabel = "سجّل نشاطاتك باستمرار لرؤية تحسن واضح.";
  if (lastTrendYear && prevTrendYear) {
    if (lastTrendYear.points > prevTrendYear.points) {
      positionTrendLabel = "الاتجاه العام تصاعدي مقارنة بالعام السابق.";
      positionMotivationLabel = "استمر على هذا الإيقاع، وستحقق قفزة إضافية هذا العام.";
    } else if (lastTrendYear.points < prevTrendYear.points) {
      positionTrendLabel = "الاتجاه العام متراجع مقارنة بالعام السابق.";
      positionMotivationLabel = "رفع نشاط بسيط في الأشهر القادمة يعكس الاتجاه للأعلى.";
    } else {
      positionTrendLabel = "الاتجاه العام ثابت تقريبًا مقارنة بالعام السابق.";
      positionMotivationLabel = "تحسين محدود في معيار واحد يكسر حالة الثبات سريعًا.";
    }
  }
  const bestActivityYearLabel = data.activityTrends.bestYear
    ? String(data.activityTrends.bestYear)
    : "—";

  const currentTrendYear = data.activityTrends.yearly.find((entry) => entry.isCurrent);
  const bestTrendYearPoints =
    data.activityTrends.yearly.find((entry) => entry.isBest)?.points ?? null;
  const currentTrendYearPoints = currentTrendYear?.points ?? null;
  const deltaFromBestYear =
    currentTrendYearPoints != null && bestTrendYearPoints != null
      ? bestTrendYearPoints - currentTrendYearPoints
      : null;
  const smartInsightLabel =
    deltaFromBestYear != null
      ? deltaFromBestYear > 0
        ? `نشاطك هذا العام أقل بـ ${deltaFromBestYear} نقطة من أعلى سنة لك.`
        : "نشاطك في تحسّن مقارنة بأفضل سنة لك."
      : "سجّل المزيد من النشاطات لبناء تحليل أدق.";

  return (
    <div className="space-y-3 md:space-y-6 min-w-0">
      <ComparisonHeader
        name={data.currentUser.fullName}
        academicTitle={data.currentUser.academicTitle}
        department={data.currentUser.departmentName}
        college={data.currentUser.collegeName}
        rank={data.ranks.universityRank}
        total={data.overview.totalResearchers}
        totalPoints={data.currentUser.totalPoints}
        filters={{
          year: yearParam ?? String(currentYear),
          period: filters.period ?? "all",
          metric: filters.metric ?? "all",
        }}
      />

      {/* موقعك الحالي — موبايل */}
      <Card className="md:hidden border border-slate-200 bg-white shadow-sm rounded-xl overflow-hidden gap-0">
        <CardHeader className="pb-2 pt-3 px-3 border-b border-slate-100">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <CardTitle className="text-sm font-semibold text-slate-900">
              موقعك الحالي
            </CardTitle>
            <div className="flex items-center gap-1.5 shrink-0">
              <RaisePointsHelpButton />
              <div className="h-8 min-w-0 inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-50 border border-slate-200 px-2">
                <span className="text-[10px] font-medium text-slate-500">النقاط</span>
                <span className="text-sm font-black tabular-nums text-slate-900 leading-none">
                  {data.currentUser.totalPoints}
                </span>
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="grid grid-cols-1">
            <div className="p-3 flex flex-col justify-center gap-2 border-b border-slate-200">
              <div>
                <p className="font-semibold text-slate-900 text-[13px] leading-snug">
                  {data.currentUser.academicTitle} {data.currentUser.fullName}
                </p>
                <p className="text-[10px] text-slate-500 mt-0.5">
                  {data.currentUser.collegeName} — {data.currentUser.departmentName}
                </p>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <div className="rounded-lg border border-amber-200 bg-amber-50/50 px-1.5 py-1.5 text-center min-h-[52px] flex flex-col justify-center">
                  <p className="text-[9px] text-slate-500 mb-0.5">الجامعة</p>
                  <p className="text-base font-bold text-slate-900 tabular-nums">
                    {data.ranks.universityRank}
                  </p>
                </div>
                <div className="rounded-lg border border-blue-200 bg-blue-50/50 px-1.5 py-1.5 text-center min-h-[52px] flex flex-col justify-center">
                  <p className="text-[9px] text-slate-500 mb-0.5">الكلية</p>
                  <p className="text-base font-bold text-slate-900 tabular-nums">
                    {data.ranks.collegeRank}
                  </p>
                </div>
                <div className="rounded-lg border border-violet-200 bg-violet-50/50 px-1.5 py-1.5 text-center min-h-[52px] flex flex-col justify-center">
                  <p className="text-[9px] text-slate-500 mb-0.5">القسم</p>
                  <p className="text-base font-bold text-slate-900 tabular-nums">
                    {data.ranks.departmentRank}
                  </p>
                </div>
              </div>
            </div>
            <div className="p-2.5 grid grid-cols-1 gap-1.5 bg-slate-50/40">
              <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 flex items-center justify-between gap-2 min-h-[52px]">
                <div className="min-w-0">
                  <p className="text-[10px] font-medium text-slate-500 mb-0.5">أفضل سنة</p>
                  <p className="text-sm font-bold text-slate-900 tabular-nums">{bestActivityYearLabel}</p>
                </div>
                <div className="min-w-0 flex-1 text-end border-r border-slate-100 pr-2">
                  <p className="text-[10px] font-medium text-slate-500 mb-0.5">الاتجاه</p>
                  <p className="text-[10px] text-slate-800 leading-snug line-clamp-2">{positionTrendLabel}</p>
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 flex flex-col justify-center min-h-[48px]">
                <p className="text-[10px] font-medium text-slate-500 mb-0.5">التوصية</p>
                <p className="text-[10px] text-slate-700 leading-snug line-clamp-2">{positionMotivationLabel}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 flex flex-col justify-center min-h-[48px]">
                <p className="text-[10px] font-medium text-slate-500 mb-0.5">تحليل ذكي</p>
                <p className="text-[10px] text-slate-700 leading-snug line-clamp-2">{smartInsightLabel}</p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* موقعك الحالي — حاسوب فقط: ترتيب رسمي مضغوط */}
      <Card className="hidden md:block relative overflow-hidden border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] rounded-xl gap-0">
        <span
          className="pointer-events-none absolute inset-y-0 start-0 w-[3px] bg-[#1e3a5f]"
          aria-hidden
        />
        <CardHeader className="px-4 ps-5 pt-3.5 pb-2.5 border-b border-slate-100">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                Standing
              </p>
              <CardTitle className="mt-0.5 text-[15px] font-semibold text-slate-900">
                موقعك الحالي
              </CardTitle>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <RaisePointsHelpButton />
              <div className="h-9 min-w-[8.5rem] inline-flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3">
                <span className="text-[10px] font-medium uppercase tracking-[0.06em] text-slate-400">
                  النقاط
                </span>
                <span className="text-base font-semibold tabular-nums text-[#1e3a5f] leading-none">
                  {data.currentUser.totalPoints}
                </span>
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="grid grid-cols-12 items-stretch">
            <div className="col-span-5 p-4 ps-5 flex flex-col justify-center gap-3 border-l border-slate-200">
              <div>
                <p className="text-sm font-semibold text-slate-900 leading-snug">
                  {data.currentUser.academicTitle} {data.currentUser.fullName}
                </p>
                <p className="mt-1 text-xs text-slate-500 leading-snug">
                  {data.currentUser.collegeName} — {data.currentUser.departmentName}
                </p>
              </div>
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50/60">
                <div className="grid grid-cols-3 divide-x divide-x-reverse divide-slate-200">
                  <div className="px-2.5 py-2.5 text-center">
                    <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-amber-700/80 leading-none">
                      الجامعة
                    </p>
                    <p className="mt-1.5 text-lg font-semibold tabular-nums leading-none text-slate-900">
                      #{data.ranks.universityRank}
                    </p>
                  </div>
                  <div className="px-2.5 py-2.5 text-center">
                    <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-blue-700/80 leading-none">
                      الكلية
                    </p>
                    <p className="mt-1.5 text-lg font-semibold tabular-nums leading-none text-slate-900">
                      #{data.ranks.collegeRank}
                    </p>
                  </div>
                  <div className="px-2.5 py-2.5 text-center">
                    <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-violet-700/80 leading-none">
                      القسم
                    </p>
                    <p className="mt-1.5 text-lg font-semibold tabular-nums leading-none text-slate-900">
                      #{data.ranks.departmentRank}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="col-span-7 p-4 grid grid-cols-2 gap-2.5 bg-slate-50/40">
              <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
                <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-slate-400 leading-none">
                  أفضل سنة
                </p>
                <p className="mt-1.5 text-base font-semibold tabular-nums leading-none text-slate-900">
                  {bestActivityYearLabel}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
                <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-slate-400 leading-none">
                  الاتجاه
                </p>
                <p className="mt-1.5 text-xs font-medium leading-snug text-slate-700 line-clamp-2">
                  {positionTrendLabel}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
                <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-slate-400 leading-none">
                  التوصية
                </p>
                <p className="mt-1.5 text-xs leading-snug text-slate-700 line-clamp-3">
                  {positionMotivationLabel}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
                <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-slate-400 leading-none">
                  تحليل ذكي
                </p>
                <p className="mt-1.5 text-xs leading-snug text-slate-700 line-clamp-3">
                  {smartInsightLabel}
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="mb-3 md:mb-6">
        <ActivityTrendsCard trends={data.activityTrends} />
      </div>

      <RankOverviewCards
        universityRank={data.ranks.universityRank}
        collegeRank={data.ranks.collegeRank}
        departmentRank={data.ranks.departmentRank}
        totalResearchers={data.overview.totalResearchers}
        totalPoints={data.overview.totalPoints}
        averagePoints={data.overview.averagePoints}
        researchCount={data.overview.researchCount}
        activitiesCount={data.overview.activitiesCount}
      />

      <Card className="border-slate-100 bg-white shadow-sm md:shadow-lg overflow-hidden gap-0 rounded-xl md:rounded-2xl">
        <CardContent className="p-0">
          <div className="grid grid-cols-1 md:grid-cols-2 md:items-stretch">
            <div className="p-3 md:p-5 border-b md:border-b-0 md:border-l border-slate-200 space-y-2 md:space-y-3">
              <h3 className="text-sm md:text-base font-semibold text-slate-900">
                مقارنة مع متوسطات الكلية والقسم
              </h3>
              <div className="grid grid-cols-2 gap-1.5 md:gap-3">
                <div className="rounded-xl border border-slate-100 px-2.5 py-2 md:px-4 md:py-3 min-h-[64px] h-full">
                  <p className="text-[10px] md:text-xs text-slate-500">متوسط الكلية</p>
                  <p className="text-base md:text-lg font-semibold text-slate-900">
                    {data.overview.collegeAveragePoints}
                  </p>
                  <p className="text-[10px] md:text-xs text-slate-500 mt-0.5 md:mt-1">
                    فرقك: {data.currentUser.totalPoints - data.overview.collegeAveragePoints}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-100 px-2.5 py-2 md:px-4 md:py-3 min-h-[64px] h-full">
                  <p className="text-[10px] md:text-xs text-slate-500">متوسط القسم</p>
                  <p className="text-base md:text-lg font-semibold text-slate-900">
                    {data.overview.departmentAveragePoints}
                  </p>
                  <p className="text-[10px] md:text-xs text-slate-500 mt-0.5 md:mt-1">
                    فرقك: {data.currentUser.totalPoints - data.overview.departmentAveragePoints}
                  </p>
                </div>
              </div>
            </div>

            <div className="p-3 md:p-5 flex flex-col justify-center gap-1.5 md:gap-2 bg-slate-50/40">
              <h3 className="text-sm md:text-base font-semibold text-slate-900">
                خطوتك التالية لرفع ترتيبك
              </h3>
              <p className="text-[11px] md:text-sm text-slate-700 leading-relaxed line-clamp-3 md:line-clamp-none">
                {data.nextStep.estimatedCollegeRankGain > 0 ? (
                  <>
                    إذا رفعت معيار {data.nextStep.metricLabel} +{data.nextStep.pointsToAdd} نقطة
                    ستتقدم ~{data.nextStep.estimatedCollegeRankGain} مراتب في الكلية.
                  </>
                ) : (
                  <>
                    إذا رفعت معيار {data.nextStep.metricLabel} +{data.nextStep.pointsToAdd} نقطة
                    ستحافظ على ترتيبك الحالي في الكلية مع فرصة لتجاوز أقرب زميل.
                  </>
                )}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <LeaderboardTop entries={data.top3University} />

      {/* أفضل 10 — موبايل */}
      <Card className="md:hidden border-slate-100 bg-white shadow-sm gap-0 overflow-hidden rounded-xl">
        <CardHeader className="pb-2 px-3 pt-3 flex flex-row items-center justify-between gap-2">
          <CardTitle className="text-sm font-semibold text-slate-900">
            أفضل 10 تدريسيين في الجامعة
          </CardTitle>
          <Button
            asChild
            variant="outline"
            size="sm"
            className="h-8 rounded-lg shrink-0 text-[10px] px-2"
          >
            <Link href={{ pathname: "/researcher/comparison/top-university", query: linkQuery }}>
              عرض الكل
            </Link>
          </Button>
        </CardHeader>
        <CardContent className="px-3 pb-3">
          {data.top10University.length === 0 ? (
            <div className="text-[10px] text-slate-500">لا توجد بيانات كافية لبناء الترتيب.</div>
          ) : (
            <div className="grid gap-1.5 grid-cols-2">
              {data.top10University.map((entry, index) => (
                <LeaderboardCardRow
                  key={entry.id}
                  entry={entry}
                  rank={index + 1}
                  isCurrentUser={entry.id === data.currentUser.id}
                  variant="compact"
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* أفضل 10 — حاسوب: شريط بطاقات عمودية متلاصقة مع سلايد */}
      <Top10UniversityStrip
        entries={data.top10University}
        currentUserId={data.currentUser.id}
        viewAllHref={{
          pathname: "/researcher/comparison/top-university",
          query: linkQuery,
        }}
      />

      <div className="grid gap-2.5 md:gap-4 lg:grid-cols-2 lg:items-stretch">
        <BadgesPanel badges={data.badges} />
        <SimilarFaculty items={data.similar} />
      </div>

      <Card className="border-slate-100 bg-white shadow-sm md:shadow-lg gap-0 overflow-hidden rounded-xl md:rounded-2xl">
        <CardHeader className="pb-2 md:pb-3 px-3 md:px-6 pt-3 md:pt-6">
          <CardTitle className="text-sm md:text-base font-semibold text-slate-900">
            مقارنات تخصصية
          </CardTitle>
        </CardHeader>
        <CardContent className="px-3 md:px-6 pb-3 md:pb-6">
          <Tabs defaultValue="title" className="gap-3 md:gap-4">
            <TabsList className="h-auto w-full flex flex-nowrap md:flex-wrap justify-start gap-1 rounded-xl bg-slate-100 p-1 sm:w-fit overflow-x-auto">
              <TabsTrigger
                value="title"
                className="rounded-lg px-2 md:px-3 py-1.5 md:py-2 text-[10px] md:text-sm shrink-0 data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-sm"
              >
                نفس اللقب العلمي
              </TabsTrigger>
              <TabsTrigger
                value="specialization"
                className="rounded-lg px-2 md:px-3 py-1.5 md:py-2 text-[10px] md:text-sm shrink-0 data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-sm"
              >
                نفس التخصص
                <span className="hidden md:inline">
                  {data.specialization.specializationLabel
                    ? ` (${data.specialization.specializationLabel})`
                    : ""}
                </span>
              </TabsTrigger>
            </TabsList>

            <TabsContent value="title">
              {data.specialization.sameAcademicTitle.length === 0 ? (
                <div className="min-h-[96px] md:min-h-[120px] flex items-center justify-center text-[10px] md:text-sm text-slate-500 text-center px-4">
                  لا توجد بيانات كافية لنفس اللقب العلمي.
                </div>
              ) : (
                <div className="grid gap-1.5 md:gap-3 grid-cols-2 sm:grid-cols-2 lg:grid-cols-5">
                  {data.specialization.sameAcademicTitle.map((entry, index) => (
                    <LeaderboardCardRow
                      key={entry.id}
                      entry={entry}
                      rank={index + 1}
                      isCurrentUser={entry.id === data.currentUser.id}
                      variant="compact"
                    />
                  ))}
                </div>
              )}
            </TabsContent>

            <TabsContent value="specialization">
              {data.specialization.sameSpecialization.length === 0 ? (
                <div className="min-h-[96px] md:min-h-[120px] flex items-center justify-center text-[10px] md:text-sm text-slate-500 text-center px-4">
                  لا توجد بيانات كافية لنفس التخصص.
                </div>
              ) : (
                <div className="grid gap-1.5 md:gap-3 grid-cols-2 sm:grid-cols-2 lg:grid-cols-5">
                  {data.specialization.sameSpecialization.map((entry, index) => (
                    <LeaderboardCardRow
                      key={entry.id}
                      entry={entry}
                      rank={index + 1}
                      isCurrentUser={entry.id === data.currentUser.id}
                      variant="compact"
                    />
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      <CollegeDepartmentLeaders
        collegeEntries={data.top5College.slice(0, 3)}
        departmentEntries={data.top3Department.slice(0, 3)}
        collegeName={data.currentUser.collegeName}
        departmentName={data.currentUser.departmentName}
        collegeRank={data.ranks.collegeRank}
        departmentRank={data.ranks.departmentRank}
        currentUserId={data.currentUser.id}
        moreHref={{ pathname: "/researcher/comparison/top-college-department", query: linkQuery }}
      />

      <MetricTabs
        metricTabs={data.metricTabs}
        defaultTabId={filters.metric && filters.metric !== "all" ? filters.metric : undefined}
        currentUserId={data.currentUser.id}
      />
    </div>
  );
}
