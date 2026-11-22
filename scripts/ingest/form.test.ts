import { describe, expect, it } from "vitest";
import type { Match } from "../../src/model.js";
import { loadTeams } from "../lib/config.js";
import { computeForm, FORM_LENGTH } from "./form.js";
import { normalizeScoreboard } from "./providers/espn/normalize.js";
import { createTeamResolver } from "./teamIdentity.js";
import { loadEspnFixture } from "./testFixtures.js";

const NOW = new Date("2026-11-22T12:00:00Z");

/** A finished match on the given day (in November 2026), `home` against `away`. */
function finished(
  day: number,
  home: string,
  away: string,
  homeGoals: number,
  awayGoals: number,
): Match {
  return {
    id: `m-${day}-${home}-${away}`,
    competitionId: "x",
    kickoffUtc: `2026-11-${String(day).padStart(2, "0")}T15:00:00Z`,
    status: "FINISHED",
    home: { id: home, name: home },
    away: { id: away, name: away },
    score: { home: homeGoals, away: awayGoals },
    importance: 0,
    source: "test",
  };
}

describe("computeForm", () => {
  it("reads W, D and L from the team's side, home or away", () => {
    const matches = [
      finished(1, "a", "b", 2, 0), // a wins at home
      finished(2, "c", "a", 1, 1), // a draws away
      finished(3, "d", "a", 3, 0), // a loses away
      finished(4, "a", "e", 0, 1), // a loses at home
    ];
    expect(computeForm(matches, "a", NOW)).toEqual(["W", "D", "L", "L"]);
  });

  it("keeps the last FORM_LENGTH results, most recent last, whatever the input order", () => {
    const matches: Match[] = [];
    for (let day = 1; day <= FORM_LENGTH + 2; day++) {
      // Wins on odd days, losses on even days.
      matches.push(finished(day, "a", `opp${day}`, day % 2 === 1 ? 1 : 0, day % 2 === 1 ? 0 : 1));
    }
    const shuffled = [...matches].reverse();
    const form = computeForm(shuffled, "a", NOW);
    expect(form).toHaveLength(FORM_LENGTH);
    // Days 3..7 (the last five): odd = W, even = L; day 7 is the most recent.
    expect(form).toEqual(["W", "L", "W", "L", "W"]);
  });

  it("ignores matches not finished, in the future, or between other teams", () => {
    const upcoming: Match = { ...finished(25, "a", "z", 5, 0), status: "SCHEDULED" };
    const postponed: Match = { ...finished(5, "a", "y", 5, 0), status: "POSTPONED" };
    const live: Match = { ...finished(21, "a", "x", 5, 0), status: "LIVE" };
    const futureButFinished = finished(28, "a", "w", 5, 0); // kicks off after NOW
    const other = finished(10, "p", "q", 1, 0);
    const matches = [
      finished(1, "a", "b", 0, 1),
      upcoming,
      postponed,
      live,
      futureButFinished,
      other,
    ];
    expect(computeForm(matches, "a", NOW)).toEqual(["L"]);
  });

  it("is empty for a team with no finished matches", () => {
    expect(computeForm([finished(1, "a", "b", 1, 0)], "z", NOW)).toEqual([]);
  });

  it("gives every team of a real scoreboard at most FORM_LENGTH results, one per finished match", () => {
    const board = normalizeScoreboard(
      loadEspnFixture("por1-scoreboard-202611"),
      "liga-portugal",
      createTeamResolver(loadTeams().teams),
    );
    if (!board.ok) throw new Error(board.error);
    for (const team of board.data.teams) {
      const playedCount = board.data.matches.filter(
        (m) =>
          m.status === "FINISHED" &&
          Date.parse(m.kickoffUtc) < NOW.getTime() &&
          (m.home.id === team.id || m.away.id === team.id),
      ).length;
      const form = computeForm(board.data.matches, team.id, NOW);
      expect(form.length, team.id).toBe(Math.min(playedCount, FORM_LENGTH));
    }
  });
});
