import { describe, expect, it } from "vitest";
import { parseGoalScores } from "./goalScoreSetting.js";

describe("parseGoalScores", () => {
  it("reads the stored flag", () => {
    expect(parseGoalScores("true")).toBe(true);
    expect(parseGoalScores("false")).toBe(false);
  });

  it("is off for nothing stored or broken values", () => {
    expect(parseGoalScores(null)).toBe(false);
    expect(parseGoalScores("yes")).toBe(false);
  });
});
