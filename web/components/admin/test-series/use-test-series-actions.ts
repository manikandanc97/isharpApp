import { useCallback } from "react";
import { api } from "@/components/admin/admin-api";
import type { EditorMode } from "./live-test-editor";
import type { CategoryTestItem, TestSeriesCategory } from "./types";

interface UseTestSeriesActionsOptions {
  categories: TestSeriesCategory[];
  selectedCategoryId: string | null;
  selectedTestId: string | null;
  setSelectedCategoryId: React.Dispatch<React.SetStateAction<string | null>>;
  setSelectedTestId: React.Dispatch<React.SetStateAction<string | null>>;
  setEditorMode: React.Dispatch<React.SetStateAction<EditorMode>>;
  syncUrlParams: (categoryId: string | null, testId: string | null) => void;
  loadBootstrap: () => Promise<void>;
  loadTests: () => Promise<void>;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export function useTestSeriesActions({
  categories,
  selectedCategoryId,
  selectedTestId,
  setSelectedCategoryId,
  setSelectedTestId,
  setEditorMode,
  syncUrlParams,
  loadBootstrap,
  loadTests,
  onNotice,
  onError,
}: UseTestSeriesActionsOptions) {
  const handleAddCategory = useCallback(
    async (name: string) => {
      const data = await api<{ id?: string; name: string }>(
        "test-series/categories",
        {
          method: "POST",
          body: JSON.stringify({ name }),
        },
      );
      onNotice(`Category "${data.name}" added`);
      await loadBootstrap();
      if (data.id) {
        setSelectedCategoryId(data.id);
        setSelectedTestId(null);
        setEditorMode("empty");
        syncUrlParams(data.id, null);
      }
    },
    [
      loadBootstrap,
      onNotice,
      setEditorMode,
      setSelectedCategoryId,
      setSelectedTestId,
      syncUrlParams,
    ],
  );

  const handleRenameCategory = useCallback(
    async (id: string, name: string) => {
      await api("test-series/categories", {
        method: "PATCH",
        body: JSON.stringify({ id, name }),
      });
      onNotice(`Category renamed to "${name}"`);
      await loadBootstrap();
    },
    [loadBootstrap, onNotice],
  );

  const handleDeleteCategory = useCallback(
    async (id: string, moveToCategoryId?: string) => {
      const query = moveToCategoryId
        ? `&moveToCategoryId=${encodeURIComponent(moveToCategoryId)}`
        : "";
      await api(
        `test-series/categories?id=${encodeURIComponent(id)}${query}`,
        { method: "DELETE" },
      );
      onNotice("Category deleted");
      if (selectedCategoryId === id) {
        const nextCat =
          moveToCategoryId ?? categories.find((c) => c.id !== id)?.id ?? null;
        setSelectedCategoryId(nextCat);
        setSelectedTestId(null);
        setEditorMode("empty");
        syncUrlParams(nextCat, null);
      }
      await loadBootstrap();
    },
    [
      categories,
      loadBootstrap,
      onNotice,
      selectedCategoryId,
      setEditorMode,
      setSelectedCategoryId,
      setSelectedTestId,
      syncUrlParams,
    ],
  );

  const handleRenameTest = useCallback(
    async (test: CategoryTestItem, newTitle: string) => {
      await api(`test-series/tests/${encodeURIComponent(test.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ title: newTitle }),
      });
      onNotice(`Test renamed to "${newTitle}"`);
      await loadTests();
    },
    [loadTests, onNotice],
  );

  const handleToggleActive = useCallback(
    async (test: CategoryTestItem) => {
      try {
        await api(`test-series/tests/${encodeURIComponent(test.id)}`, {
          method: "PATCH",
          body: JSON.stringify({ isActive: !test.isActive }),
        });
        onNotice(
          test.isActive
            ? `"${test.title}" deactivated`
            : `"${test.title}" activated`,
        );
        await loadTests();
      } catch (err) {
        onError(
          err instanceof Error ? err.message : "Failed to update status",
        );
      }
    },
    [loadTests, onError, onNotice],
  );

  const handleDeleteTest = useCallback(
    async (test: CategoryTestItem) => {
      try {
        await api(`test-series/tests/${encodeURIComponent(test.id)}`, {
          method: "DELETE",
        });
        onNotice(`"${test.title}" deleted`);
        if (selectedTestId === test.id) {
          setSelectedTestId(null);
          setEditorMode("empty");
          syncUrlParams(selectedCategoryId, null);
        }
        await Promise.all([loadBootstrap(), loadTests()]);
      } catch (err) {
        onError(err instanceof Error ? err.message : "Failed to delete test");
      }
    },
    [
      loadBootstrap,
      loadTests,
      onError,
      onNotice,
      selectedCategoryId,
      selectedTestId,
      setEditorMode,
      setSelectedTestId,
      syncUrlParams,
    ],
  );

  return {
    handleAddCategory,
    handleRenameCategory,
    handleDeleteCategory,
    handleRenameTest,
    handleToggleActive,
    handleDeleteTest,
  };
}
