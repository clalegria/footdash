import { describe, expect, it } from "vitest";
import type { Match } from "../model.js";
import { competitionDays } from "./competitionDays.js";

function match(id: string, kickoffUtc: string): Match {
  return {
    id,
    competitionId: "x",
    kickoffUtc,
    status: "SCHEDULED",
    home: { id: "a", name: "A" },
    away: { id: "b", name: "B" },
    importance: 0,
    source: "test",
  };
}

describe("competitionDays", () => {
  const now = new Date("2026-12-04T12:00:00Z");

  it("groups by Madeira day, oldest first, in kick-off order", () => {
    const days = competitionDays(
      [
        match("c", "2026-12-05T15:00:00Z"),
        match("a", "2026-12-03T20:00:00Z"),
        match("b", "2026-12-04T10:00:00Z"),
        match("d", "2026-12-04T19:00:00Z"),
      ],
      now,
    );
    expect(days.map((d) => d.key)).toEqual(["2026-12-03", "2026-12-04", "2026-12-05"]);
    expect(days[1]?.matches.map((m) => m.id)).toEqual(["b", "d"]);
  });

  it("marks past and today, with the now marker after the matches already kicked off", () => {
    const days = competitionDays(
      [
        match("a", "2026-12-03T20:00:00Z"),
        match("b", "2026-12-04T10:00:00Z"),
        match("d", "2026-12-04T19:00:00Z"),
      ],
      now,
    );
    expect(days[0]?.isPast).toBe(true);
    expect(days[1]?.isToday).toBe(true);
    expect(days[1]?.nowIndex).toBe(1);
    expect(days[0]?.nowIndex).toBeNull();
  });

  it("is empty without matches", () => {
    expect(competitionDays([], now)).toEqual([]);
  });
});
