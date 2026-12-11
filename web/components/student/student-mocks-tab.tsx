"use client";

import { useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  Award,
  BookCheck,
  Calendar,
  CheckCircle2,
  Clock,
  FileQuestion,
  Info,
  Play,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TablePagination } from "@/components/shared/data-display/table-pagination";
import { SearchInput } from "@/components/shared/inputs/search-input";
import { formatDate } from "./student-helpers";
import {
  DEFAULT_MOCK_PAGE_SIZE,
  filterMockTests,
  formatMockMarkingLabel,
  matchesCategoryBucket,
  MOCK_PAGE_SIZE_OPTIONS,
  paginateItems,
  type MockTestItem,
  type TestCategoryBucket,
  type TestStatusFilter,
} from "./student-mocks-utils";
import type { StudentPortalData, TabId } from "./student-types";

const MockInstructionsDialog = dynamic(
  () =>
    import("./student-mock-instructions-dialog").then(
      (m) => m.MockInstructionsDialog,
    ),
  { ssr: false },
);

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
}

export function StudentMocksTab({ data, onTabChange }: StudentMocksTabProps) {
  const router = useRouter();
  const topSectionRef = useRef<HTMLElement | null>(null);

  const [selectedCategory, setSelectedCategory] =
    useState<TestCategoryBucket>("ALL");
  const [selectedStatus, setSelectedStatus] =
    useState<TestStatusFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_MOCK_PAGE_SIZE);

  const [selectedMock, setSelectedMock] = useState<MockTestItem | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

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
    setSelectedMock(mock);
    setDialogOpen(true);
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
          {paginated.items.map((mock) => {
            const isCompleted =
              mock.availabilityStatus === "COMPLETED" &&
              Boolean(mock.latestResult);
            const isUpcoming = mock.availabilityStatus === "UPCOMING";
            const isExpired = mock.availabilityStatus === "EXPIRED";

            return (
              <li key={mock.id}>
                <article className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-2xs transition-all hover:border-slate-300 hover:shadow-card sm:p-6">
                  <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {mock.categoryName && (
                          <span className="rounded-md border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-brand-blue">
                            {mock.categoryName}
                          </span>
                        )}
                        <span className="rounded-md bg-brand-red/10 px-2.5 py-0.5 font-mono text-xs font-bold text-brand-red">
                          {mock.code}
                        </span>
                        <Badge
                          variant="outline"
                          className={
                            mock.activeAttemptId
                              ? "border-amber-200 bg-amber-50 text-amber-800 text-3xs font-semibold"
                              : isCompleted
                                ? "border-slate-200 bg-slate-100 text-slate-700 text-3xs font-semibold"
                                : isUpcoming || isExpired
                                  ? "border-slate-200 bg-slate-50 text-slate-500 text-3xs font-semibold"
                                  : "border-emerald-200 bg-emerald-50 text-emerald-800 text-3xs font-semibold"
                          }
                        >
                          {mock.activeAttemptId
                            ? "IN PROGRESS"
                            : mock.availabilityStatus || "LIVE"}
                        </Badge>
                        {mock.scheduledAt && (
                          <span className="flex items-center gap-1 text-xs font-medium text-slate-400">
                            <Calendar className="size-3" />
                            {formatDate(mock.scheduledAt)}
                          </span>
                        )}
                      </div>

                      <h3 className="text-lg font-bold text-slate-900">
                        {mock.title}
                      </h3>

                      {mock.description && (
                        <p className="max-w-3xl text-xs leading-relaxed text-slate-600 sm:text-sm">
                          {mock.description}
                        </p>
                      )}

                      {/* Subjects & Metric Pills */}
                      <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                        {mock.subjects &&
                          mock.subjects.length > 0 &&
                          mock.subjects.map((sub) => (
                            <span
                              key={sub.code}
                              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700"
                            >
                              {sub.name} ({sub.questionCount})
                            </span>
                          ))}
                        <div className="flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-1 font-medium text-slate-700">
                          <FileQuestion className="size-3.5 text-purple-600" />
                          <span>{mock.questionCount} Questions</span>
                        </div>
                        <div className="flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-1 font-medium text-slate-700">
                          <Clock className="size-3.5 text-brand-blue" />
                          <span>{mock.durationMinutes} Minutes</span>
                        </div>
                        <div className="flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-1 font-medium text-slate-700">
                          <Award className="size-3.5 text-emerald-600" />
                          <span>{mock.totalMarks} Total Marks</span>
                        </div>
                        {mock.latestResult ? (
                          <div className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1 font-bold text-emerald-800">
                            <CheckCircle2 className="size-3.5" />
                            <span>
                              Score: {mock.latestResult.score}/
                              {mock.latestResult.maxMarks} (
                              {Math.round(mock.latestResult.percentage)}%)
                            </span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-1 font-medium text-slate-600">
                            <ShieldCheck className="size-3.5 text-slate-400" />
                            <span>{formatMockMarkingLabel(mock)}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex shrink-0 flex-col gap-2 sm:flex-row lg:w-44 lg:flex-col">
                      {mock.activeAttemptId ? (
                        <Button
                          type="button"
                          onClick={() =>
                            router.push(`/exam/${mock.activeAttemptId}`)
                          }
                          className="w-full cursor-pointer justify-center rounded-full bg-amber-600 px-5 py-2.5 text-xs font-semibold text-white shadow-primary transition hover:bg-amber-700 active:scale-95 sm:w-auto lg:w-full sm:text-sm"
                        >
                          <Play className="mr-1.5 size-4 fill-white" />
                          <span>Resume Test</span>
                        </Button>
                      ) : isCompleted ? (
                        <Button
                          type="button"
                          onClick={() => handleOpenInstructions(mock)}
                          className="w-full cursor-pointer justify-center rounded-full bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white shadow-primary transition hover:bg-emerald-700 active:scale-95 sm:w-auto lg:w-full sm:text-sm"
                        >
                          <CheckCircle2 className="mr-1.5 size-4" />
                          <span>View Result</span>
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          disabled={isUpcoming || isExpired}
                          onClick={() => handleOpenInstructions(mock)}
                          className="w-full cursor-pointer justify-center rounded-full bg-brand-red px-5 py-2.5 text-xs font-semibold text-white shadow-primary transition hover:bg-brand-red-hover active:scale-95 disabled:opacity-50 sm:w-auto lg:w-full sm:text-sm"
                        >
                          <Play className="mr-1.5 size-4 fill-white" />
                          <span>
                            {isUpcoming
                              ? "Upcoming"
                              : isExpired
                                ? "Expired"
                                : "Start Test"}
                          </span>
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleOpenInstructions(mock)}
                        className="w-full justify-center rounded-full border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:w-auto lg:w-full"
                      >
                        <Info className="mr-1 size-3.5 text-brand-blue" />
                        <span>View Guidelines</span>
                      </Button>
                    </div>
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <BookCheck className="mx-auto size-10 text-slate-400" />
          <h3 className="mt-3 text-base font-bold text-slate-800">
            No tests found
          </h3>
          <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500">
            No active tests match your selected category, status, or search
            query.
          </p>
          {hasActiveFilters && (
            <Button
              type="button"
              onClick={handleResetFilters}
              className="mt-4 rounded-full bg-brand-blue px-5 text-xs font-semibold text-white hover:bg-brand-blue-hover"
            >
              Clear Filters
            </Button>
          )}
        </div>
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

      {/* Guidelines Modal */}
      {dialogOpen && (
        <MockInstructionsDialog
          mock={selectedMock}
          open={dialogOpen}
          onOpenChange={setDialogOpen}
        />
      )}
    </div>
  );
}
