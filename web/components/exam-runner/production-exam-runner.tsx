"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ExamHeader } from "./exam-header";
import {
  ExitConfirmDialog,
  MobilePaletteDialog,
  SubmitConfirmDialog,
} from "./exam-modals";
import { ExamPaletteSidebar, type SummaryCounts } from "./exam-palette";
import { ExamQuestionView } from "./exam-question-view";
import type {
  ExamQuestion,
  ExamResultPayload,
  LanguageMode,
  QuestionStatus,
  SanitizedAttemptPayload,
  StudentAnswerState,
} from "./exam.types";
import { useExamAutosave } from "./use-exam-autosave";
import { useFullscreenToggle } from "@/hooks/use-fullscreen-toggle";
import {
  computePaletteSummaryCounts,
  getQuestionPaletteStatus,
} from "@/components/shared/examination/exam-palette-utils";

interface ProductionExamRunnerProps {
  initialAttempt: SanitizedAttemptPayload;
  onSubmitted: (result: ExamResultPayload) => void;
}

export function ProductionExamRunner({
  initialAttempt,
  onSubmitted,
}: ProductionExamRunnerProps) {
  const router = useRouter();
  const { questions, attemptId, expiresAt, secondsRemaining: initialSeconds } =
    initialAttempt;

  const [currentIndex, setCurrentIndex] = useState(0);
  const [activeSubject, setActiveSubject] = useState<string>("ALL");
  const [langMode, setLangMode] = useState<LanguageMode>("en");

  // Initialize student answers from server-restored savedAnswer state
  const [answers, setAnswers] = useState<Record<string, StudentAnswerState>>(() => {
    const map: Record<string, StudentAnswerState> = {};
    questions.forEach((q, idx) => {
      const saved = q.savedAnswer;
      map[q.id] = {
        questionId: q.id,
        selectedOptionId: saved?.selectedOptionId || undefined,
        numericalAnswer: saved?.numericalAnswer || undefined,
        markedForReview: Boolean(saved?.isMarkedForReview),
        visited: idx === 0 ? true : Boolean(saved?.isVisited),
        timeSpentSeconds: saved?.timeSpentSeconds || 0,
      };
    });
    return map;
  });

  const [isSubmitDialogOpen, setIsSubmitDialogOpen] = useState(false);
  const [isExitDialogOpen, setIsExitDialogOpen] = useState(false);
  const [isMobilePaletteOpen, setIsMobilePaletteOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { isFullscreen, toggleFullscreen } = useFullscreenToggle();
  const { saveStatus, saveAnswer, retryFailedSaves } = useExamAutosave({ attemptId });

  // Time tracking per current question
  const currentQuestion: ExamQuestion = questions[currentIndex] || questions[0];
  const currentAnswer: StudentAnswerState = answers[currentQuestion.id] || {
    questionId: currentQuestion.id,
    visited: true,
    markedForReview: false,
    timeSpentSeconds: 0,
  };

  const timeSpentRef = useRef<Record<string, number>>({});
  const activeQuestionIdRef = useRef(currentQuestion.id);
  const questionEnteredAtRef = useRef<number>(0);

  useEffect(() => {
    const initial: Record<string, number> = {};
    questions.forEach((q) => {
      initial[q.id] = q.savedAnswer?.timeSpentSeconds ?? 0;
    });
    timeSpentRef.current = initial;
    questionEnteredAtRef.current = Date.now();
  }, [questions]);

  const flushActiveQuestionTime = useCallback(() => {
    const now = Date.now();
    const enteredAt = questionEnteredAtRef.current || now;
    const elapsed = Math.max(0, Math.floor((now - enteredAt) / 1000));
    const qId = activeQuestionIdRef.current;
    const nextTotal = (timeSpentRef.current[qId] ?? 0) + elapsed;
    timeSpentRef.current[qId] = nextTotal;
    questionEnteredAtRef.current = now;
    return nextTotal;
  }, []);

  useEffect(() => {
    if (activeQuestionIdRef.current !== currentQuestion.id) {
      flushActiveQuestionTime();
      activeQuestionIdRef.current = currentQuestion.id;
      questionEnteredAtRef.current = Date.now();
    }
  }, [currentQuestion.id, flushActiveQuestionTime]);

  const answersRef = useRef(answers);
  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  // Handle final submission to server
  const handleFinalSubmit = useCallback(async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);

    try {
      await retryFailedSaves();
      const res = await fetch(`/api/exam/attempts/${attemptId}/submit`, {
        method: "POST",
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Failed to submit examination");
      }

      setIsSubmitDialogOpen(false);
      onSubmitted(data);
    } catch (err) {
      console.error("Submission error:", err);
      // If error, fetch the result endpoint as attempt might have auto-submitted on server
      try {
        const resultRes = await fetch(`/api/exam/attempts/${attemptId}/result`);
        if (resultRes.ok) {
          const resultData = await resultRes.json();
          onSubmitted(resultData);
          return;
        }
      } catch {
        // Fallback
      }
      setIsSubmitting(false);
    }
  }, [attemptId, isSubmitting, onSubmitted, retryFailedSaves]);

  const handleAutoSubmit = useCallback(() => {
    void handleFinalSubmit();
  }, [handleFinalSubmit]);

  // Filtered indices by subject
  const visibleIndices = useMemo(() => {
    if (activeSubject === "ALL") return questions.map((_, i) => i);
    return questions
      .map((q, i) => (q.subjectCode === activeSubject ? i : -1))
      .filter((i) => i !== -1);
  }, [questions, activeSubject]);

  // Visited marking with autosave
  const markVisited = useCallback(
    (targetIndex: number) => {
      const targetQ = questions[targetIndex];
      if (!targetQ) return;

      const existing = answersRef.current[targetQ.id];
      if (existing?.visited) return;

      const updated: StudentAnswerState = {
        ...(existing || {
          questionId: targetQ.id,
          markedForReview: false,
          timeSpentSeconds: 0,
        }),
        visited: true,
      };
      const next = { ...answersRef.current, [targetQ.id]: updated };
      answersRef.current = next;
      setAnswers(next);
      void saveAnswer(updated);
    },
    [questions, saveAnswer]
  );

  // Option selection with immediate server autosave
  const handleSelectOption = useCallback(
    (optionId: string) => {
      const timeSpentSeconds = flushActiveQuestionTime();
      const existing = answersRef.current[currentQuestion.id] || {
        questionId: currentQuestion.id,
        markedForReview: false,
        visited: true,
        timeSpentSeconds,
      };
      const updated: StudentAnswerState = {
        ...existing,
        selectedOptionId: optionId,
        visited: true,
        timeSpentSeconds,
      };
      const next = { ...answersRef.current, [currentQuestion.id]: updated };
      answersRef.current = next;
      setAnswers(next);
      void saveAnswer(updated);
    },
    [currentQuestion.id, flushActiveQuestionTime, saveAnswer]
  );

  // Clear response with server autosave
  const handleClearResponse = useCallback(() => {
    const timeSpentSeconds = flushActiveQuestionTime();
    const existing = answersRef.current[currentQuestion.id];
    if (!existing) return;
    const updated: StudentAnswerState = {
      ...existing,
      selectedOptionId: undefined,
      timeSpentSeconds,
    };
    const next = { ...answersRef.current, [currentQuestion.id]: updated };
    answersRef.current = next;
    setAnswers(next);
    void saveAnswer(updated);
  }, [currentQuestion.id, flushActiveQuestionTime, saveAnswer]);

  // Navigation handlers
  const handlePrev = useCallback(() => {
    setCurrentIndex((idx) => {
      const nextIdx = idx > 0 ? idx - 1 : idx;
      markVisited(nextIdx);
      return nextIdx;
    });
  }, [markVisited]);

  const handleNext = useCallback(() => {
    setCurrentIndex((idx) => {
      const nextIdx = idx < questions.length - 1 ? idx + 1 : idx;
      markVisited(nextIdx);
      return nextIdx;
    });
  }, [markVisited, questions.length]);

  const handleToggleMarkForReview = useCallback(() => {
    const existing = answersRef.current[currentQuestion.id] || {
      questionId: currentQuestion.id,
      visited: true,
      timeSpentSeconds: 0,
    };
    const updated: StudentAnswerState = {
      ...existing,
      markedForReview: !existing.markedForReview,
    };
    const next = { ...answersRef.current, [currentQuestion.id]: updated };
    answersRef.current = next;
    setAnswers(next);
    void saveAnswer(updated);
    handleNext();
  }, [currentQuestion.id, handleNext, saveAnswer]);

  const handleJumpTo = useCallback(
    (index: number) => {
      markVisited(index);
      setCurrentIndex(index);
    },
    [markVisited]
  );

  // Palette status calculator
  const getQuestionStatus = useCallback(
    (qId: string): QuestionStatus => getQuestionPaletteStatus(answers[qId]),
    [answers],
  );

  // Summary counts
  const summaryCounts: SummaryCounts = useMemo(
    () => computePaletteSummaryCounts(questions, getQuestionStatus),
    [getQuestionStatus, questions],
  );

  const attemptedCount = summaryCounts.answered + summaryCounts.answeredAndMarked;
  const remainingCount = summaryCounts.notAnswered + summaryCounts.notVisited;
  const progressPercent = Math.round((attemptedCount / questions.length) * 100);

  return (
    <div className="flex flex-col h-screen w-full bg-slate-100 font-sans text-slate-900 select-none overflow-hidden">
      {/* 01. EXAMINATION TOP CONTROL BAR */}
      <ExamHeader
        code={initialAttempt.code}
        title={initialAttempt.title}
        expiresAt={expiresAt}
        initialSecondsRemaining={initialSeconds}
        onAutoSubmit={handleAutoSubmit}
        saveStatus={saveStatus}
        langMode={langMode}
        onLangChange={setLangMode}
        isFullscreen={isFullscreen}
        onToggleFullscreen={toggleFullscreen}
        attemptedCount={attemptedCount}
        totalQuestions={questions.length}
        onOpenMobilePalette={() => setIsMobilePaletteOpen(true)}
        onOpenSubmitDialog={() => setIsSubmitDialogOpen(true)}
        onOpenExitDialog={() => setIsExitDialogOpen(true)}
      />

      {/* 02. SUBJECT SECTION TABS */}
      <div className="flex shrink-0 items-center gap-1.5 border-b border-slate-200 bg-white px-4 py-2 overflow-x-auto text-xs font-semibold">
        <button
          type="button"
          onClick={() => setActiveSubject("ALL")}
          className={`flex items-center gap-1.5 rounded-full px-3 py-1 transition ${
            activeSubject === "ALL"
              ? "bg-brand-blue text-white shadow-xs"
              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
          }`}
        >
          <span>All Subjects</span>
          <span className="rounded-full bg-slate-700/50 px-1.5 py-0.5 font-mono text-2xs text-white">
            {questions.length}
          </span>
        </button>

        {initialAttempt.subjects.map((sub) => {
          const isSelected = activeSubject === sub.code;
          return (
            <button
              key={sub.code}
              type="button"
              onClick={() => setActiveSubject(sub.code)}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1 transition ${
                isSelected
                  ? "bg-brand-red text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <span>{sub.name}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 font-mono text-2xs ${
                  isSelected
                    ? "bg-white/20 text-white"
                    : "bg-slate-200 text-slate-700"
                }`}
              >
                {sub.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* 03. MAIN BODY: LEFT QUESTION VIEWPORT & RIGHT PALETTE */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <ExamQuestionView
          currentQuestion={currentQuestion}
          currentIndex={currentIndex}
          totalQuestions={questions.length}
          currentAnswer={currentAnswer}
          langMode={langMode}
          onSelectOption={handleSelectOption}
          onClearResponse={handleClearResponse}
          onToggleMarkForReview={handleToggleMarkForReview}
          onPrev={handlePrev}
          onNext={handleNext}
        />

        <ExamPaletteSidebar
          questions={questions}
          visibleIndices={visibleIndices}
          currentIndex={currentIndex}
          summaryCounts={summaryCounts}
          attemptedCount={attemptedCount}
          remainingCount={remainingCount}
          progressPercent={progressPercent}
          getQuestionStatus={getQuestionStatus}
          onJumpTo={handleJumpTo}
          onSubmitClick={() => setIsSubmitDialogOpen(true)}
        />
      </div>

      {/* 03b. MOBILE QUESTION PALETTE DIALOG */}
      <MobilePaletteDialog
        open={isMobilePaletteOpen}
        onOpenChange={setIsMobilePaletteOpen}
        questions={questions}
        visibleIndices={visibleIndices}
        currentIndex={currentIndex}
        summaryCounts={summaryCounts}
        attemptedCount={attemptedCount}
        remainingCount={remainingCount}
        progressPercent={progressPercent}
        getQuestionStatus={getQuestionStatus}
        onJumpTo={handleJumpTo}
        onSubmitClick={() => setIsSubmitDialogOpen(true)}
      />

      {/* 04. SUBMIT CONFIRMATION DIALOG */}
      <SubmitConfirmDialog
        open={isSubmitDialogOpen}
        onOpenChange={setIsSubmitDialogOpen}
        answeredCount={attemptedCount}
        unattemptedCount={remainingCount}
        markedCount={summaryCounts.marked}
        expiresAt={expiresAt}
        initialSecondsRemaining={initialSeconds}
        isSubmitting={isSubmitting}
        onConfirmSubmit={handleFinalSubmit}
      />

      {/* 05. EXIT CONFIRMATION DIALOG */}
      <ExitConfirmDialog
        open={isExitDialogOpen}
        onOpenChange={setIsExitDialogOpen}
        onExit={() => router.push("/dashboard/student")}
      />
    </div>
  );
}
