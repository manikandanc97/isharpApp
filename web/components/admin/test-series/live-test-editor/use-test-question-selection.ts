import { useCallback, useMemo, useState } from "react";
import type {
  QuestionShortageDetail,
  SelectedQuestionItem,
  SubjectAllocationItem,
} from "../types";
import { generateTestQuestions } from "./test-editor.api";
import type { EditorFormState } from "./test-editor.types";

interface UseTestQuestionSelectionOptions {
  form: EditorFormState | null;
  hasAttempts: boolean;
  totalQuestions: number;
  enabledSubjects: SubjectAllocationItem[];
  allocationErrors: string[];
  bankItems: SelectedQuestionItem[];
  loadedQuestions: SelectedQuestionItem[];
  setLoadedQuestions: React.Dispatch<
    React.SetStateAction<SelectedQuestionItem[]>
  >;
  replaceTargetId: string | null;
  setReplaceTargetId: React.Dispatch<React.SetStateAction<string | null>>;
  updateForm: (updater: (prev: EditorFormState) => EditorFormState) => void;
  onError: (msg: string) => void;
}

export function useTestQuestionSelection({
  form,
  hasAttempts,
  totalQuestions,
  enabledSubjects,
  allocationErrors,
  bankItems,
  loadedQuestions,
  setLoadedQuestions,
  replaceTargetId,
  setReplaceTargetId,
  updateForm,
  onError,
}: UseTestQuestionSelectionOptions) {
  const [shortages, setShortages] = useState<QuestionShortageDetail[]>([]);
  const [generating, setGenerating] = useState(false);

  const selectedIdSet = useMemo(
    () => new Set(loadedQuestions.map((q) => q.id)),
    [loadedQuestions],
  );

  const handleGenerateQuestions = useCallback(async () => {
    if (!form || allocationErrors.length > 0) {
      if (allocationErrors.length > 0) onError(allocationErrors[0]);
      return;
    }
    if (enabledSubjects.length === 0) {
      onError("Enable at least one subject in Subjects & Chapters first.");
      return;
    }
    setGenerating(true);
    setShortages([]);
    try {
      const data = await generateTestQuestions(enabledSubjects);
      if (data.shortages.length > 0) {
        setShortages(data.shortages);
      } else {
        setShortages([]);
        setLoadedQuestions(data.questions);
        updateForm((prev) => ({
          ...prev,
          questionIds: data.questions.map((q) => q.id),
        }));
      }
    } catch (err) {
      onError(
        err instanceof Error ? err.message : "Failed to generate questions",
      );
    } finally {
      setGenerating(false);
    }
  }, [
    form,
    allocationErrors,
    enabledSubjects,
    onError,
    setLoadedQuestions,
    updateForm,
  ]);

  const toggleManualQuestion = useCallback(
    (q: SelectedQuestionItem) => {
      if (hasAttempts || !form) return;
      if (replaceTargetId) {
        const next = loadedQuestions.map((item) =>
          item.id === replaceTargetId ? q : item,
        );
        setLoadedQuestions(next);
        updateForm((prev) => ({ ...prev, questionIds: next.map((i) => i.id) }));
        setReplaceTargetId(null);
        return;
      }
      if (selectedIdSet.has(q.id)) {
        const next = loadedQuestions.filter((item) => item.id !== q.id);
        setLoadedQuestions(next);
        updateForm((prev) => ({ ...prev, questionIds: next.map((i) => i.id) }));
      } else {
        if (loadedQuestions.length >= totalQuestions) {
          onError(`Already selected ${totalQuestions} questions.`);
          return;
        }
        const next = [...loadedQuestions, q];
        setLoadedQuestions(next);
        updateForm((prev) => ({ ...prev, questionIds: next.map((i) => i.id) }));
      }
    },
    [
      hasAttempts,
      form,
      replaceTargetId,
      loadedQuestions,
      selectedIdSet,
      totalQuestions,
      onError,
      setLoadedQuestions,
      setReplaceTargetId,
      updateForm,
    ],
  );

  const handleBulkSelectPage = useCallback(() => {
    if (hasAttempts || !form) return;
    const existing = new Set(loadedQuestions.map((q) => q.id));
    const next = [...loadedQuestions];
    for (const item of bankItems) {
      if (next.length >= totalQuestions) break;
      if (!existing.has(item.id)) {
        existing.add(item.id);
        next.push(item);
      }
    }
    setLoadedQuestions(next);
    updateForm((prev) => ({ ...prev, questionIds: next.map((i) => i.id) }));
  }, [
    hasAttempts,
    form,
    loadedQuestions,
    bankItems,
    totalQuestions,
    setLoadedQuestions,
    updateForm,
  ]);

  return {
    shortages,
    setShortages,
    generating,
    replaceTargetId,
    setReplaceTargetId,
    selectedIdSet,
    handleGenerateQuestions,
    toggleManualQuestion,
    handleBulkSelectPage,
  };
}
