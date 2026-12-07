import { describe, expect, it } from "vitest";
import type { Match, Phase } from "../model.js";
import { currentPhaseIndex, hasPhases, phasesOf, tiesOf, upcomingStart } from "./phases.js";

function match(
  id: string,
  home: string,
  away: string,
  kickoffUtc: string,
  extra: Partial<Match> = {},
): Match {
  return {
    id,
    competitionId: "cup",
    kickoffUtc,
    status: "FINISHED",
    home: { id: home, name: home },
    away: { id: away, name: away },
    importance: 0,
    source: "espn",
    ...extra,
  };
}

function phase(order: number, kind: Phase["kind"], matches: Match[] = []): Phase {
  return { competitionId: "cup", order, name: `P${order}`, kind, matches };
}

const done = match("a", "x", "y", "2026-01-01T20:00:00Z");
const open = match("b", "x", "y", "2026-02-01T20:00:00Z", { status: "SCHEDULED" });

describe("phasesOf", () => {
  it("keeps one competition's phases in order", () => {
    const other: Phase = { ...phase(1, "ties"), competitionId: "other" };
    const result = phasesOf([phase(2, "ties"), other, phase(1, "table")], "cup");
    expect(result.map((p) => p.order)).toEqual([1, 2]);
  });
});

describe("upcomingStart", () => {
  const now = new Date("2026-12-07T12:00:00Z");
  const withStart = (kind: Phase["kind"], firstKickoffUtc?: string): Phase => ({
    ...phase(1, kind),
    ...(firstKickoffUtc === undefined ? {} : { firstKickoffUtc }),
  });

  it("returns the first kickoff of a table phase that is still ahead", () => {
    expect(upcomingStart(withStart("table", "2027-01-10T15:00:00Z"), now)).toBe(
      "2027-01-10T15:00:00Z",
    );
  });

  it("returns nothing once the stage has started, or when the start is unknown", () => {
    expect(upcomingStart(withStart("table", "2026-12-01T15:00:00Z"), now)).toBeUndefined();
    expect(upcomingStart(withStart("table"), now)).toBeUndefined();
  });

  it("returns nothing for a knockout phase", () => {
    expect(upcomingStart(withStart("ties", "2027-01-10T15:00:00Z"), now)).toBeUndefined();
  });
});

describe("hasPhases", () => {
  it("needs a ties phase", () => {
    expect(hasPhases([phase(1, "table")])).toBe(false);
    expect(hasPhases([phase(1, "table"), phase(2, "ties", [open])])).toBe(true);
  });
});

describe("currentPhaseIndex", () => {
  it("is -1 for no phases", () => {
    expect(currentPhaseIndex([])).toBe(-1);
  });
  it("picks a ties phase with an open match", () => {
    const phases = [phase(1, "ties", [done]), phase(2, "ties", [open]), phase(3, "ties", [open])];
    expect(currentPhaseIndex(phases)).toBe(1);
  });
  it("lands on the league phase after finished qualifying rounds, before any knockout match", () => {
    const phases = [
      phase(1, "ties", [done]),
      phase(2, "ties", [done]),
      phase(3, "table"),
      phase(4, "ties"),
    ];
    expect(currentPhaseIndex(phases)).toBe(2);
  });
  it("picks a table phase while no later ties phase has matches", () => {
    expect(currentPhaseIndex([phase(1, "ties", [done]), phase(2, "table")])).toBe(1);
  });
  it("skips a table phase once a later ties phase has matches", () => {
    expect(currentPhaseIndex([phase(1, "table"), phase(2, "ties", [open])])).toBe(1);
  });
  it("keeps a table phase that has not started, even with placeholder ties after it", () => {
    const now = new Date("2026-12-07T12:00:00Z");
    const group = { ...phase(1, "table"), firstKickoffUtc: "2027-06-16T16:00:00Z" };
    expect(currentPhaseIndex([group, phase(2, "ties", [open])], now)).toBe(0);
    const started = { ...group, firstKickoffUtc: "2026-11-01T16:00:00Z" };
    expect(currentPhaseIndex([started, phase(2, "ties", [open])], now)).toBe(1);
  });
  it("picks the quarter-finals of a Nations League edition between its league phase and March", () => {
    const phases = [
      phase(1, "table"),
      phase(2, "ties", [open]),
      phase(3, "ties", [open]),
      phase(4, "ties"),
      phase(5, "ties"),
      phase(6, "ties"),
    ];
    expect(currentPhaseIndex(phases)).toBe(1);
  });
  it("stays on the last phase after the final", () => {
    expect(currentPhaseIndex([phase(1, "ties", [done]), phase(2, "ties", [done])])).toBe(1);
  });
  it("counts a cancelled match as done", () => {
    const cancelled = match("c", "x", "y", "2026-03-01T20:00:00Z", { status: "CANCELLED" });
    expect(currentPhaseIndex([phase(1, "ties", [cancelled]), phase(2, "ties", [open])])).toBe(1);
  });
});

describe("tiesOf", () => {
  it("joins two legs, sums the aggregate and takes the declared winner", () => {
    const leg1 = match("1", "a", "b", "2026-03-01T20:00:00Z", {
      leg: 1,
      score: { home: 1, away: 2 },
    });
    const leg2 = match("2", "b", "a", "2026-03-08T20:00:00Z", {
      leg: 2,
      score: { home: 0, away: 1 },
      tieWinnerId: "a",
    });
    const [tie] = tiesOf(phase(1, "ties", [leg2, leg1]));
    expect(tie?.legs.map((m) => m.id)).toEqual(["1", "2"]);
    expect(tie?.firstTeamId).toBe("a");
    expect(tie?.aggregate).toEqual({ first: 2, second: 2 });
    expect(tie?.winnerId).toBe("a");
  });
  it("has no aggregate while a leg is unplayed", () => {
    const leg1 = match("1", "a", "b", "2026-03-01T20:00:00Z", { score: { home: 1, away: 0 } });
    const leg2 = match("2", "b", "a", "2026-03-08T20:00:00Z", { status: "SCHEDULED" });
    const [tie] = tiesOf(phase(1, "ties", [leg1, leg2]));
    expect(tie?.aggregate).toBeUndefined();
    expect(tie?.winnerId).toBeUndefined();
  });
  it("decides a single match by goals, then penalties", () => {
    const byGoals = match("1", "a", "b", "2026-03-01T20:00:00Z", { score: { home: 0, away: 1 } });
    const byPens = match("2", "c", "d", "2026-03-02T20:00:00Z", {
      score: { home: 1, away: 1, pens: { home: 4, away: 5 } },
    });
    const ties = tiesOf(phase(1, "ties", [byPens, byGoals]));
    expect(ties.map((t) => t.winnerId)).toEqual(["b", "d"]);
  });
  it("has no winner for a scheduled single match", () => {
    const [tie] = tiesOf(phase(1, "ties", [open]));
    expect(tie?.winnerId).toBeUndefined();
  });
});
