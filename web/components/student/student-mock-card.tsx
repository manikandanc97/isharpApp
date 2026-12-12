"use client";

import {
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  FileQuestion,
  Info,
  Play,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDate } from "./student-helpers";
import {
  formatMockMarkingLabel,
  type MockTestItem,
} from "./student-mocks-utils";

interface StudentMockCardProps {
  mock: MockTestItem;
  releasedAttemptId: string | null;
  onResume: (attemptId: string) => void;
  onViewResult: (attemptId: string) => void;
  onOpenAnalytics?: () => void;
  onOpenInstructions: (mock: MockTestItem) => void;
}

export function StudentMockCard({
  mock,
  releasedAttemptId,
  onResume,
  onViewResult,
  onOpenAnalytics,
  onOpenInstructions,
}: StudentMockCardProps) {
  const isCompleted =
    mock.availabilityStatus === "COMPLETED" && Boolean(mock.latestResult);
  const isUpcoming = mock.availabilityStatus === "UPCOMING";
  const isExpired = mock.availabilityStatus === "EXPIRED";

  return (
    <li>
      <article className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-2xs transition-all hover:border-slate-300 hover:shadow-card sm:p-6">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              {mock.categoryName && (
                <span className="rounded-md border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-brand-blue">
                  {mock.categoryName}
                </span>
              )}
              <span className="rounded-md bg-brand-red/10 px-2.5 py-0.5 font-mono text-xs font-bold text-brand-red">
                {mock.code}
              </span>
              <Badge
                variant="outline"
                className={
                  mock.activeAttemptId
                    ? "border-amber-200 bg-amber-50 text-amber-800 text-3xs font-semibold"
                    : isCompleted
                      ? "border-slate-200 bg-slate-100 text-slate-700 text-3xs font-semibold"
                      : isUpcoming || isExpired
                        ? "border-slate-200 bg-slate-50 text-slate-500 text-3xs font-semibold"
                        : "border-emerald-200 bg-emerald-50 text-emerald-800 text-3xs font-semibold"
                }
              >
                {mock.activeAttemptId
                  ? "IN PROGRESS"
                  : mock.availabilityStatus || "LIVE"}
              </Badge>
              {mock.scheduledAt && (
                <span className="flex items-center gap-1 text-xs font-medium text-slate-500">
                  <Calendar className="size-3" aria-hidden="true" />
                  {formatDate(mock.scheduledAt)}
                </span>
              )}
            </div>

            <h3 className="text-lg font-bold text-slate-900">{mock.title}</h3>

            {mock.description && (
              <p className="max-w-3xl text-xs leading-relaxed text-slate-600 sm:text-sm">
                {mock.description}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
              {mock.subjects &&
                mock.subjects.length > 0 &&
                mock.subjects.map((sub) => (
                  <span
                    key={sub.code}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700"
                  >
                    {sub.name} ({sub.questionCount})
                  </span>
                ))}
              <div className="flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-1 font-medium text-slate-700">
                <FileQuestion className="size-3.5 text-purple-600" aria-hidden="true" />
                <span>{mock.questionCount} Questions</span>
              </div>
              <div className="flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-1 font-medium text-slate-700">
                <Clock className="size-3.5 text-brand-blue" aria-hidden="true" />
                <span>{mock.durationMinutes} Minutes</span>
              </div>
              <div className="flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-1 font-medium text-slate-700">
                <Award className="size-3.5 text-emerald-600" aria-hidden="true" />
                <span>{mock.totalMarks} Total Marks</span>
              </div>
              {mock.latestResult ? (
                <div className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1 font-bold text-emerald-800">
                  <CheckCircle2 className="size-3.5" aria-hidden="true" />
                  <span>
                    Score: {mock.latestResult.score}/
                    {mock.latestResult.maxMarks} (
                    {Math.round(mock.latestResult.percentage)}%)
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-1 font-medium text-slate-600">
                  <ShieldCheck className="size-3.5 text-slate-400" aria-hidden="true" />
                  <span>{formatMockMarkingLabel(mock)}</span>
                </div>
              )}
            </div>
          </div>

          <div className="flex shrink-0 flex-col gap-2 sm:flex-row lg:w-44 lg:flex-col">
            {mock.activeAttemptId ? (
              <Button
                type="button"
                onClick={() => onResume(mock.activeAttemptId!)}
                className="w-full cursor-pointer justify-center rounded-full bg-amber-600 px-5 py-2.5 text-xs font-semibold text-white shadow-primary transition hover:bg-amber-700 active:scale-95 sm:w-auto lg:w-full sm:text-sm"
              >
                <Play className="mr-1.5 size-4 fill-white" aria-hidden="true" />
                <span>Resume Test</span>
              </Button>
            ) : isCompleted ? (
              !mock.latestResult ? (
                <Button
                  type="button"
                  disabled
                  title="Results have not been released yet"
                  className="w-full justify-center rounded-full bg-slate-200 px-5 py-2.5 text-xs font-semibold text-slate-600 sm:w-auto lg:w-full sm:text-sm"
                >
                  <Clock className="mr-1.5 size-4" aria-hidden="true" />
                  <span>Result Pending</span>
                </Button>
              ) : (
                <Button
                  type="button"
                  onClick={() => {
                    if (releasedAttemptId) {
                      onViewResult(releasedAttemptId);
                    } else if (onOpenAnalytics) {
                      onOpenAnalytics();
                    } else {
                      onOpenInstructions(mock);
                    }
                  }}
                  className="w-full cursor-pointer justify-center rounded-full bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white shadow-primary transition hover:bg-emerald-700 active:scale-95 sm:w-auto lg:w-full sm:text-sm"
                >
                  <CheckCircle2 className="mr-1.5 size-4" aria-hidden="true" />
                  <span>View Result</span>
                </Button>
              )
            ) : (
              <Button
                type="button"
                disabled={isUpcoming || isExpired}
                onClick={() => onOpenInstructions(mock)}
                className="w-full cursor-pointer justify-center rounded-full bg-brand-red px-5 py-2.5 text-xs font-semibold text-white shadow-primary transition hover:bg-brand-red-hover active:scale-95 disabled:opacity-50 sm:w-auto lg:w-full sm:text-sm"
              >
                <Play className="mr-1.5 size-4 fill-white" aria-hidden="true" />
                <span>
                  {isUpcoming ? "Upcoming" : isExpired ? "Expired" : "Start Test"}
                </span>
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenInstructions(mock)}
              className="w-full justify-center rounded-full border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:w-auto lg:w-full"
            >
              <Info className="mr-1 size-3.5 text-brand-blue" aria-hidden="true" />
              <span>View Guidelines</span>
            </Button>
          </div>
        </div>
      </article>
    </li>
  );
}
