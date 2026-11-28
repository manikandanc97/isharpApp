"use client";

import Link from "next/link";
import {
  Activity,
  Award,
  BarChart3,
  CheckCircle2,
  Clock,
  FileText,
  TrendingUp,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { StudentPortalData, TabId } from "./student-types";

export {
  calculateCurriculumReadiness,
  calculateProgressPercentage,
  calculateSubjectDistribution,
  calculateSyllabusCoverage,
  getActivityRoadmapStats,
} from "./tabs/student-analytics-calculator";
export {
  StudentActivityRoadmap,
  StudentAnalyticsEngineNotice,
} from "./tabs/student-activity-roadmap";
export { StudentAnalyticsSummary } from "./tabs/student-analytics-summary";
export { StudentSubjectDistribution } from "./tabs/student-subject-distribution";

interface StudentAnalyticsTabProps {
  data: StudentPortalData;
  onTabChange: (tab: TabId) => void;
}

export function StudentAnalyticsTab({
  data,
  onTabChange,
}: StudentAnalyticsTabProps) {
  const analytics = data.analytics ?? {
    totalAttempts: 0,
    releasedResultsCount: 0,
    withheldResultsCount: 0,
    averageScore: 0,
    averagePercentage: 0,
    highestScore: 0,
    overallAccuracy: 0,
    subjectPerformance: {
      physics: { averageScore: 0, attempts: 0 },
      chemistry: { averageScore: 0, attempts: 0 },
      biology: { averageScore: 0, attempts: 0 },
    },
    recentResults: [],
  };

  const hasReleasedResults = analytics.releasedResultsCount > 0;

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-2xs sm:p-6">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-bold text-brand-blue">
                EXAMINATION ANALYTICS
              </span>
              <span className="text-xs text-slate-500">
                Verified Assessment Performance
              </span>
            </div>
            <h2 className="mt-1 text-xl font-bold text-slate-900">
              Your Examination Performance &amp; Subject Insights
            </h2>
            <p className="mt-1 max-w-xl text-xs text-slate-600">
              Metrics below are computed strictly from your submitted and released
              official examinations.
            </p>
          </div>

          <Badge
            variant="outline"
            className="w-fit border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800"
          >
            <Activity className="mr-1.5 size-3.5 text-emerald-600" aria-hidden="true" />
            <span>{analytics.totalAttempts} Attempt(s) Recorded</span>
          </Badge>
        </div>
      </section>

      {analytics.withheldResultsCount > 0 && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-900"
        >
          <Clock className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden="true" />
          <div>
            <p className="font-semibold">
              {analytics.withheldResultsCount} submitted examination
              {analytics.withheldResultsCount === 1 ? "" : "s"} awaiting result release
            </p>
            <p className="mt-0.5 text-amber-800">
              Scores and subject breakdowns for tests with scheduled or manual release policies are excluded until published.
            </p>
          </div>
        </div>
      )}

      {!hasReleasedResults ? (
        <section className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center shadow-2xs">
          <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-slate-100 text-slate-500">
            <BarChart3 className="size-6" aria-hidden="true" />
          </div>
          <h3 className="mt-4 text-base font-bold text-slate-900">
            No Released Examination Results Yet
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-600">
            Complete an official test with immediate or published results to unlock
            your score trends, accuracy rate, and subject-wise breakdown.
          </p>
          <div className="mt-5">
            <Button
              type="button"
              onClick={() => onTabChange("mocks")}
              className="rounded-full bg-brand-red px-5 text-xs font-semibold text-white shadow-primary hover:bg-brand-red-hover"
            >
              Browse Available Tests
            </Button>
          </div>
        </section>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-2xs">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Released Exams</span>
                <FileText className="size-4 text-brand-blue" aria-hidden="true" />
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-slate-900">
                {analytics.releasedResultsCount}
              </p>
            </div>

            <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-2xs">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Average Score</span>
                <TrendingUp className="size-4 text-emerald-600" aria-hidden="true" />
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-slate-900">
                {analytics.averageScore}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {analytics.averagePercentage}% average
              </p>
            </div>

            <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-2xs">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Highest Score</span>
                <Award className="size-4 text-amber-600" aria-hidden="true" />
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-slate-900">
                {analytics.highestScore}
              </p>
            </div>

            <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-2xs">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Overall Accuracy</span>
                <CheckCircle2 className="size-4 text-brand-blue" aria-hidden="true" />
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-brand-blue">
                {analytics.overallAccuracy}%
              </p>
            </div>
          </div>

          <section className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-2xs">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500">
              Subject-Wise Average Score
            </h3>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4">
                <span className="text-3xs font-bold uppercase text-blue-600">
                  Physics
                </span>
                <p className="mt-1 font-mono text-xl font-bold text-slate-900">
                  {analytics.subjectPerformance.physics.averageScore}{" "}
                  <span className="text-xs font-normal text-slate-500">
                    avg marks
                  </span>
                </p>
              </div>
              <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4">
                <span className="text-3xs font-bold uppercase text-amber-600">
                  Chemistry
                </span>
                <p className="mt-1 font-mono text-xl font-bold text-slate-900">
                  {analytics.subjectPerformance.chemistry.averageScore}{" "}
                  <span className="text-xs font-normal text-slate-500">
                    avg marks
                  </span>
                </p>
              </div>
              <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4">
                <span className="text-3xs font-bold uppercase text-emerald-600">
                  Biology
                </span>
                <p className="mt-1 font-mono text-xl font-bold text-slate-900">
                  {analytics.subjectPerformance.biology.averageScore}{" "}
                  <span className="text-xs font-normal text-slate-500">
                    avg marks
                  </span>
                </p>
              </div>
            </div>
          </section>

          <section className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-2xs">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500">
              Recent Released Results
            </h3>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th scope="col" className="pb-2.5 font-semibold">Test</th>
                    <th scope="col" className="pb-2.5 font-semibold">Score</th>
                    <th scope="col" className="pb-2.5 font-semibold">Percentage</th>
                    <th scope="col" className="pb-2.5 font-semibold">Accuracy</th>
                    <th scope="col" className="pb-2.5 text-right font-semibold">Review</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analytics.recentResults.map((item) => (
                    <tr key={item.attemptId}>
                      <td className="py-3 pr-3">
                        <p className="font-semibold text-slate-900">{item.testTitle}</p>
                        <p className="font-mono text-3xs text-slate-500">{item.testCode}</p>
                      </td>
                      <td className="py-3 pr-3 font-mono font-semibold text-slate-900">
                        {item.score} / {item.maxMarks}
                      </td>
                      <td className="py-3 pr-3 font-mono text-slate-700">
                        {item.percentage}%
                      </td>
                      <td className="py-3 pr-3 font-mono text-slate-700">
                        {item.accuracy}%
                      </td>
                      <td className="py-3 text-right">
                        <Link
                          href={`/exam/${item.attemptId}`}
                          className="font-semibold text-brand-blue hover:underline"
                        >
                          View Report
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
