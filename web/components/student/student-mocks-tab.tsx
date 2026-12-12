"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { BookCheck, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TablePagination } from "@/components/shared/data-display/table-pagination";
import { EmptyState } from "@/components/shared/feedback/empty-state";
import { SearchInput } from "@/components/shared/inputs/search-input";
import { StudentMockCard } from "./student-mock-card";
import {
  DEFAULT_MOCK_PAGE_SIZE,
  filterMockTests,
  matchesCategoryBucket,
  MOCK_PAGE_SIZE_OPTIONS,
  paginateItems,
  type MockTestItem,
  type TestCategoryBucket,
  type TestStatusFilter,
} from "./student-mocks-utils";
import type { StudentPortalData, TabId } from "./student-types";

const CATEGORY_OPTIONS = [
  { id: "CHAPTERWISE", label: "Chapterwise Test" },
  { id: "CUMULATIVE", label: "Cumulative Test" },
  { id: "COMMON", label: "Common Test" },
  { id: "PYQ", label: "PYQ" },
] as const;

const STATUS_OPTIONS: Array<{ value: TestStatusFilter; label: string }> = [
  { value: "ALL", label: "All Statuses" },
  { value: "LIVE", label: "Live" },
  { value: "IN_PROGRESS", label: "In Progress" },
  { value: "UPCOMING", label: "Upcoming" },
  { value: "COMPLETED", label: "Completed" },
  { value: "EXPIRED", label: "Expired" },
];

interface StudentMocksTabProps {
  data: StudentPortalData;
  onTabChange?: (tab: TabId) => void;
  onOpenMockDetails: (mock: MockTestItem) => void;
}

export function StudentMocksTab({
  data,
  onTabChange,
  onOpenMockDetails,
}: StudentMocksTabProps) {
  const router = useRouter();
  const topSectionRef = useRef<HTMLElement | null>(null);

  const recentResultAttemptMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of data.analytics?.recentResults ?? []) {
      map.set(item.testCode, item.attemptId);
    }
    return map;
  }, [data.analytics?.recentResults]);

  const [selectedCategory, setSelectedCategory] =
    useState<TestCategoryBucket>("ALL");
  const [selectedStatus, setSelectedStatus] =
    useState<TestStatusFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_MOCK_PAGE_SIZE);

  const categoryCounts = useMemo(
    () => ({
      ALL: data.mockTests.length,
      CHAPTERWISE: data.mockTests.filter((m) =>
        matchesCategoryBucket(m, "CHAPTERWISE"),
      ).length,
      CUMULATIVE: data.mockTests.filter((m) =>
        matchesCategoryBucket(m, "CUMULATIVE"),
      ).length,
      COMMON: data.mockTests.filter((m) => matchesCategoryBucket(m, "COMMON"))
        .length,
      PYQ: data.mockTests.filter((m) => matchesCategoryBucket(m, "PYQ")).length,
    }),
    [data.mockTests],
  );

  const filteredMocks = useMemo(
    () =>
      filterMockTests(data.mockTests, {
        category: selectedCategory,
        status: selectedStatus,
        searchQuery,
      }),
    [data.mockTests, selectedCategory, selectedStatus, searchQuery],
  );

  const paginated = useMemo(
    () => paginateItems(filteredMocks, currentPage, pageSize),
    [filteredMocks, currentPage, pageSize],
  );

  const hasActiveFilters =
    selectedCategory !== "ALL" ||
    selectedStatus !== "ALL" ||
    searchQuery.trim().length > 0;

  const handleCategoryChange = (category: TestCategoryBucket) => {
    setSelectedCategory(category);
    setCurrentPage(1);
  };

  const handleStatusChange = (status: TestStatusFilter) => {
    setSelectedStatus(status);
    setCurrentPage(1);
  };

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    setCurrentPage(1);
  };

  const handleResetFilters = () => {
    setSelectedCategory("ALL");
    setSelectedStatus("ALL");
    setSearchQuery("");
    setCurrentPage(1);
  };

  const handlePageChange = (nextPage: number) => {
    setCurrentPage(nextPage);
    topSectionRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  const handlePageSizeChange = (nextPageSize: number) => {
    setPageSize(nextPageSize);
    setCurrentPage(1);
  };

  const handleOpenInstructions = (mock: MockTestItem) => {
    onOpenMockDetails(mock);
  };

  return (
    <div className="space-y-6">
      {/* Header & Category Filter */}
      <section
        ref={topSectionRef}
        className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-2xs sm:p-6"
      >
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">
              Test Series &amp; Mock Tests
            </h2>
            <p className="mt-1 max-w-xl text-xs text-slate-600">
              Browse tests by category and take NEET examinations with bilingual
              English and Tamil support.
            </p>
          </div>
        </div>

        {/* Category Pills */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleCategoryChange("ALL")}
            className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              selectedCategory === "ALL"
                ? "bg-brand-blue text-white shadow-xs"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
            }`}
          >
            All Tests ({categoryCounts.ALL})
          </button>
          {onTabChange && (
            <button
              type="button"
              onClick={() => onTabChange("dpp")}
              className="cursor-pointer rounded-full bg-slate-100 px-3.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-200 hover:text-slate-900"
            >
              DPP
            </button>
          )}
          {CATEGORY_OPTIONS.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => handleCategoryChange(cat.id)}
              className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                selectedCategory === cat.id
                  ? "bg-brand-blue text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
              }`}
            >
              {cat.label} ({categoryCounts[cat.id]})
            </button>
          ))}
        </div>

        {/* Search & Status Toolbar */}
        <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <SearchInput
            value={searchQuery}
            onChange={handleSearchChange}
            placeholder="Search tests by name, code, category, or subject..."
            className="relative flex-1"
            inputClassName="h-10 w-full rounded-2xl border border-slate-200 bg-slate-50/70 pl-10 pr-9 text-xs font-medium text-slate-900 placeholder:text-slate-400 transition focus:border-brand-blue focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100 sm:text-sm"
          />

          <div className="flex items-center gap-2">
            <Select
              value={selectedStatus}
              onValueChange={(value) => {
                if (value) handleStatusChange(value as TestStatusFilter);
              }}
            >
              <SelectTrigger
                aria-label="Filter by test status"
                className="h-10 w-full rounded-2xl border-slate-200 bg-slate-50/70 px-3.5 text-xs font-semibold text-slate-700 sm:w-40"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value} label={opt.label}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {hasActiveFilters && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleResetFilters}
                className="h-10 shrink-0 rounded-2xl border-slate-200 px-3.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                <RotateCcw className="mr-1.5 size-3.5" />
                Reset
              </Button>
            )}
          </div>
        </div>
      </section>

      {/* Results Summary */}
      {paginated.totalItems > 0 && (
        <div className="flex items-center justify-between px-1 text-xs font-semibold text-slate-500">
          <span>
            Showing {paginated.startIndex}–{paginated.endIndex} of{" "}
            {paginated.totalItems}{" "}
            {paginated.totalItems === 1 ? "Test" : "Tests"}
          </span>
          <span className="text-3xs uppercase tracking-wider text-slate-400">
            Page {paginated.page} of {paginated.totalPages}
          </span>
        </div>
      )}

      {/* Tests List */}
      {paginated.items.length > 0 ? (
        <ul className="space-y-4">
          {paginated.items.map((mock) => (
            <StudentMockCard
              key={mock.id}
              mock={mock}
              releasedAttemptId={
                mock.latestResult
                  ? (recentResultAttemptMap.get(mock.code) ?? null)
                  : null
              }
              onResume={(attemptId) => router.push(`/exam/${attemptId}`)}
              onViewResult={(attemptId) => router.push(`/exam/${attemptId}`)}
              onOpenAnalytics={
                onTabChange ? () => onTabChange("analytics") : undefined
              }
              onOpenInstructions={handleOpenInstructions}
            />
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={<BookCheck className="size-10 text-slate-400" aria-hidden="true" />}
          text="No tests found"
          description="No active tests match your selected category, status, or search query."
          action={
            hasActiveFilters ? (
              <Button
                type="button"
                onClick={handleResetFilters}
                className="rounded-full bg-brand-blue px-5 text-xs font-semibold text-white hover:bg-brand-blue-hover"
              >
                Clear Filters
              </Button>
            ) : undefined
          }
          className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center text-base font-bold text-slate-800"
        />
      )}

      {/* Pagination */}
      {paginated.totalItems > 0 && (
        <div className="rounded-3xl border border-slate-200/90 bg-white px-5 py-4 shadow-2xs sm:px-6">
          <TablePagination
            page={paginated.page}
            pageSize={pageSize}
            totalItems={paginated.totalItems}
            onPageChange={handlePageChange}
            pageSizeOptions={MOCK_PAGE_SIZE_OPTIONS}
            onPageSizeChange={handlePageSizeChange}
            unitLabel="tests"
          />
        </div>
      )}
    </div>
  );
}
