import { describe, expect, it } from "vitest";
import {
  formatDisplayQuestionId,
  formatOptionDisplayLabel,
} from "./question-format";

describe("formatDisplayQuestionId", () => {
  it("formats long generated hashes to short clean IDs", () => {
    expect(formatDisplayQuestionId("NEET-PHY-MWOWQUFB-CZSZ-63")).toBe("PHY-63");
    expect(formatDisplayQuestionId("NEET-CHE-MWOWQUFB-CZSZ-12")).toBe("CHE-12");
    expect(formatDisplayQuestionId("NEET-BOT-ABCD1234-EFGH-1")).toBe("BOT-1");
  });

  it("handles course and demo prefixed IDs", () => {
    expect(formatDisplayQuestionId("DEMO-PHY-001")).toBe("PHY-001");
    expect(formatDisplayQuestionId("NEET-PHY-001")).toBe("PHY-001");
  });

  it("handles short batch IDs", () => {
    expect(formatDisplayQuestionId("PHY-A2F-063")).toBe("PHY-063");
  });

  it("preserves short clean IDs", () => {
    expect(formatDisplayQuestionId("PHY-001")).toBe("PHY-001");
    expect(formatDisplayQuestionId("Q-63")).toBe("Q-63");
    expect(formatDisplayQuestionId("Q1")).toBe("Q1");
  });

  it("handles empty or null values", () => {
    expect(formatDisplayQuestionId(null)).toBe("");
    expect(formatDisplayQuestionId(undefined)).toBe("");
    expect(formatDisplayQuestionId("")).toBe("");
  });
});

describe("formatOptionDisplayLabel", () => {
  it("maps legacy A/B/C/D labels to 1-4", () => {
    expect(formatOptionDisplayLabel("A", 0)).toBe("1");
    expect(formatOptionDisplayLabel("b", 1)).toBe("2");
    expect(formatOptionDisplayLabel("C", 2)).toBe("3");
    expect(formatOptionDisplayLabel("D", 3)).toBe("4");
  });

  it("preserves numeric labels and falls back to 1-based index", () => {
    expect(formatOptionDisplayLabel("2", 0)).toBe("2");
    expect(formatOptionDisplayLabel(null, 2)).toBe("3");
    expect(formatOptionDisplayLabel("", 1)).toBe("2");
  });
});
