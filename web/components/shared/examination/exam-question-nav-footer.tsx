"use client";

import { Eraser, Flag, ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface ExamQuestionNavFooterProps {
  hasSelectedOption: boolean;
  isMarkedForReview: boolean;
  isFirstQuestion: boolean;
  isLastQuestion: boolean;
  onClearResponse: () => void;
  onToggleMarkForReview: () => void;
  onPrev: () => void;
  onNext: () => void;
}

export function ExamQuestionNavFooter({
  hasSelectedOption,
  isMarkedForReview,
  isFirstQuestion,
  isLastQuestion,
  onClearResponse,
  onToggleMarkForReview,
  onPrev,
  onNext,
}: ExamQuestionNavFooterProps) {
  return (
    <div className="mt-6 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={onClearResponse}
          disabled={!hasSelectedOption}
          className="h-9 sm:h-8 px-3 rounded-full text-xs font-semibold text-slate-600 border-slate-300 hover:text-rose-600 hover:border-rose-300"
        >
          <Eraser className="size-3.5 mr-1" />
          Clear Response
        </Button>

        <Button
          variant="outline"
          size="sm"
          onClick={onToggleMarkForReview}
          className={`h-9 sm:h-8 px-3 rounded-full text-xs font-semibold ${
            isMarkedForReview
              ? "bg-purple-100 text-purple-800 border-purple-300 hover:bg-purple-200"
              : "text-purple-700 border-purple-200 hover:bg-purple-50"
          }`}
        >
          <Flag className="size-3.5 mr-1" />
          {isMarkedForReview ? "Marked for Review" : "Mark for Review & Next"}
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={onPrev}
          disabled={isFirstQuestion}
          className="h-9 sm:h-8 px-3 rounded-full text-xs font-semibold text-slate-700 border-slate-300"
        >
          <ArrowLeft className="size-3.5 mr-1" />
          Previous
        </Button>

        <Button
          size="sm"
          onClick={onNext}
          disabled={isLastQuestion}
          className="h-9 sm:h-8 px-3 rounded-full bg-brand-blue text-xs font-semibold text-white hover:bg-brand-blue-hover"
        >
          Save &amp; Next
          <ArrowRight className="size-3.5 ml-1" />
        </Button>
      </div>
    </div>
  );
}
