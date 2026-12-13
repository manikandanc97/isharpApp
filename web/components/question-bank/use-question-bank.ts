"use client";

import { useCallback, useEffect, useState } from "react";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { request } from "./helpers";
import type { Question } from "./types";
import { useQuestionBankFilters } from "./use-question-bank-filters";
import { useQuestionDraftEditor } from "./use-question-draft-editor";
import { useQuestionImport } from "./use-question-import";

export type { SubjectFilter } from "./use-question-bank-filters";
export { useQuestionBankFilters } from "./use-question-bank-filters";
export { useQuestionDraftEditor } from "./use-question-draft-editor";
export { useQuestionImport } from "./use-question-import";

const QUESTION_BANK_PAGE_LIMIT = 50;

interface PaginatedQuestionsResponse {
  items: Question[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  subjectCounts?: Record<string, number>;
}

export function useQuestionBank() {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [serverPage, setServerPage] = useState(1);
  const [serverTotal, setServerTotal] = useState(0);
  const [serverTotalPages, setServerTotalPages] = useState(1);
  const [serverSubjectCounts, setServerSubjectCounts] = useState<{
    PHYSICS: number;
    CHEMISTRY: number;
    BIOLOGY: number;
  } | null>(null);

  const {
    query,
    setQuery,
    tab,
    setTab,
    subjectFilter,
    setSubjectFilter,
    chapterFilter,
    setChapterFilter,
    difficultyFilter,
    setDifficultyFilter,
    typeFilter,
    setTypeFilter,
    languageFilter,
    setLanguageFilter,
    availableChapters,
    visible,
    subjectCounts: localSubjectCounts,
    showingExamples,
    libraryQuestions,
  } = useQuestionBankFilters({
    questions,
    busy,
  });

  const debouncedQuery = useDebouncedValue(query, 250);

  const buildQueryParams = useCallback(
    (page: number, limit: number) => {
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("limit", String(limit));
      params.set("subject", subjectFilter);
      if (debouncedQuery.trim()) params.set("query", debouncedQuery.trim());
      if (difficultyFilter !== "ALL") params.set("difficulty", difficultyFilter);
      if (typeFilter !== "ALL") params.set("type", typeFilter);
      if (languageFilter !== "ALL") params.set("language", languageFilter);
      return params;
    },
    [debouncedQuery, difficultyFilter, languageFilter, subjectFilter, typeFilter],
  );

  const load = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const params = buildQueryParams(serverPage, QUESTION_BANK_PAGE_LIMIT);
      const res = await request<PaginatedQuestionsResponse | Question[]>(
        `questions?${params.toString()}`,
      );
      if (Array.isArray(res)) {
        setQuestions(res);
        setServerTotal(res.length);
        setServerTotalPages(1);
      } else {
        setQuestions(res?.items || []);
        setServerTotal(res?.total ?? 0);
        setServerTotalPages(res?.totalPages ?? 1);
        if (res?.subjectCounts) {
          setServerSubjectCounts({
            PHYSICS: res.subjectCounts.PHYSICS ?? 0,
            CHEMISTRY: res.subjectCounts.CHEMISTRY ?? 0,
            BIOLOGY: res.subjectCounts.BIOLOGY ?? 0,
          });
        }
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Question bank could not load",
      );
    } finally {
      setBusy(false);
    }
  }, [buildQueryParams, serverPage]);

  const fetchAllMatchingQuestions = useCallback(async (): Promise<Question[]> => {
    if (serverTotal <= questions.length && chapterFilter === "ALL") {
      return visible.length > 0 ? visible : questions;
    }
    const all: Question[] = [];
    let page = 1;
    let totalPages = 1;
    do {
      const params = buildQueryParams(page, 250);
      const res = await request<PaginatedQuestionsResponse | Question[]>(
        `questions?${params.toString()}`,
      );
      if (Array.isArray(res)) {
        all.push(...res);
        break;
      }
      all.push(...(res?.items || []));
      totalPages = res?.totalPages ?? 1;
      page += 1;
    } while (page <= totalPages);

    if (chapterFilter === "ALL") return all;
    return all.filter((item) => item.chapter?.title === chapterFilter);
  }, [buildQueryParams, chapterFilter, questions, serverTotal, visible]);

  const serverFilterKey = `${debouncedQuery}|${difficultyFilter}|${languageFilter}|${subjectFilter}|${typeFilter}`;
  const [prevServerFilterKey, setPrevServerFilterKey] = useState(serverFilterKey);
  if (serverFilterKey !== prevServerFilterKey) {
    setPrevServerFilterKey(serverFilterKey);
    setServerPage(1);
  }

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const subjectCounts = serverSubjectCounts ?? localSubjectCounts;

  const {
    draft,
    setDraft,
    editingId,
    setEditingId,
    editorOpen,
    setEditorOpen,
    patchOption,
    chooseCorrect,
    uploadImage,
    save,
    editQuestion,
    createQuestion,
    applyDemoQuestion,
    deleteQuestion,
    bulkDeleteQuestions,
  } = useQuestionDraftEditor({
    subjectFilter,
    setSubjectFilter,
    onQuestionsChanged: load,
    setBusy,
    setError,
    setNotice,
    setQuestions,
    setSelected,
  });

  const {
    importOpen,
    setImportOpen,
    importFile,
    importReport,
    importBusy,
    retryExportBusy,
    retryMode,
    importError,
    setImportError,
    importProgress,
    selectImportFile,
    selectFailedRowsFile,
    downloadFailedRows,
    completePartialImport,
    importExcel,
  } = useQuestionImport({
    onImportSuccess: load,
    setError,
    setNotice,
  });

  return {
    questions,
    selected,
    setSelected,
    draft,
    setDraft,
    query,
    setQuery,
    tab,
    setTab,
    subjectFilter,
    setSubjectFilter,
    chapterFilter,
    setChapterFilter,
    difficultyFilter,
    setDifficultyFilter,
    typeFilter,
    setTypeFilter,
    languageFilter,
    setLanguageFilter,
    availableChapters,
    editingId,
    setEditingId,
    editorOpen,
    setEditorOpen,
    importOpen,
    setImportOpen,
    importFile,
    importReport,
    importBusy,
    retryExportBusy,
    retryMode,
    importError,
    setImportError,
    importProgress,
    busy,
    error,
    setError,
    notice,
    setNotice,
    load,
    patchOption,
    chooseCorrect,
    uploadImage,
    save,
    editQuestion,
    createQuestion,
    applyDemoQuestion,
    deleteQuestion,
    bulkDeleteQuestions,
    selectImportFile,
    selectFailedRowsFile,
    downloadFailedRows,
    completePartialImport,
    importExcel,
    subjectCounts,
    showingExamples,
    libraryQuestions,
    visible,
    serverPage,
    setServerPage,
    serverTotal,
    serverTotalPages,
    pageLimit: QUESTION_BANK_PAGE_LIMIT,
    fetchAllMatchingQuestions,
  };
}
