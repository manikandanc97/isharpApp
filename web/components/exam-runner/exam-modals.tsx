"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Flag,
  HelpCircle,
  LayoutGrid,
  Loader2,
  LogOut,
  Send,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { ExamQuestion, QuestionStatus } from "./exam.types";
import {
  ExamPaletteGrid,
  ExamPaletteLegend,
  type SummaryCounts,
} from "./exam-palette";
import { formatExamTimer } from "./use-exam-timer";
import { ExamExitConfirmDialog } from "@/components/shared/examination/exam-confirm-dialog";

// ----------------------------------------------------------------------------
// 1. SUBMIT CONFIRMATION DIALOG
// ----------------------------------------------------------------------------

interface SubmitConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  answeredCount: number;
  unattemptedCount: number;
  markedCount: number;
  expiresAt: string;
  initialSecondsRemaining: number;
  isSubmitting: boolean;
  onConfirmSubmit: () => void;
}

function getWallSecondsLeft(expiresAt: string, fallback: number): number {
  const diff = Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000);
  return Number.isFinite(diff) ? Math.max(0, diff) : fallback;
}

export function SubmitConfirmDialog({
  open,
  onOpenChange,
  answeredCount,
  unattemptedCount,
  markedCount,
  expiresAt,
  initialSecondsRemaining,
  isSubmitting,
  onConfirmSubmit,
}: SubmitConfirmDialogProps) {
  const [secondsRemaining, setSecondsRemaining] = useState(() =>
    getWallSecondsLeft(expiresAt, initialSecondsRemaining),
  );

  useEffect(() => {
    if (!open) return;
    const sync = () =>
      setSecondsRemaining(getWallSecondsLeft(expiresAt, initialSecondsRemaining));
    sync();
    const id = setInterval(sync, 1000);
    return () => clearInterval(id);
  }, [open, expiresAt, initialSecondsRemaining]);
  return (
    <Dialog open={open} onOpenChange={(val) => !isSubmitting && onOpenChange(val)}>
      <DialogContent className="max-w-md p-6 sm:p-7">
        <DialogHeader className="space-y-1.5 text-center">
          <div className="mx-auto grid size-12 place-items-center rounded-full bg-rose-100 text-brand-red">
            <Send className="size-6" />
          </div>
          <DialogTitle className="text-lg font-bold text-slate-900">
            Submit Examination?
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-600">
            Please review your question attempt summary before final submission. Once submitted, your examination is sealed and cannot be resumed.
          </DialogDescription>
        </DialogHeader>

        {/* Attempt Matrix */}
        <div className="grid grid-cols-3 gap-2.5 my-3 text-center">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
            <CheckCircle2 className="mx-auto size-4 text-emerald-600" />
            <p className="mt-1 font-mono text-base font-bold text-emerald-700">
              {answeredCount}
            </p>
            <p className="text-3xs font-semibold text-emerald-800">Answered</p>
          </div>

          <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3">
            <HelpCircle className="mx-auto size-4 text-rose-600" />
            <p className="mt-1 font-mono text-base font-bold text-rose-700">
              {unattemptedCount}
            </p>
            <p className="text-3xs font-semibold text-rose-800">Unanswered</p>
          </div>

          <div className="rounded-xl border border-purple-200 bg-purple-50/70 p-3">
            <Flag className="mx-auto size-4 text-purple-600" />
            <p className="mt-1 font-mono text-base font-bold text-purple-700">
              {markedCount}
            </p>
            <p className="text-3xs font-semibold text-purple-800">Review</p>
          </div>
        </div>

        {/* Time Remaining Warning */}
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-xs text-amber-900">
          <Clock className="size-4 shrink-0 text-amber-600" />
          <p>
            You still have <strong>{formatExamTimer(secondsRemaining)}</strong> remaining.
          </p>
        </div>

        <DialogFooter className="mt-2 flex flex-col gap-2 sm:flex-row sm:justify-end">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSubmitting}
            className="rounded-full text-xs font-semibold"
          >
            Return to Exam
          </Button>
          <Button
            onClick={onConfirmSubmit}
            disabled={isSubmitting}
            className="rounded-full bg-brand-red text-xs font-bold text-white shadow-primary hover:bg-brand-red-hover disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="mr-1.5 size-4 animate-spin" />
                Sealing Attempt &amp; Evaluating...
              </>
            ) : (
              <>
                <Send className="mr-1.5 size-4" />
                Confirm &amp; Final Submit
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ----------------------------------------------------------------------------
// 2. EXIT CONFIRMATION DIALOG
// ----------------------------------------------------------------------------

interface ExitConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onExit: () => void;
}

export function ExitConfirmDialog({
  open,
  onOpenChange,
  onExit,
}: ExitConfirmDialogProps) {
  return (
    <ExamExitConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      onExit={onExit}
      title="Exit to Dashboard?"
      description="Your examination timer continues running in the background. You can resume this attempt from your Student Dashboard before the test window expires."
      cancelLabel="Continue Examination"
      confirmLabel="Exit Dashboard"
      titleIcon={<AlertTriangle className="size-5 text-rose-600" />}
      confirmIcon={<LogOut className="mr-1.5 size-3.5" />}
    />
  );
}

// ----------------------------------------------------------------------------
// 3. MOBILE QUESTION PALETTE DIALOG
// ----------------------------------------------------------------------------

interface MobilePaletteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  questions: ExamQuestion[];
  visibleIndices: number[];
  currentIndex: number;
  summaryCounts: SummaryCounts;
  attemptedCount: number;
  remainingCount: number;
  progressPercent: number;
  getQuestionStatus: (qId: string) => QuestionStatus;
  onJumpTo: (index: number) => void;
  onSubmitClick: () => void;
}

export function MobilePaletteDialog({
  open,
  onOpenChange,
  questions,
  visibleIndices,
  currentIndex,
  summaryCounts,
  attemptedCount,
  progressPercent,
  getQuestionStatus,
  onJumpTo,
  onSubmitClick,
}: MobilePaletteDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm p-4 sm:p-5 max-h-[85vh] flex flex-col">
        <DialogHeader className="space-y-1">
          <div className="flex items-center justify-between">
            <DialogTitle className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <LayoutGrid className="size-4 text-brand-red" />
              <span>Question Palette</span>
            </DialogTitle>
          </div>
          <DialogDescription className="text-3xs text-slate-500 font-mono">
            {attemptedCount}/{questions.length} Attempted ({progressPercent}%)
          </DialogDescription>
        </DialogHeader>

        {/* Legend */}
        <div className="border-y border-slate-100 py-2.5">
          <ExamPaletteLegend
            summaryCounts={summaryCounts}
            showNotVisited={false}
            compact
          />
        </div>

        {/* Numbers Grid */}
        <div className="flex-1 overflow-y-auto py-3">
          <ExamPaletteGrid
            questions={questions}
            visibleIndices={visibleIndices}
            currentIndex={currentIndex}
            getQuestionStatus={getQuestionStatus}
            onJumpTo={(qIdx) => {
              onJumpTo(qIdx);
              onOpenChange(false);
            }}
            compact
          />
        </div>

        <DialogFooter className="pt-2 border-t border-slate-100">
          <Button
            onClick={() => {
              onOpenChange(false);
              onSubmitClick();
            }}
            className="w-full rounded-full bg-brand-red text-xs font-bold text-white shadow-primary hover:bg-brand-red-hover"
          >
            <Send className="mr-1.5 size-3.5" />
            Submit Examination
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
