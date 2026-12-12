"use client";

import { Clock } from "lucide-react";
import { ExamQuestionNavFooter } from "@/components/shared/examination/exam-question-nav-footer";
import { BilingualQuestionText } from "@/components/shared/questions/bilingual-question-text";
import { QuestionDiagram } from "@/components/shared/questions/question-diagram";
import { Badge } from "@/components/ui/badge";
import { formatTime } from "./demo-test-calculator";
import {
  getNeetOptionLabel,
  type DemoQuestion,
  type UserAnswerRecord,
} from "./demo-test.types";

export interface DemoTestQuestionViewProps {
  currentQuestion: DemoQuestion;
  currentIndex: number;
  totalQuestions: number;
  currentRecord: UserAnswerRecord;
  langMode: "en" | "ta";
  onSelectOption: (optionId: string) => void;
  onClearResponse: () => void;
  onToggleMarkForReview: () => void;
  onPrev: () => void;
  onNext: () => void;
}

export function DemoTestQuestionView({
  currentQuestion,
  currentIndex,
  totalQuestions,
  currentRecord,
  langMode,
  onSelectOption,
  onClearResponse,
  onToggleMarkForReview,
  onPrev,
  onNext,
}: DemoTestQuestionViewProps) {
  return (
    <main className="flex flex-1 flex-col justify-between overflow-y-auto bg-white p-4 sm:p-6 lg:p-8">
      <div className="space-y-4">
        {/* Question Header Meta */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-brand-blue px-2 py-0.5 font-mono text-xs font-bold text-white">
              Question {currentIndex + 1}
            </span>
            <span className="text-xs font-bold text-slate-700">
              {currentQuestion.subject}
            </span>
            {currentQuestion.chapterTitle && (
              <span className="hidden sm:inline text-xs text-slate-400">
                • {currentQuestion.chapterTitle}
              </span>
            )}
            <Badge
              variant="outline"
              className="text-2xs font-semibold uppercase bg-slate-50 border-slate-200 text-slate-600"
            >
              {currentQuestion.difficulty}
            </Badge>
          </div>

          <div className="flex items-center gap-2 text-2xs font-semibold">
            <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 border border-slate-200/90 px-2.5 py-0.5 text-slate-700 font-mono text-2xs">
              <Clock className="size-3 text-brand-blue" />
              <span>
                Time on Q:{" "}
                <strong className="text-slate-900">
                  {formatTime(currentRecord.timeSpentSeconds || 0)}
                </strong>
              </span>
            </span>
            <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-emerald-700 border border-emerald-200">
              +{currentQuestion.correctMarks} Marks
            </span>
            <span className="rounded-md bg-rose-50 px-2 py-0.5 text-rose-700 border border-rose-200">
              -{currentQuestion.negativeMarks} Marks
            </span>
          </div>
        </div>

        {/* Question Stem Text */}
        <BilingualQuestionText
          textEn={currentQuestion.textEn}
          textTa={currentQuestion.textTa}
          mode={langMode === "en" ? "EN" : "BILINGUAL"}
          order="ta-first"
          className="space-y-1.5 text-sm sm:text-base font-medium text-slate-900 leading-relaxed"
          taClassName="text-slate-950 font-sans font-bold text-sm sm:text-base leading-relaxed"
          enClassName={
            langMode === "en"
              ? ""
              : "text-slate-600 text-xs sm:text-sm border-l-2 border-brand-red/40 pl-2.5 italic"
          }
        />

        {currentQuestion.questionImageUrl && (
          <QuestionDiagram
            src={currentQuestion.questionImageUrl}
            alt="Question diagram"
            className="max-h-60 rounded-xl border border-slate-200 bg-slate-50 object-contain p-2"
          />
        )}

        {/* Options List */}
        <div
          role="radiogroup"
          aria-label={`Answer options for question ${currentIndex + 1}`}
          className="mt-4 space-y-2.5"
        >
          {currentQuestion.options.map((opt, optIdx) => {
            const isSelected = currentRecord.selectedOptionId === opt.id;
            return (
              <label
                key={opt.id}
                className={`flex items-start gap-3 rounded-2xl border p-3.5 sm:p-4 cursor-pointer transition-all focus-within:ring-2 focus-within:ring-brand-blue focus-within:ring-offset-1 ${
                  isSelected
                    ? "border-brand-red bg-rose-50/60 ring-2 ring-brand-red/30 shadow-xs"
                    : "border-slate-200/90 bg-slate-50/50 hover:bg-slate-50 hover:border-slate-300"
                }`}
              >
                <input
                  type="radio"
                  name={`demo-question-${currentQuestion.id}`}
                  value={opt.id}
                  checked={isSelected}
                  onChange={() => onSelectOption(opt.id)}
                  className="sr-only"
                />
                <div className="mt-0.5 flex items-center">
                  <span
                    className={`grid size-6 shrink-0 place-items-center rounded-lg font-mono text-xs font-bold transition ${
                      isSelected
                        ? "bg-brand-red text-white shadow-2xs"
                        : "bg-white text-slate-700 border border-slate-300"
                    }`}
                  >
                    {getNeetOptionLabel(opt.label, optIdx)}
                  </span>
                </div>

                <div className="min-w-0 flex-1 space-y-1 text-xs sm:text-sm text-slate-800">
                  <BilingualQuestionText
                    textEn={opt.textEn}
                    textTa={opt.textTa}
                    mode={langMode === "en" ? "EN" : "BILINGUAL"}
                    order="ta-first"
                    className="space-y-0.5"
                    taClassName={
                      isSelected
                        ? "font-bold text-slate-950 font-sans"
                        : "font-semibold text-slate-900 font-sans"
                    }
                    enClassName={
                      langMode === "en"
                        ? isSelected
                          ? "font-semibold text-slate-950"
                          : "font-normal text-slate-800"
                        : "text-2xs sm:text-xs text-slate-600 font-sans"
                    }
                  />
                  {opt.imageUrl && (
                    <QuestionDiagram
                      src={opt.imageUrl}
                      alt={`Option ${getNeetOptionLabel(opt.label, optIdx)} diagram`}
                      className="mt-1.5 max-h-40 rounded-lg border border-slate-200 bg-white object-contain p-1"
                    />
                  )}
                </div>
              </label>
            );
          })}
        </div>
      </div>

      <ExamQuestionNavFooter
        hasSelectedOption={Boolean(currentRecord.selectedOptionId)}
        isMarkedForReview={currentRecord.markedForReview}
        isFirstQuestion={currentIndex === 0}
        isLastQuestion={currentIndex === totalQuestions - 1}
        onClearResponse={onClearResponse}
        onToggleMarkForReview={onToggleMarkForReview}
        onPrev={onPrev}
        onNext={onNext}
      />
    </main>
  );
}
