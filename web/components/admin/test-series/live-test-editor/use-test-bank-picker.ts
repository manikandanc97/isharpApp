import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import type { ExamPatternConfigResponse, SelectedQuestionItem } from "../types";
import { searchBankQuestions } from "./test-editor.api";

interface UseTestBankPickerOptions {
  active: boolean;
  examConfig: ExamPatternConfigResponse | null;
}

export function useTestBankPicker({
  active,
  examConfig,
}: UseTestBankPickerOptions) {
  const [bankQuery, setBankQuery] = useState("");
  const debouncedQuery = useDebouncedValue(bankQuery, 250);
  const [bankSubject, setBankSubject] = useState("ALL");
  const [bankChapter, setBankChapter] = useState("ALL");
  const [bankDifficulty, setBankDifficulty] = useState("ALL");
  const [bankPage, setBankPage] = useState(1);
  const [bankTotalPages, setBankTotalPages] = useState(1);
  const [bankTotal, setBankTotal] = useState(0);
  const [bankItems, setBankItems] = useState<SelectedQuestionItem[]>([]);
  const [bankLoading, setBankLoading] = useState(false);

  const abortRef = useRef<AbortController | null>(null);

  const loadBankQuestions = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setBankLoading(true);
    try {
      const data = await searchBankQuestions({
        page: bankPage,
        subjectCode: bankSubject,
        chapterId: bankChapter,
        difficulty: bankDifficulty,
        query: debouncedQuery,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setBankItems(data.items);
      setBankTotalPages(data.totalPages);
      setBankTotal(data.total);
    } catch {
      // handled gracefully
    } finally {
      if (!controller.signal.aborted) {
        setBankLoading(false);
      }
    }
  }, [bankPage, bankSubject, bankChapter, bankDifficulty, debouncedQuery]);

  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(() => void loadBankQuestions(), 0);
    return () => {
      window.clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [active, loadBankQuestions]);

  const availableChaptersForBank = useMemo(() => {
    if (!examConfig || bankSubject === "ALL") return [];
    return (
      examConfig.subjects.find((s) => s.subjectCode === bankSubject)?.chapters ??
      []
    );
  }, [bankSubject, examConfig]);

  return {
    bankQuery,
    setBankQuery,
    bankSubject,
    setBankSubject,
    bankChapter,
    setBankChapter,
    bankDifficulty,
    setBankDifficulty,
    bankPage,
    setBankPage,
    bankTotalPages,
    bankTotal,
    bankItems,
    bankLoading,
    availableChaptersForBank,
  };
}
