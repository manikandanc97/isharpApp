"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Download } from "lucide-react";
import { Stack } from "@/components/layout/layout-primitives";
import { QuestionCardsSkeletonGrid } from "@/components/skeletons/admin/question-card-skeleton";
import { Skeleton } from "@/components/ui/skeleton";
import { exportQuestionsToExcel } from "@/lib/question-export";
import { QuestionCard } from "./question-card";
import { QuestionDeleteDialog } from "./question-delete-dialog";
import { getQuestionDuplicateKey } from "./question-duplicate-utils";
import type { Question } from "./types";
import type { SubjectFilter } from "./use-question-bank";
import { QuestionBankFilterBar } from "./list/question-bank-filter-bar";
import { QuestionBankBulkToolbar } from "./list/question-bank-bulk-toolbar";
import { QuestionBankPagination } from "./list/question-bank-pagination";
import { QuestionBankEmptyState } from "./list/question-bank-empty-state";
import { QuestionDuplicateBanner } from "./list/question-duplicate-banner";
import { useQuestionListSelection } from "./list/use-question-list-selection";

const QuestionPreviewDialog = dynamic(
  () =>
    import("./question-preview-dialog").then((m) => m.QuestionPreviewDialog),
  { ssr: false },
);

interface QuestionBankListProps {
  subjectFilter: SubjectFilter;
  showingExamples?: boolean;
  visibleCount: number;
  totalSubjectCount?: number;
  query: string;
  onQueryChange: (query: string) => void;
  chapterFilter?: string;
  onChapterChange?: (chapter: string) => void;
  difficultyFilter?: string;
  onDifficultyChange?: (diff: string) => void;
  typeFilter?: string;
  onTypeChange?: (type: string) => void;
  languageFilter?: string;
  onLanguageChange?: (lang: string) => void;
  availableChapters?: string[];
  busy: boolean;
  libraryQuestions: Question[];
  onEdit: (question: Question) => void;
  onDuplicate?: (question: Question) => void;
  onDelete?: (question: Question) => Promise<void> | void;
  onBulkDelete?: (questions: Question[]) => Promise<void> | void;
  onCreateQuestion?: () => void;
  onOpenImport?: () => void;
  onClearFilters?: () => void;
  serverPagination?: {
    page: number;
    total: number;
    totalPages: number;
    limit: number;
    onPageChange: (page: number) => void;
  };
  onFetchAllForExport?: () => Promise<Question[]>;
}

export function QuestionBankList({
  subjectFilter,
  showingExamples = false,
  visibleCount,
  query,
  onQueryChange,
  chapterFilter = "ALL",
  onChapterChange,
  difficultyFilter = "ALL",
  onDifficultyChange,
  typeFilter = "ALL",
  onTypeChange,
  languageFilter = "ALL",
  availableChapters = [],
  busy,
  libraryQuestions,
  onEdit,
  onDuplicate,
  onDelete,
  onBulkDelete,
  onCreateQuestion,
  onOpenImport,
  onClearFilters,
  serverPagination,
  onFetchAllForExport,
}: QuestionBankListProps) {
  const [previewQuestion, setPreviewQuestion] = useState<Question | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Question[] | null>(null);
  const [deleteBusy, setDeleteBusy] = useState<boolean>(false);
  const [languageViewMode, setLanguageViewMode] = useState<
    "BILINGUAL" | "EN" | "TA"
  >("BILINGUAL");
  const [showDuplicatesOnly, setShowDuplicatesOnly] = useState<boolean>(false);
  const [layoutMode, setLayoutMode] = useState<"list" | "grid">("list");

  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const containerRef = useRef<HTMLDivElement>(null);
  const selectedQuestionsMapRef = useRef<Map<string, Question>>(new Map());

  const { duplicateIds, redundantDuplicateIds } = useMemo(() => {
    const keyToIds = new Map<string, string[]>();
    libraryQuestions.forEach((q) => {
      const { equivKey } = getQuestionDuplicateKey(q);
      const list = keyToIds.get(equivKey) || [];
      list.push(q.id);
      keyToIds.set(equivKey, list);
    });

    const dupSet = new Set<string>();
    const redundantSet = new Set<string>();
    for (const ids of keyToIds.values()) {
      if (ids.length > 1) {
        ids.forEach((id) => dupSet.add(id));
        ids.slice(1).forEach((id) => redundantSet.add(id));
      }
    }
    return { duplicateIds: dupSet, redundantDuplicateIds: redundantSet };
  }, [libraryQuestions]);

  const displayedQuestions = useMemo(() => {
    if (!showDuplicatesOnly) return libraryQuestions;
    return libraryQuestions.filter((q) => duplicateIds.has(q.id));
  }, [libraryQuestions, showDuplicatesOnly, duplicateIds]);

  const hasActiveFilters = Boolean(
    query.trim() ||
      chapterFilter !== "ALL" ||
      difficultyFilter !== "ALL" ||
      typeFilter !== "ALL" ||
      languageFilter !== "ALL" ||
      showDuplicatesOnly,
  );

  const filterKey = `${subjectFilter}|${chapterFilter}|${difficultyFilter}|${typeFilter}|${languageFilter}|${query}|${pageSize}|${showDuplicatesOnly}`;
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (filterKey !== prevFilterKey) {
    setPrevFilterKey(filterKey);
    setPage(1);
  }

  const totalItems = serverPagination ? serverPagination.total : displayedQuestions.length;
  const totalPages = serverPagination
    ? serverPagination.totalPages
    : Math.max(1, Math.ceil(totalItems / pageSize));
  const currentPage = serverPagination
    ? serverPagination.page
    : Math.min(Math.max(1, page), totalPages);
  const startIndex = serverPagination
    ? (currentPage - 1) * serverPagination.limit
    : (currentPage - 1) * pageSize;
  const endIndex = serverPagination
    ? Math.min(startIndex + displayedQuestions.length, totalItems)
    : Math.min(startIndex + pageSize, totalItems);

  const paginatedQuestions = useMemo(
    () =>
      serverPagination
        ? displayedQuestions
        : displayedQuestions.slice(startIndex, endIndex),
    [serverPagination, displayedQuestions, startIndex, endIndex],
  );

  const {
    selectedIds,
    isPageAllSelected,
    isAllSelected,
    toggleSelectOne,
    toggleSelectPage,
    toggleSelectAll,
    removeSelectedIds,
    clearSelection,
  } = useQuestionListSelection(displayedQuestions, paginatedQuestions);

  useEffect(() => {
    const selectedSet = new Set(selectedIds);
    const nextMap = selectedQuestionsMapRef.current;
    for (const key of Array.from(nextMap.keys())) {
      if (!selectedSet.has(key)) nextMap.delete(key);
    }
    for (const q of libraryQuestions) {
      if (selectedSet.has(q.id)) nextMap.set(q.id, q);
    }
  }, [libraryQuestions, selectedIds]);

  const getSelectedQuestions = () => {
    const byId = new Map(selectedQuestionsMapRef.current);
    for (const q of libraryQuestions) {
      byId.set(q.id, q);
    }
    return selectedIds
      .map((id) => byId.get(id))
      .filter((q): q is Question => Boolean(q));
  };

  const handlePageChange = (newPage: number) => {
    const valid = Math.min(Math.max(1, newPage), totalPages);
    if (serverPagination) {
      serverPagination.onPageChange(valid);
    } else {
      setPage(valid);
    }
    containerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleExportSelected = async () => {
    const selectedQuestions = getSelectedQuestions();
    const toExport =
      selectedQuestions.length > 0
        ? selectedQuestions
        : onFetchAllForExport
          ? await onFetchAllForExport()
          : displayedQuestions;
    await exportQuestionsToExcel(
      toExport,
      `isharp-neet-${subjectFilter.toLowerCase()}-questions.xlsx`,
    );
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleteTarget.length === 0) return;
    setDeleteBusy(true);
    try {
      if (onBulkDelete) {
        await onBulkDelete(deleteTarget);
      } else if (onDelete) {
        for (const q of deleteTarget) {
          await onDelete(q);
        }
      }
      const deletedIds = new Set(deleteTarget.map((q) => q.id));
      removeSelectedIds(deletedIds);
      setDeleteTarget(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <Stack
      ref={containerRef}
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-3xs font-semibold uppercase tracking-wider text-indigo-700">
              Verified NEET Repository
            </span>
            <span className="text-slate-300">·</span>
            {busy && !libraryQuestions.length ? (
              <Skeleton className="inline-block h-3.5 w-24 align-middle" />
            ) : (
              <span className="text-xs font-medium text-slate-500">
                {visibleCount} records matched
              </span>
            )}
            {totalItems > 0 && !busy && (
              <>
                <span className="text-slate-300">·</span>
                <span className="text-xs font-semibold text-brand-blue">
                  Showing {startIndex + 1}–{endIndex}
                </span>
              </>
            )}
          </div>
          <h3 className="mt-0.5 text-base font-bold text-slate-900">
            {subjectFilter[0] + subjectFilter.slice(1).toLowerCase()} Questions
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50/80 p-0.5 text-xs font-semibold">
            {(
              [
                ["BILINGUAL", "தமிழ் + English"],
                ["TA", "தமிழ்"],
                ["EN", "English"],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setLanguageViewMode(mode)}
                className={`rounded px-2.5 py-1 text-2xs transition ${
                  languageViewMode === mode
                    ? "bg-white font-bold text-indigo-700 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void handleExportSelected()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
          >
            <Download className="size-3.5" />
            <span>
              Export {selectedIds.length > 0 ? `(${selectedIds.length})` : "View"}
            </span>
          </button>
        </div>
      </div>

      <QuestionDuplicateBanner
        subjectFilter={subjectFilter}
        duplicateCount={duplicateIds.size}
        redundantCount={redundantDuplicateIds.size}
        showDuplicatesOnly={showDuplicatesOnly}
        canDelete={Boolean(onDelete)}
        onToggleDuplicatesOnly={() => setShowDuplicatesOnly((prev) => !prev)}
        onCleanDuplicates={() =>
          setDeleteTarget(
            libraryQuestions.filter((q) => redundantDuplicateIds.has(q.id)),
          )
        }
      />

      <QuestionBankFilterBar
        subjectFilter={subjectFilter}
        query={query}
        onQueryChange={onQueryChange}
        chapterFilter={chapterFilter}
        onChapterChange={onChapterChange}
        difficultyFilter={difficultyFilter}
        onDifficultyChange={onDifficultyChange}
        typeFilter={typeFilter}
        onTypeChange={onTypeChange}
        availableChapters={availableChapters}
      />

      {totalItems > 0 && (
        <QuestionBankBulkToolbar
          pageCount={paginatedQuestions.length}
          totalItems={totalItems}
          selectedCount={selectedIds.length}
          isPageAllSelected={isPageAllSelected}
          isAllSelected={isAllSelected}
          canDelete={Boolean(onDelete)}
          pageSize={pageSize}
          layoutMode={layoutMode}
          onToggleSelectPage={toggleSelectPage}
          onToggleSelectAll={toggleSelectAll}
          onExportSelected={() => void handleExportSelected()}
          onTriggerBulkDelete={() => setDeleteTarget(getSelectedQuestions())}
          onClearSelection={clearSelection}
          onPageSizeChange={setPageSize}
          onLayoutModeChange={setLayoutMode}
        />
      )}

      <div
        className={
          layoutMode === "list"
            ? "flex w-full flex-col gap-4"
            : "grid gap-4 lg:grid-cols-2"
        }
      >
        {busy && !libraryQuestions.length ? (
          <div className="col-span-full w-full">
            <QuestionCardsSkeletonGrid count={6} layoutMode={layoutMode} />
          </div>
        ) : (
          paginatedQuestions.map((question) => (
            <QuestionCard
              key={question.id}
              question={question}
              demo={showingExamples}
              selected={selectedIds.includes(question.id)}
              isDuplicate={duplicateIds.has(question.id)}
              languageViewMode={languageViewMode}
              onToggleSelect={() => toggleSelectOne(question.id)}
              onPreview={() => setPreviewQuestion(question)}
              onDuplicate={
                onDuplicate
                  ? () => onDuplicate(question)
                  : () =>
                      onEdit({
                        ...question,
                        id: "",
                        externalId: `${question.externalId}-COPY`,
                      })
              }
              onEdit={() => onEdit(question)}
              onDelete={
                showingExamples || !onDelete
                  ? undefined
                  : () => setDeleteTarget([question])
              }
            />
          ))
        )}
        {!busy && !libraryQuestions.length && (
          <QuestionBankEmptyState
            subjectFilter={subjectFilter}
            hasActiveFilters={hasActiveFilters}
            onClearFilters={onClearFilters}
            onCreateQuestion={onCreateQuestion}
            onOpenImport={onOpenImport}
          />
        )}
      </div>

      <QuestionBankPagination
        currentPage={currentPage}
        totalPages={totalPages}
        startIndex={startIndex}
        endIndex={endIndex}
        totalItems={totalItems}
        onPageChange={handlePageChange}
      />

      {Boolean(previewQuestion) && (
        <QuestionPreviewDialog
          open={Boolean(previewQuestion)}
          onClose={() => setPreviewQuestion(null)}
          question={previewQuestion}
        />
      )}

      <QuestionDeleteDialog
        open={Boolean(deleteTarget && deleteTarget.length > 0)}
        onClose={() => !deleteBusy && setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        questions={deleteTarget || []}
        busy={deleteBusy}
      />
    </Stack>
  );
}
