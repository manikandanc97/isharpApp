import { describe, expect, it } from "vitest";
import {
  filterMockTests,
  formatMockMarkingLabel,
  getEffectiveMockStatus,
  matchesCategoryBucket,
  paginateItems,
  type MockTestItem,
} from "./student-mocks-utils";

function makeMock(overrides: Partial<MockTestItem> = {}): MockTestItem {
  return {
    id: "mock-1",
    code: "TEST-001",
    title: "NEET Grand Mock Test 1",
    description: "Full syllabus mock test",
    durationMinutes: 180,
    totalMarks: 720,
    hasNegativeMarking: true,
    correctMarks: 4,
    negativeMarks: 1,
    instructionsEn: null,
    instructionsTa: null,
    scheduledAt: null,
    availableUntil: null,
    questionCount: 180,
    testType: "FULL_SYLLABUS",
    seriesId: null,
    seriesTitle: null,
    categoryId: null,
    categoryName: "Common Test",
    subjects: [
      { code: "PHY", name: "Physics", questionCount: 45 },
      { code: "CHEM", name: "Chemistry", questionCount: 45 },
    ],
    availabilityStatus: "LIVE",
    activeAttemptId: null,
    latestResult: null,
    ...overrides,
  };
}

describe("student-mocks-utils", () => {
  describe("matchesCategoryBucket", () => {
    it("classifies PYQ, Chapterwise, Cumulative, and Common tests accurately", () => {
      const pyq = makeMock({ title: "NEET 2024 PYQ Paper", testType: "FULL_SYLLABUS" });
      const chapter = makeMock({ title: "Kinematics Test", testType: "CHAPTER_WISE" });
      const cumulative = makeMock({ title: "Unit Test 1", testType: "UNIT_TEST" });
      const common = makeMock({ title: "Grand Mock 1", testType: "FULL_SYLLABUS" });

      expect(matchesCategoryBucket(pyq, "PYQ")).toBe(true);
      expect(matchesCategoryBucket(pyq, "COMMON")).toBe(false);

      expect(matchesCategoryBucket(chapter, "CHAPTERWISE")).toBe(true);
      expect(matchesCategoryBucket(chapter, "COMMON")).toBe(false);

      expect(matchesCategoryBucket(cumulative, "CUMULATIVE")).toBe(true);
      expect(matchesCategoryBucket(cumulative, "COMMON")).toBe(false);

      expect(matchesCategoryBucket(common, "COMMON")).toBe(true);
    });
  });

  describe("getEffectiveMockStatus", () => {
    it("returns IN_PROGRESS when activeAttemptId is present", () => {
      const mock = makeMock({ activeAttemptId: "attempt-1", availabilityStatus: "LIVE" });
      expect(getEffectiveMockStatus(mock)).toBe("IN_PROGRESS");
    });

    it("falls back to LIVE when availabilityStatus is undefined", () => {
      const mock = makeMock({ availabilityStatus: undefined });
      expect(getEffectiveMockStatus(mock)).toBe("LIVE");
    });
  });

  describe("formatMockMarkingLabel", () => {
    it("formats positive/negative marking and handles disabled negative marking", () => {
      expect(formatMockMarkingLabel(makeMock())).toBe("+4 / -1 Marking");
      expect(
        formatMockMarkingLabel(makeMock({ hasNegativeMarking: false })),
      ).toBe("No Negative Marking");
      expect(
        formatMockMarkingLabel(makeMock({ correctMarks: 2, negativeMarks: 0.5 })),
      ).toBe("+2 / -0.5 Marking");
    });
  });

  describe("filterMockTests", () => {
    const mocks = [
      makeMock({
        id: "1",
        code: "PHY-101",
        title: "Optics Chapter Test",
        testType: "CHAPTER_WISE",
        categoryName: "Chapterwise",
        seriesTitle: "NEET 2026 Series",
        subjects: [{ code: "PHY", name: "Physics", questionCount: 30 }],
        availabilityStatus: "UPCOMING",
      }),
      makeMock({
        id: "2",
        code: "BIO-202",
        title: "Full Mock Examination",
        testType: "FULL_SYLLABUS",
        categoryName: "Common",
        subjects: [{ code: "BIO", name: "Biology", questionCount: 90 }],
        availabilityStatus: "COMPLETED",
        latestResult: { score: 300, maxMarks: 360, percentage: 83, accuracy: 90 },
      }),
    ];

    it("searches across subject name, code, series title, and status", () => {
      expect(
        filterMockTests(mocks, {
          category: "ALL",
          status: "ALL",
          searchQuery: "physics",
        }).map((m) => m.id),
      ).toEqual(["1"]);

      expect(
        filterMockTests(mocks, {
          category: "ALL",
          status: "ALL",
          searchQuery: "NEET 2026",
        }).map((m) => m.id),
      ).toEqual(["1"]);

      expect(
        filterMockTests(mocks, {
          category: "ALL",
          status: "ALL",
          searchQuery: "bio-202",
        }).map((m) => m.id),
      ).toEqual(["2"]);
    });

    it("filters by status", () => {
      expect(
        filterMockTests(mocks, {
          category: "ALL",
          status: "UPCOMING",
          searchQuery: "",
        }).map((m) => m.id),
      ).toEqual(["1"]);
    });
  });

  describe("paginateItems", () => {
    const items = Array.from({ length: 25 }, (_, i) => i + 1);

    it("slices the requested page and computes range indices", () => {
      const page2 = paginateItems(items, 2, 10);
      expect(page2.items).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
      expect(page2.page).toBe(2);
      expect(page2.totalPages).toBe(3);
      expect(page2.startIndex).toBe(11);
      expect(page2.endIndex).toBe(20);
    });

    it("clamps out-of-range pages and handles empty arrays", () => {
      const clamped = paginateItems(items, 99, 10);
      expect(clamped.page).toBe(3);
      expect(clamped.items).toEqual([21, 22, 23, 24, 25]);

      const empty = paginateItems([], 2, 10);
      expect(empty.page).toBe(1);
      expect(empty.totalPages).toBe(1);
      expect(empty.startIndex).toBe(0);
      expect(empty.endIndex).toBe(0);
      expect(empty.items).toEqual([]);
    });
  });
});
