import type { StudentPortalData } from "./student-types";

export type MockTestItem = StudentPortalData["mockTests"][number];

export type TestCategoryBucket =
  | "ALL"
  | "CHAPTERWISE"
  | "CUMULATIVE"
  | "COMMON"
  | "PYQ";

export type TestStatusFilter =
  | "ALL"
  | "LIVE"
  | "IN_PROGRESS"
  | "UPCOMING"
  | "COMPLETED"
  | "EXPIRED";

export const MOCK_PAGE_SIZE_OPTIONS = [10, 20, 50] as const;
export const DEFAULT_MOCK_PAGE_SIZE = 10;

function isPyqTest(mock: MockTestItem, haystack: string): boolean {
  return haystack.includes("pyq") || haystack.includes("previous year");
}

function isChapterwiseTest(mock: MockTestItem, haystack: string): boolean {
  const testType = mock.testType ?? "";
  return (
    testType === "CHAPTER_WISE" ||
    testType === "SUBJECT_WISE" ||
    haystack.includes("chapterwise") ||
    haystack.includes("chapter-wise") ||
    haystack.includes("chapter wise")
  );
}

function isCumulativeTest(mock: MockTestItem, haystack: string): boolean {
  const testType = mock.testType ?? "";
  return (
    testType === "UNIT_TEST" ||
    testType === "PART_TEST" ||
    testType === "REVISION_TEST" ||
    haystack.includes("cumulative") ||
    haystack.includes("unit test") ||
    haystack.includes("part test") ||
    haystack.includes("revision")
  );
}

export function matchesCategoryBucket(
  mock: MockTestItem,
  bucket: Exclude<TestCategoryBucket, "ALL">,
): boolean {
  const haystack =
    `${mock.categoryName ?? ""} ${mock.seriesTitle ?? ""} ${mock.title} ${mock.code}`.toLowerCase();

  if (bucket === "PYQ") {
    return isPyqTest(mock, haystack);
  }
  if (bucket === "CHAPTERWISE") {
    return isChapterwiseTest(mock, haystack);
  }
  if (bucket === "CUMULATIVE") {
    return isCumulativeTest(mock, haystack);
  }

  // COMMON: Full Syllabus / Grand Test / Common Test (excluding PYQ, Chapterwise, Cumulative)
  if (
    isPyqTest(mock, haystack) ||
    isChapterwiseTest(mock, haystack) ||
    isCumulativeTest(mock, haystack)
  ) {
    return false;
  }

  const testType = mock.testType ?? "";
  return (
    testType === "FULL_SYLLABUS" ||
    testType === "GRAND_TEST" ||
    testType === "CUSTOM_TEST" ||
    haystack.includes("common") ||
    haystack.includes("full syllabus") ||
    haystack.includes("grand") ||
    haystack.includes("mock")
  );
}

export function getEffectiveMockStatus(
  mock: MockTestItem,
): Exclude<TestStatusFilter, "ALL"> {
  if (mock.activeAttemptId) {
    return "IN_PROGRESS";
  }
  if (mock.availabilityStatus === "RESUMABLE") {
    return "IN_PROGRESS";
  }
  if (
    mock.availabilityStatus === "UPCOMING" ||
    mock.availabilityStatus === "EXPIRED" ||
    mock.availabilityStatus === "COMPLETED"
  ) {
    return mock.availabilityStatus;
  }
  return "LIVE";
}

export function formatMockMarkingLabel(mock: MockTestItem): string {
  if (mock.hasNegativeMarking === false) {
    return "No Negative Marking";
  }
  const correct = mock.correctMarks ?? 4;
  const negative = mock.negativeMarks ?? 1;
  return `+${correct} / -${negative} Marking`;
}

export interface FilterMockTestsOptions {
  category: TestCategoryBucket;
  status: TestStatusFilter;
  searchQuery: string;
}

export function filterMockTests(
  mocks: MockTestItem[],
  { category, status, searchQuery }: FilterMockTestsOptions,
): MockTestItem[] {
  const trimmedQuery = searchQuery.trim().toLowerCase();

  return mocks.filter((mock) => {
    if (category !== "ALL" && !matchesCategoryBucket(mock, category)) {
      return false;
    }

    if (status !== "ALL" && getEffectiveMockStatus(mock) !== status) {
      return false;
    }

    if (!trimmedQuery) {
      return true;
    }

    const effectiveStatus = getEffectiveMockStatus(mock)
      .replace("_", " ")
      .toLowerCase();

    const searchableFields = [
      mock.title,
      mock.code,
      mock.categoryName ?? "",
      mock.seriesTitle ?? "",
      mock.description ?? "",
      effectiveStatus,
      ...(mock.subjects?.flatMap((sub) => [sub.name, sub.code]) ?? []),
    ];

    return searchableFields.some((field) =>
      field.toLowerCase().includes(trimmedQuery),
    );
  });
}

export interface PaginatedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
}

export function paginateItems<T>(
  items: T[],
  requestedPage: number,
  pageSize: number,
): PaginatedResult<T> {
  const safePageSize = Math.max(1, pageSize);
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
  const page = Math.min(Math.max(1, requestedPage), totalPages);
  const startOffset = (page - 1) * safePageSize;
  const pageItems = items.slice(startOffset, startOffset + safePageSize);

  return {
    items: pageItems,
    page,
    pageSize: safePageSize,
    totalItems,
    totalPages,
    startIndex: totalItems === 0 ? 0 : startOffset + 1,
    endIndex: Math.min(startOffset + safePageSize, totalItems),
  };
}
