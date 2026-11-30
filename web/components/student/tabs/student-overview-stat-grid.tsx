import {
  AlertCircle,
  ArrowRight,
  Award,
  CalendarClock,
  CheckCircle2,
  Target,
} from "lucide-react";
import type { StudentPortalData, TabId } from "../student-types";

export interface StudentOverviewStatGridProps {
  mockTests: StudentPortalData["mockTests"];
  analytics?: StudentPortalData["analytics"];
  onTabChange: (tab: TabId) => void;
}

interface StatCardConfig {
  id: string;
  label: string;
  value: string | number;
  icon: typeof CalendarClock;
  iconBg: string;
  badgeText?: string;
  badgeClass?: string;
  pulseDot?: boolean;
  progressPercent?: number;
  progressColor?: string;
  subtext: string;
  actionTab: TabId;
}

export function StudentOverviewStatGrid({
  mockTests,
  analytics,
  onTabChange,
}: StudentOverviewStatGridProps) {
  const liveCount = mockTests.filter(
    (m) => m.availabilityStatus === "LIVE" || m.availabilityStatus === "RESUMABLE",
  ).length;

  const upcomingCount = mockTests.filter(
    (m) => m.availabilityStatus === "UPCOMING",
  ).length;

  const upcomingAndLiveCount = liveCount + upcomingCount;

  const missedCount = mockTests.filter(
    (m) =>
      m.availabilityStatus === "EXPIRED" &&
      (m.attemptCount ?? 0) === 0 &&
      !m.latestResult,
  ).length;

  const completedCount = mockTests.filter(
    (m) =>
      m.availabilityStatus === "COMPLETED" ||
      Boolean(m.latestResult) ||
      (m.attemptCount ?? 0) > 0,
  ).length;

  const hasEvaluatedResults =
    Boolean(analytics) && (analytics?.releasedResultsCount ?? 0) > 0;

  const avgPercentage = hasEvaluatedResults
    ? Math.round(analytics!.averagePercentage)
    : null;

  const overallAccuracy = hasEvaluatedResults
    ? Math.round(analytics!.overallAccuracy)
    : null;

  const statCards: StatCardConfig[] = [
    {
      id: "upcoming-tests",
      label: "Upcoming Tests",
      value: upcomingAndLiveCount,
      icon: CalendarClock,
      iconBg: "bg-indigo-50 text-brand-blue",
      badgeText:
        liveCount > 0
          ? `${liveCount} Live`
          : upcomingCount > 0
            ? `${upcomingCount} Scheduled`
            : "None",
      badgeClass:
        liveCount > 0
          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
          : "bg-slate-100 text-slate-600 border-slate-200",
      pulseDot: liveCount > 0,
      subtext:
        liveCount > 0
          ? "Ready to attempt now"
          : upcomingCount > 0
            ? "Scheduled in calendar"
            : "All upcoming tests clear",
      actionTab: "mocks",
    },
    {
      id: "missing-tests",
      label: "Missed Tests",
      value: missedCount,
      icon: AlertCircle,
      iconBg:
        missedCount > 0
          ? "bg-rose-50 text-brand-red"
          : "bg-emerald-50 text-emerald-600",
      badgeText: missedCount > 0 ? "Past Due" : "On Track",
      badgeClass:
        missedCount > 0
          ? "bg-rose-50 text-brand-red border-rose-200"
          : "bg-emerald-50 text-emerald-700 border-emerald-200",
      subtext:
        missedCount > 0
          ? `${missedCount} expired unattempted`
          : "Zero missed assessments",
      actionTab: "mocks",
    },
    {
      id: "completed-tests",
      label: "Tests Completed",
      value: analytics?.totalAttempts ?? completedCount,
      icon: CheckCircle2,
      iconBg: "bg-emerald-50 text-emerald-600",
      badgeText:
        mockTests.length > 0
          ? `${completedCount}/${mockTests.length}`
          : undefined,
      badgeClass: "bg-slate-100 text-slate-600 border-slate-200",
      subtext:
        hasEvaluatedResults
          ? `${analytics!.releasedResultsCount} results published`
          : "Attempted test papers",
      actionTab: "mocks",
    },
    {
      id: "average-score",
      label: "Average Test Score",
      value: avgPercentage !== null ? `${avgPercentage}%` : "—",
      icon: Award,
      iconBg: "bg-amber-50 text-amber-600",
      badgeText:
        hasEvaluatedResults
          ? `Best ${analytics!.highestScore}`
          : "Pending",
      badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
      progressPercent: avgPercentage ?? undefined,
      progressColor: "bg-amber-500",
      subtext: hasEvaluatedResults
        ? `Avg ${analytics!.averageScore} pts per test`
        : "Complete a test to unlock",
      actionTab: "analytics",
    },
    {
      id: "overall-accuracy",
      label: "Overall Accuracy",
      value: overallAccuracy !== null ? `${overallAccuracy}%` : "—",
      icon: Target,
      iconBg: "bg-sky-50 text-sky-600",
      badgeText: hasEvaluatedResults ? "Evaluated" : "Pending",
      badgeClass: "bg-sky-50 text-sky-700 border-sky-200",
      progressPercent: overallAccuracy ?? undefined,
      progressColor: "bg-sky-500",
      subtext: hasEvaluatedResults
        ? "Precision across attempts"
        : "Awaiting evaluated attempt",
      actionTab: "analytics",
    },
  ];

  return (
    <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
      {statCards.map((card) => {
        const Icon = card.icon;
        return (
          <button
            key={card.id}
            type="button"
            onClick={() => onTabChange(card.actionTab)}
            className="group flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 text-left shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-card cursor-pointer"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {card.label}
                </span>
                <div
                  className={`rounded-xl p-2 ${card.iconBg} transition-transform duration-200 group-hover:scale-105`}
                >
                  <Icon className="size-4" />
                </div>
              </div>

              <div className="mt-3 flex items-baseline justify-between gap-2">
                <p className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
                  {card.value}
                </p>
                {card.badgeText && (
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${card.badgeClass}`}
                  >
                    {card.pulseDot && (
                      <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    )}
                    {card.badgeText}
                  </span>
                )}
              </div>

              {typeof card.progressPercent === "number" && (
                <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${card.progressColor ?? "bg-brand-blue"} transition-all duration-500`}
                    style={{
                      width: `${Math.min(100, Math.max(0, card.progressPercent))}%`,
                    }}
                  />
                </div>
              )}
            </div>

            <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
              <span className="truncate">{card.subtext}</span>
              <ArrowRight className="size-3.5 shrink-0 text-slate-400 opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:opacity-100" />
            </div>
          </button>
        );
      })}
    </div>
  );
}
