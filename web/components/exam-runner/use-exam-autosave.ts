"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { StudentAnswerState } from "./exam.types";

export type SaveStatus = "saved" | "saving" | "error" | "offline";

export interface ExamAutosaveControllerOptions {
  attemptId: string;
  fetchImpl?: typeof fetch;
  isOnline?: () => boolean;
  onStatusChange?: (status: SaveStatus) => void;
  onSavedAt?: (date: Date) => void;
  onError?: (message: string | null) => void;
}

/**
 * Creates a serialized, race-safe autosave controller for CBT exam answers.
 * Extracted for direct unit testing of lost-answer prevention and expiry flush.
 */
export function createExamAutosaveController({
  attemptId,
  fetchImpl = fetch,
  isOnline = () => (typeof navigator !== "undefined" ? navigator.onLine : true),
  onStatusChange,
  onSavedAt,
  onError,
}: ExamAutosaveControllerOptions) {
  const seqMap = new Map<string, number>();
  const questionChainMap = new Map<string, Promise<boolean>>();
  const inFlightPromises = new Set<Promise<boolean>>();
  const retryQueue = new Map<string, StudentAnswerState>();
  let inFlightCount = 0;

  const saveAnswer = (answer: StudentAnswerState): Promise<boolean> => {
    const qId = answer.questionId;
    const nextSeq = (seqMap.get(qId) || 0) + 1;
    seqMap.set(qId, nextSeq);

    const prevChain = questionChainMap.get(qId) ?? Promise.resolve(true);
    const runSave = prevChain.then(async (): Promise<boolean> => {
      if (!isOnline()) {
        retryQueue.set(qId, answer);
        onStatusChange?.("offline");
        return false;
      }

      onStatusChange?.("saving");
      onError?.(null);
      inFlightCount += 1;

      try {
        const payload = {
          questionId: answer.questionId,
          selectedOptionId: answer.selectedOptionId || null,
          numericalAnswer: answer.numericalAnswer || null,
          isMarkedForReview: answer.markedForReview,
          isVisited: answer.visited,
          timeSpentSeconds: answer.timeSpentSeconds,
        };

        const res = await fetchImpl(`/api/exam/attempts/${attemptId}/answer`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          keepalive: true,
        });

        if (seqMap.get(qId) !== nextSeq) {
          return true;
        }

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.message || "Failed to save answer");
        }

        retryQueue.delete(qId);
        onStatusChange?.("saved");
        onSavedAt?.(new Date());
        return true;
      } catch (err) {
        if (seqMap.get(qId) === nextSeq) {
          retryQueue.set(qId, answer);
          onStatusChange?.("error");
          onError?.(
            err instanceof Error
              ? err.message
              : "Network error while saving response",
          );
        }
        return false;
      } finally {
        inFlightCount = Math.max(0, inFlightCount - 1);
      }
    });

    questionChainMap.set(qId, runSave);
    inFlightPromises.add(runSave);
    void runSave.finally(() => {
      inFlightPromises.delete(runSave);
      if (questionChainMap.get(qId) === runSave) {
        questionChainMap.delete(qId);
      }
    });

    return runSave;
  };

  const flushRetryQueue = async (): Promise<void> => {
    if (inFlightPromises.size > 0) {
      await Promise.allSettled(Array.from(inFlightPromises));
    }

    if (retryQueue.size === 0) {
      if (isOnline()) {
        onStatusChange?.("saved");
      }
      return;
    }

    const items = Array.from(retryQueue.values());
    for (const item of items) {
      await saveAnswer(item);
    }
  };

  return {
    saveAnswer,
    flushRetryQueue,
    hasPendingWork: () => retryQueue.size > 0 || inFlightCount > 0,
    getRetryQueueSize: () => retryQueue.size,
  };
}

interface UseExamAutosaveOptions {
  attemptId: string;
}

export function useExamAutosave({ attemptId }: UseExamAutosaveOptions) {
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saved");
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(new Date());
  const [saveError, setSaveError] = useState<string | null>(null);
  const isOnlineRef = useRef<boolean>(
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );

  const controllerRef = useRef<ReturnType<
    typeof createExamAutosaveController
  > | null>(null);

  const getController = useCallback(() => {
    if (controllerRef.current == null) {
      controllerRef.current = createExamAutosaveController({
        attemptId,
        isOnline: () =>
          isOnlineRef.current &&
          (typeof navigator === "undefined" || navigator.onLine),
        onStatusChange: setSaveStatus,
        onSavedAt: setLastSavedAt,
        onError: setSaveError,
      });
    }
    return controllerRef.current;
  }, [attemptId]);

  const saveAnswer = useCallback(
    (answer: StudentAnswerState): Promise<boolean> =>
      getController().saveAnswer(answer),
    [getController],
  );

  const flushRetryQueue = useCallback(
    (): Promise<void> => getController().flushRetryQueue(),
    [getController],
  );

  // Warn before closing/reloading tab if answers are still queued or in-flight
  useEffect(() => {
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      if (getController().hasPendingWork()) {
        event.preventDefault();
      }
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [getController]);

  // Network offline / online detection
  useEffect(() => {
    function handleOnline() {
      isOnlineRef.current = true;
      setSaveStatus("saving");
      void flushRetryQueue();
    }

    function handleOffline() {
      isOnlineRef.current = false;
      setSaveStatus("offline");
    }

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [flushRetryQueue]);

  return {
    saveStatus,
    lastSavedAt,
    saveError,
    saveAnswer,
    retryFailedSaves: flushRetryQueue,
  };
}
