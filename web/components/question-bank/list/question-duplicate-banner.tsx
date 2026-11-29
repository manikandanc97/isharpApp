import { AlertTriangle, Trash2 } from "lucide-react";
import type { SubjectFilter } from "../use-question-bank";

interface QuestionDuplicateBannerProps {
  subjectFilter: SubjectFilter;
  duplicateCount: number;
  redundantCount: number;
  showDuplicatesOnly: boolean;
  canDelete: boolean;
  onToggleDuplicatesOnly: () => void;
  onCleanDuplicates: () => void;
}

export function QuestionDuplicateBanner({
  subjectFilter,
  duplicateCount,
  redundantCount,
  showDuplicatesOnly,
  canDelete,
  onToggleDuplicatesOnly,
  onCleanDuplicates,
}: QuestionDuplicateBannerProps) {
  if (redundantCount <= 0) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs">
      <div className="flex items-center gap-2">
        <AlertTriangle className="size-4 shrink-0 text-amber-600" />
        <span className="font-semibold text-amber-900">
          {redundantCount} duplicate question{" "}
          {redundantCount > 1 ? "copies" : "copy"} detected
        </span>
        <span className="hidden text-amber-700 sm:inline">
          (matching content, diagrams, and options in{" "}
          {subjectFilter.toLowerCase()}).
        </span>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleDuplicatesOnly}
          className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
            showDuplicatesOnly
              ? "border-amber-400 bg-amber-200/80 font-bold text-amber-900 shadow-2xs"
              : "border-amber-300 bg-white text-amber-800 hover:bg-amber-100/50"
          }`}
        >
          {showDuplicatesOnly
            ? "Show All Questions"
            : `Filter Duplicates (${duplicateCount})`}
        </button>
        {canDelete && (
          <button
            type="button"
            onClick={onCleanDuplicates}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1 text-xs font-semibold text-white shadow-2xs transition hover:bg-rose-700"
          >
            <Trash2 className="size-3" />
            <span>Clean {redundantCount} Duplicates</span>
          </button>
        )}
      </div>
    </div>
  );
}
