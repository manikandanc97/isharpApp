import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SelectedQuestionItem } from "../types";
import { fetchTestDetail, saveTestConfiguration } from "./test-editor.api";
import type {
  EditorFormState,
  EditorTab,
  LiveTestEditorProps,
} from "./test-editor.types";
import {
  buildDefaultAllocations,
  createInitialState,
} from "./test-editor.utils";
import {
  buildSaveTestPayload,
  computeEditorMetrics,
  validateSubjectAllocations,
  validateTestActivation,
} from "./test-editor.validation";
import { useTestBankPicker } from "./use-test-bank-picker";
import { useTestQuestionSelection } from "./use-test-question-selection";

export function useLiveTestEditor({
  mode,
  selectedTest,
  categories,
  selectedCategoryId,
  examConfig,
  onDirtyChange,
  onSaved,
  onError,
}: Pick<
  LiveTestEditorProps,
  | "mode"
  | "selectedTest"
  | "categories"
  | "selectedCategoryId"
  | "examConfig"
  | "onDirtyChange"
  | "onSaved"
  | "onError"
>) {
  const [activeTab, setActiveTab] = useState<EditorTab>("details");
  const [form, setForm] = useState<EditorFormState | null>(null);
  const [savedSnapshot, setSavedSnapshot] = useState<string>("");
  const [loadedQuestions, setLoadedQuestions] = useState<
    SelectedQuestionItem[]
  >([]);
  const [savedQuestionsSnapshot, setSavedQuestionsSnapshot] = useState<
    SelectedQuestionItem[]
  >([]);
  const [legacyTotalQuestions, setLegacyTotalQuestions] = useState<
    number | null
  >(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDefaultOpen, setConfirmDefaultOpen] = useState(false);
  const [expandedSubjects, setExpandedSubjects] = useState<
    Record<string, boolean>
  >({});
  const [chapterSearch, setChapterSearch] = useState<Record<string, string>>(
    {},
  );
  const [previewQuestion, setPreviewQuestion] =
    useState<SelectedQuestionItem | null>(null);
  const [replaceTargetId, setReplaceTargetId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const hasAttempts = mode === "edit" && (selectedTest?.attemptCount ?? 0) > 0;

  const isDirty = useMemo(() => {
    if (!form || !savedSnapshot) return false;
    return JSON.stringify(form) !== savedSnapshot;
  }, [form, savedSnapshot]);

  useEffect(() => {
    onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);

  const updateForm = useCallback(
    (updater: (prev: EditorFormState) => EditorFormState) => {
      setForm((prev) => (prev ? updater(prev) : prev));
    },
    [],
  );

  const metrics = useMemo(
    () => computeEditorMetrics(form, examConfig, legacyTotalQuestions),
    [form, examConfig, legacyTotalQuestions],
  );

  const allocationErrors = useMemo(
    () => validateSubjectAllocations(form),
    [form],
  );

  const activationErrors = useMemo(
    () =>
      validateTestActivation(
        form,
        metrics,
        allocationErrors,
        loadedQuestions.length,
      ),
    [form, metrics, allocationErrors, loadedQuestions.length],
  );

  const bankPicker = useTestBankPicker({
    active:
      activeTab === "questions" &&
      (form?.questionSelectionMode === "MANUAL" || Boolean(replaceTargetId)),
    examConfig,
  });

  const selection = useTestQuestionSelection({
    form,
    hasAttempts,
    totalQuestions: metrics.totalQuestions,
    enabledSubjects: metrics.enabledSubjects,
    allocationErrors,
    bankItems: bankPicker.bankItems,
    loadedQuestions,
    setLoadedQuestions,
    replaceTargetId,
    setReplaceTargetId,
    updateForm,
    onError,
  });

  const { setShortages } = selection;

  useEffect(() => {
    abortRef.current?.abort();

    if (!examConfig || mode === "empty") {
      const timer = window.setTimeout(() => {
        setForm(null);
        setSavedSnapshot("");
        setLoadedQuestions([]);
        setSavedQuestionsSnapshot([]);
        setLegacyTotalQuestions(null);
        setShortages([]);
        setReplaceTargetId(null);
        onDirtyChange(false);
      }, 0);
      return () => window.clearTimeout(timer);
    }

    if (mode === "create") {
      const timer = window.setTimeout(() => {
        const next = createInitialState(
          examConfig,
          selectedCategoryId ?? categories[0]?.id ?? "",
        );
        setForm(next);
        setSavedSnapshot(JSON.stringify(next));
        setLoadedQuestions([]);
        setSavedQuestionsSnapshot([]);
        setLegacyTotalQuestions(null);
        setShortages([]);
        setReplaceTargetId(null);
        setActiveTab("details");
        onDirtyChange(false);
      }, 0);
      return () => window.clearTimeout(timer);
    }

    if (mode === "edit" && selectedTest?.id) {
      const controller = new AbortController();
      abortRef.current = controller;

      const timer = window.setTimeout(() => {
        setLoadingDetail(true);
        setShortages([]);
        setReplaceTargetId(null);

        const fallbackCategoryId =
          selectedTest.categoryId ?? selectedCategoryId ?? "";

        fetchTestDetail(
          selectedTest.id,
          examConfig,
          fallbackCategoryId,
          controller.signal,
        )
          .then((result) => {
            if (controller.signal.aborted) return;
            setForm(result.form);
            setSavedSnapshot(JSON.stringify(result.form));
            setLoadedQuestions(result.questions);
            setSavedQuestionsSnapshot(result.questions);
            setLegacyTotalQuestions(result.legacyTotalQuestions);
            onDirtyChange(false);
          })
          .catch((err) => {
            if (!controller.signal.aborted) {
              onError(
                err instanceof Error
                  ? err.message
                  : "Failed to load test details",
              );
            }
          })
          .finally(() => {
            if (!controller.signal.aborted) {
              setLoadingDetail(false);
            }
          });
      }, 0);

      return () => {
        window.clearTimeout(timer);
        controller.abort();
      };
    }
  }, [
    mode,
    selectedTest?.id,
    selectedTest?.categoryId,
    examConfig,
    selectedCategoryId,
    categories,
    onDirtyChange,
    onError,
    setShortages,
    setReplaceTargetId,
  ]);

  const handleSave = useCallback(async (): Promise<boolean> => {
    if (!form || !examConfig || mode === "empty") return false;
    if (activationErrors.length > 0) {
      onError(activationErrors[0]);
      return false;
    }
    setSaving(true);
    try {
      const payload = buildSaveTestPayload(
        form,
        examConfig,
        metrics,
        hasAttempts,
      );
      const data = await saveTestConfiguration(
        mode,
        selectedTest?.id,
        payload,
      );

      setSavedSnapshot(JSON.stringify(form));
      setSavedQuestionsSnapshot(loadedQuestions);
      onDirtyChange(false);
      const isCreate = mode === "create";
      await onSaved(
        data.id ?? selectedTest?.id ?? "",
        isCreate,
        isCreate ? "Test created successfully" : "Changes saved",
      );
      return true;
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to save test");
      return false;
    } finally {
      setSaving(false);
    }
  }, [
    form,
    examConfig,
    mode,
    activationErrors,
    metrics,
    hasAttempts,
    selectedTest,
    loadedQuestions,
    onDirtyChange,
    onSaved,
    onError,
  ]);

  const handleDiscard = useCallback(() => {
    if (!savedSnapshot) return;
    const parsed: EditorFormState = JSON.parse(savedSnapshot);
    setForm(parsed);
    setLoadedQuestions(savedQuestionsSnapshot);
    setShortages([]);
    setReplaceTargetId(null);
    onDirtyChange(false);
  }, [
    savedSnapshot,
    savedQuestionsSnapshot,
    onDirtyChange,
    setShortages,
    setReplaceTargetId,
  ]);

  const applyDefaultNeetPattern = useCallback(() => {
    if (!examConfig) return;
    updateForm((prev) => ({
      ...prev,
      examPatternMode: "DEFAULT_NEET",
      durationMode: "AUTOMATIC",
      correctMarks: examConfig.defaultPattern.correctMarks,
      negativeMarks: examConfig.defaultPattern.negativeMarks,
      hasNegativeMarking: true,
      subjectAllocations: buildDefaultAllocations(examConfig),
    }));
    setShortages([]);
    setConfirmDefaultOpen(false);
  }, [examConfig, updateForm, setShortages]);

  return {
    activeTab,
    setActiveTab,
    form,
    loadedQuestions,
    setLoadedQuestions,
    loadingDetail,
    saving,
    confirmDefaultOpen,
    setConfirmDefaultOpen,
    expandedSubjects,
    setExpandedSubjects,
    chapterSearch,
    setChapterSearch,
    previewQuestion,
    setPreviewQuestion,
    hasAttempts,
    isDirty,
    updateForm,
    metrics,
    allocationErrors,
    activationErrors,
    ...bankPicker,
    ...selection,
    handleSave,
    handleDiscard,
    applyDefaultNeetPattern,
  };
}
