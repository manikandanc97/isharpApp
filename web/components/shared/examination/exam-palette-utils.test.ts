import { describe, expect, it } from "vitest";
import {
  computePaletteSummaryCounts,
  getQuestionPaletteStatus,
} from "./exam-palette-utils";

describe("exam-palette-utils", () => {
  it("classifies all five palette statuses accurately", () => {
    expect(getQuestionPaletteStatus(undefined)).toBe("not_visited");
    expect(getQuestionPaletteStatus({ visited: false })).toBe("not_visited");
    expect(getQuestionPaletteStatus({ visited: true })).toBe("unanswered");
    expect(
      getQuestionPaletteStatus({ visited: true, selectedOptionId: "opt-1" }),
    ).toBe("answered");
    expect(
      getQuestionPaletteStatus({ visited: true, markedForReview: true }),
    ).toBe("marked_for_review");
    expect(
      getQuestionPaletteStatus({
        visited: true,
        selectedOptionId: "opt-2",
        markedForReview: true,
      }),
    ).toBe("answered_and_marked");
  });

  it("computes summary counts across question list", () => {
    const questions = [
      { id: "q1" },
      { id: "q2" },
      { id: "q3" },
      { id: "q4" },
      { id: "q5" },
      { id: "q6" },
    ];
    const records: Record<
      string,
      { visited?: boolean; selectedOptionId?: string; markedForReview?: boolean }
    > = {
      q1: { visited: true, selectedOptionId: "a" },
      q2: { visited: true, selectedOptionId: "b" },
      q3: { visited: true },
      q4: { visited: true, markedForReview: true },
      q5: { visited: true, selectedOptionId: "c", markedForReview: true },
    };

    const counts = computePaletteSummaryCounts(questions, (id) =>
      getQuestionPaletteStatus(records[id]),
    );

    expect(counts).toEqual({
      answered: 2,
      notAnswered: 1,
      marked: 1,
      answeredAndMarked: 1,
      notVisited: 1,
    });
  });
});
