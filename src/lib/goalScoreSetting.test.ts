import { describe, expect, it } from "vitest";
import { parseGoalScores } from "./goalScoreSetting.js";

describe("parseGoalScores", () => {
  it("reads the stored flag", () => {
    expect(parseGoalScores("true")).toBe(true);
    expect(parseGoalScores("false")).toBe(false);
  });

  it("is on for nothing stored or broken values", () => {
    expect(parseGoalScores(null)).toBe(true);
    expect(parseGoalScores("yes")).toBe(true);
  });
});
