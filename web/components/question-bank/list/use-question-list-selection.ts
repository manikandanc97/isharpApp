import { useCallback, useState } from "react";
import type { Question } from "../types";

export function useQuestionListSelection(
  displayedQuestions: Question[],
  paginatedQuestions: Question[],
) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const toggleSelectOne = useCallback((id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }, []);

  const isPageAllSelected =
    paginatedQuestions.length > 0 &&
    paginatedQuestions.every((q) => selectedIds.includes(q.id));

  const isAllSelected =
    displayedQuestions.length > 0 &&
    displayedQuestions.every((q) => selectedIds.includes(q.id));

  const toggleSelectPage = useCallback(() => {
    if (isPageAllSelected) {
      const pageIds = new Set(paginatedQuestions.map((q) => q.id));
      setSelectedIds((prev) => prev.filter((id) => !pageIds.has(id)));
    } else {
      setSelectedIds((prev) =>
        Array.from(
          new Set([...prev, ...paginatedQuestions.map((q) => q.id)]),
        ),
      );
    }
  }, [isPageAllSelected, paginatedQuestions]);

  const toggleSelectAll = useCallback(() => {
    setSelectedIds(isAllSelected ? [] : displayedQuestions.map((q) => q.id));
  }, [isAllSelected, displayedQuestions]);

  const removeSelectedIds = useCallback((idsToRemove: Set<string>) => {
    setSelectedIds((prev) => prev.filter((id) => !idsToRemove.has(id)));
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedIds([]);
  }, []);

  return {
    selectedIds,
    isPageAllSelected,
    isAllSelected,
    toggleSelectOne,
    toggleSelectPage,
    toggleSelectAll,
    removeSelectedIds,
    clearSelection,
  };
}
