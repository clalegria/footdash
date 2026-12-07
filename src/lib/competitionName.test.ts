import { describe, expect, it } from "vitest";
import { competitionName } from "./competitionName.js";

describe("competitionName", () => {
  const named = { name: "Champions League", namePt: "Liga dos Campeões" };

  it("uses the Portuguese name in PT, the plain name in EN", () => {
    expect(competitionName(named, "pt")).toBe("Liga dos Campeões");
    expect(competitionName(named, "en")).toBe("Champions League");
  });

  it("falls back to name when there is no Portuguese one", () => {
    expect(competitionName({ name: "Premier League" }, "pt")).toBe("Premier League");
  });
});
