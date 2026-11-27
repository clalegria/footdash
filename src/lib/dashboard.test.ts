import { describe, expect, it } from "vitest";
import type { Match, Phase, SourceStatus, StandingRow } from "../model.js";
import {
  ageMinutes,
  bigMatchIds,
  bucketMatches,
  canShiftWindow,
  channelsText,
  formatAge,
  freshnessText,
  goalLines,
  hasGoalDetail,
  hasTvDetail,
  highlightOf,
  isGoalDetailOpen,
  isMatchDetailOpen,
  matchDayRange,
  matchInterest,
  passesInterestFilter,
  pickTableLines,
  providerFreshness,
  shortChannels,
  showsTvSlot,
  sortByInterest,
  surname,
  teamMatches,
  tvTitle,
} from "./dashboard.js";

function makeRows(count: number): StandingRow[] {
  const rows: StandingRow[] = [];
  for (let position = 1; position <= count; position++) {
    rows.push({
      competitionId: "x",
      position,
      teamId: `team-${position}`,
      played: 5,
      won: 0,
      drawn: 0,
      lost: 0,
      gf: 0,
      ga: 0,
      gd: 0,
      points: 0,
      form: [],
    });
  }
  return rows;
}

describe("pickTableLines", () => {
  it("shows every row, marking the cut lines", () => {
    const rows = makeRows(36);
    const lines = pickTableLines(rows, [8, 24]);
    expect(lines.length).toBe(36);
    const cuts = lines.filter((l) => l.cutAfter).map((l) => l.row.position);
    expect(cuts).toEqual([8, 24]);
  });

  it("marks nothing when there are no cut lines", () => {
    const lines = pickTableLines(makeRows(20), []);
    expect(lines.some((l) => l.cutAfter)).toBe(false);
  });

  it("sorts by position even if the rows arrive shuffled", () => {
    const rows = makeRows(6).reverse();
    expect(pickTableLines(rows, [2, 5]).map((l) => l.row.position)).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

function makeMatch(id: string, kickoffUtc: string, importance = 0): Match {
  return {
    id,
    competitionId: "x",
    kickoffUtc,
    status: "SCHEDULED",
    home: { id: "a", name: "A" },
    away: { id: "b", name: "B" },
    importance,
    source: "espn",
  };
}

describe("bucketMatches", () => {
  const now = "2026-11-22T12:00:00Z";

  it("makes 7 days with today in the middle", () => {
    const buckets = bucketMatches([], now);
    expect(buckets.length).toBe(7);
    expect(buckets.map((b) => b.isToday)).toEqual([false, false, false, true, false, false, false]);
    expect(buckets.map((b) => b.isPast)).toEqual([true, true, true, false, false, false, false]);
  });

  it("puts matches in their Madeira day, sorted by kick-off", () => {
    const late = makeMatch("late", "2026-11-22T20:00:00Z");
    const early = makeMatch("early", "2026-11-22T13:00:00Z");
    const other = makeMatch("other", "2026-11-23T13:00:00Z");
    const buckets = bucketMatches([late, other, early], now);
    const today = buckets.find((b) => b.isToday);
    expect(today?.matches.map((m) => m.id)).toEqual(["early", "late"]);
    const total = buckets.reduce((sum, b) => sum + b.matches.length, 0);
    expect(total).toBe(3);
  });

  it("uses Madeira midnight, not UTC, for the day boundary in summer", () => {
    // 23:30 UTC on 22 Aug is 00:30 on 23 Aug in Madeira.
    const summerNow = "2026-08-23T12:00:00Z";
    const m = makeMatch("m", "2026-08-22T23:30:00Z");
    const today = bucketMatches([m], summerNow).find((b) => b.isToday);
    expect(today?.matches.length).toBe(1);
  });

  it("drops matches outside the 7 days", () => {
    const far = makeMatch("far", "2026-12-25T20:00:00Z");
    const total = bucketMatches([far], now).reduce((sum, b) => sum + b.matches.length, 0);
    expect(total).toBe(0);
  });

  it("splits today at now: matches before it come before the marker", () => {
    const done = makeMatch("done", "2026-11-22T11:00:00Z");
    const next = makeMatch("next", "2026-11-22T15:00:00Z");
    const today = bucketMatches([next, done], now).find((b) => b.isToday);
    expect(today?.nowIndex).toBe(1);
    expect(today?.matches[0]?.id).toBe("done");
  });

  it("gives other days no now marker", () => {
    const others = bucketMatches([], now).filter((b) => !b.isToday);
    expect(others.every((b) => b.nowIndex === null)).toBe(true);
  });

  it("breaks a kick-off tie by importance, then id", () => {
    const a = makeMatch("a", "2026-11-22T15:00:00Z", 1);
    const b = makeMatch("b", "2026-11-22T15:00:00Z", 5);
    const c = makeMatch("c", "2026-11-22T15:00:00Z", 5);
    const today = bucketMatches([a, c, b], now).find((x) => x.isToday);
    expect(today?.matches.map((m) => m.id)).toEqual(["b", "c", "a"]);
  });
});

describe("bucketMatches with a shift", () => {
  const now = "2026-11-22T12:00:00Z";

  it("slides the window but keeps today and past relative to the real date", () => {
    const buckets = bucketMatches([], now, 3, 3, 2);
    expect(buckets.map((b) => b.key.slice(8))).toEqual(["21", "22", "23", "24", "25", "26", "27"]);
    expect(buckets.map((b) => b.isToday)).toEqual([false, true, false, false, false, false, false]);
    expect(buckets.map((b) => b.isPast)).toEqual([true, false, false, false, false, false, false]);
  });

  it("has no today and no now marker when the window is past it", () => {
    const m = makeMatch("m", "2026-11-28T15:00:00Z");
    const buckets = bucketMatches([m], now, 3, 3, 5);
    expect(buckets.some((b) => b.isToday)).toBe(false);
    expect(buckets.every((b) => !b.isPast && b.nowIndex === null)).toBe(true);
    expect(buckets.find((b) => b.key === "2026-11-28")?.matches.length).toBe(1);
  });

  it("marks every day past when the window is before today", () => {
    const buckets = bucketMatches([], now, 3, 3, -4);
    expect(buckets.every((b) => b.isPast)).toBe(true);
  });
});

describe("matchDayRange and canShiftWindow", () => {
  const now = "2026-11-22T12:00:00Z";
  const matches = [
    makeMatch("a", "2026-11-17T15:00:00Z"),
    makeMatch("b", "2026-11-29T15:00:00Z"),
    makeMatch("c", "2026-11-22T15:00:00Z"),
  ];
  const range = matchDayRange(matches);

  it("finds the first and last day, in Madeira time", () => {
    expect(range).toEqual({ first: "2026-11-17", last: "2026-11-29" });
    // 23:30 UTC in August is already the next Madeira day.
    expect(matchDayRange([makeMatch("s", "2026-08-22T23:30:00Z")])).toEqual({
      first: "2026-08-23",
      last: "2026-08-23",
    });
  });

  it("gives null without matches, and then allows no move", () => {
    expect(matchDayRange([])).toBeNull();
    expect(canShiftWindow(bucketMatches([], now), null, "earlier")).toBe(false);
    expect(canShiftWindow(bucketMatches([], now), null, "later")).toBe(false);
  });

  it("allows both moves while the window is inside the data", () => {
    const buckets = bucketMatches(matches, now, 3, 3, 0);
    expect(canShiftWindow(buckets, range, "earlier")).toBe(true);
    expect(canShiftWindow(buckets, range, "later")).toBe(true);
  });

  it("stops earlier when the first day reaches the first data day", () => {
    // Shift -1: the window starts on 18 Nov, one more step reaches 17 Nov.
    expect(canShiftWindow(bucketMatches(matches, now, 3, 3, -1), range, "earlier")).toBe(true);
    expect(canShiftWindow(bucketMatches(matches, now, 3, 3, -2), range, "earlier")).toBe(false);
  });

  it("stops later when the last day reaches the last data day", () => {
    expect(canShiftWindow(bucketMatches(matches, now, 3, 3, 3), range, "later")).toBe(true);
    expect(canShiftWindow(bucketMatches(matches, now, 3, 3, 4), range, "later")).toBe(false);
  });
});

describe("freshness wording", () => {
  it("measures whole minutes and never goes negative", () => {
    expect(ageMinutes("2026-11-22T09:00:00Z", "2026-11-22T12:30:59Z")).toBe(210);
    expect(ageMinutes("2026-11-22T12:00:00Z", "2026-11-22T11:00:00Z")).toBe(0);
  });

  it("picks minutes, hours or days", () => {
    expect(formatAge("pt", 35)).toBe("35 min");
    expect(formatAge("pt", 3 * 60 + 20)).toBe("3 h");
    expect(formatAge("en", 3 * 24 * 60)).toBe("3 d");
  });

  it("says atualizado ha 3 h in Portuguese and updated 3 h ago in English", () => {
    expect(freshnessText("pt", false, 3 * 60)).toBe("atualizado há 3 h");
    expect(freshnessText("en", false, 3 * 60)).toBe("updated 3 h ago");
  });

  it("words stale data as dados de ha 9 h / data from 9 h ago", () => {
    expect(freshnessText("pt", true, 9 * 60)).toBe("dados de há 9 h");
    expect(freshnessText("en", true, 9 * 60)).toBe("data from 9 h ago");
  });
});

describe("providerFreshness", () => {
  const generated = "2026-11-22T09:00:00Z";
  const now = "2026-11-22T12:00:00Z";
  const oldest = "2026-11-21T03:00:00Z";
  const sources: SourceStatus[] = [
    { competitionId: "a", provider: "espn", lastSuccessUtc: generated, stale: false },
    { competitionId: "b", provider: "espn", lastSuccessUtc: generated, stale: false },
    {
      competitionId: "a",
      provider: "football-data",
      lastSuccessUtc: "2026-11-22T03:00:00Z",
      stale: true,
    },
    { competitionId: "b", provider: "football-data", lastSuccessUtc: oldest, stale: true },
  ];

  it("gives one entry per provider, in order of appearance", () => {
    const providers = [...new Set(sources.map((s) => s.provider))];
    const result = providerFreshness(sources, generated, now);
    expect(result.map((r) => r.provider)).toEqual(providers);
  });

  it("ages a fresh provider from the generated time", () => {
    const espn = providerFreshness(sources, generated, now)[0];
    expect(espn).toEqual({
      provider: "espn",
      stale: false,
      ageMinutes: ageMinutes(generated, now),
    });
  });

  it("ages a stale provider from its oldest stale success", () => {
    const stale = providerFreshness(sources, generated, now)[1];
    expect(stale).toEqual({
      provider: "football-data",
      stale: true,
      ageMinutes: ageMinutes(oldest, now),
    });
  });
});

describe("surname", () => {
  it("keeps the last word of a full name", () => {
    expect(surname("Vangelis Pavlidis")).toBe("Pavlidis");
    expect(surname("Jens Petter Hauge")).toBe("Hauge");
  });

  it("keeps the particles that belong to the surname", () => {
    expect(surname("Kevin De Bruyne")).toBe("De Bruyne");
    expect(surname("Virgil van Dijk")).toBe("van Dijk");
  });

  it("keeps a suffix with the surname before it", () => {
    expect(surname("Cristian Cásseres Jr.")).toBe("Cásseres Jr.");
    expect(surname("Vinícius Júnior")).toBe("Vinícius Júnior");
  });

  it("leaves a one-word name whole", () => {
    expect(surname("Pepê")).toBe("Pepê");
    expect(surname(" Rodrygo ")).toBe("Rodrygo");
  });

  it("treats the first word as a given name", () => {
    expect(surname("De Jong")).toBe("Jong");
  });
});

describe("teamMatches", () => {
  function between(id: string, homeId: string, awayId: string): Match {
    return {
      ...makeMatch(id, "2026-11-22T12:00:00Z"),
      home: { id: homeId, name: homeId },
      away: { id: awayId, name: awayId },
    };
  }

  it("keeps the matches of a team, home and away, in order", () => {
    const matches = [
      between("1", "ajax", "psv"),
      between("2", "psv", "feyenoord"),
      between("3", "feyenoord", "ajax"),
    ];
    expect(teamMatches(matches, "ajax").map((m) => m.id)).toEqual(["1", "3"]);
  });

  it("is empty for a team with no matches", () => {
    expect(teamMatches([between("1", "ajax", "psv")], "porto")).toEqual([]);
  });
});

describe("goal detail", () => {
  const finished: Match = {
    ...makeMatch("g1", "2026-11-21T15:00:00Z"),
    status: "FINISHED",
    score: { home: 2, away: 1 },
    goals: [
      {
        minute: "13'",
        side: "home",
        scorer: "Mohamed Salah",
        assist: "Trent Alexander-Arnold",
        ownGoal: false,
        penalty: false,
      },
      { minute: "45+1'", side: "away", scorer: "Bruno Fernandes", ownGoal: false, penalty: true },
      { minute: "80'", side: "home", scorer: "Harry Maguire", ownGoal: true, penalty: false },
    ],
  };

  it("builds one line per goal with surnames, tags and assists", () => {
    const lines = goalLines(finished, "en");
    expect(lines).toEqual([
      { minute: "13'", side: "home", scorer: "Salah", assist: "Alexander-Arnold" },
      { minute: "45+1'", side: "away", scorer: "Fernandes (pen.)" },
      { minute: "80'", side: "home", scorer: "Maguire (o.g.)" },
    ]);
  });

  it("tags follow the language", () => {
    const lines = goalLines(finished, "pt");
    expect(lines[1]?.scorer).toBe("Fernandes (g.p.)");
    expect(lines[2]?.scorer).toBe("Maguire (a.g.)");
  });

  it("has no lines without goals", () => {
    expect(goalLines(makeMatch("g2", "2026-11-21T15:00:00Z"), "pt")).toEqual([]);
  });

  it("only a finished match with goals has detail", () => {
    expect(hasGoalDetail(finished)).toBe(true);
    expect(hasGoalDetail({ ...finished, goals: [] })).toBe(false);
    const { goals: _goals, ...noGoals } = finished;
    expect(hasGoalDetail(noGoals)).toBe(false);
    expect(hasGoalDetail({ ...finished, status: "LIVE" })).toBe(false);
  });

  it("a flip inverts the global state for that match only", () => {
    const flipped = new Set(["g1"]);
    expect(isGoalDetailOpen("g1", false, flipped)).toBe(true);
    expect(isGoalDetailOpen("g1", true, flipped)).toBe(false);
    expect(isGoalDetailOpen("g2", false, flipped)).toBe(false);
    expect(isGoalDetailOpen("g2", true, flipped)).toBe(true);
  });
});

describe("TV detail", () => {
  const upcoming: Match = {
    ...makeMatch("t1", "2026-11-25T20:00:00Z"),
    status: "SCHEDULED",
    tvPt: { channels: ["Sport TV"], confidence: "confirmed" },
    tvAbroad: [
      { country: "gb", channels: ["Sky Sports", "TNT Sports"], confidence: "likely" },
      { country: "us", channels: ["USA Net"], confidence: "confirmed" },
    ],
  };

  it("a match to be played with channels has a TV panel; a finished or cancelled one does not", () => {
    expect(hasTvDetail(upcoming)).toBe(true);
    expect(hasTvDetail({ ...upcoming, status: "LIVE" })).toBe(true);
    expect(hasTvDetail({ ...upcoming, status: "POSTPONED" })).toBe(true);
    expect(hasTvDetail({ ...upcoming, status: "FINISHED" })).toBe(false);
    expect(hasTvDetail({ ...upcoming, status: "CANCELLED" })).toBe(false);
    expect(showsTvSlot({ ...upcoming, status: "FINISHED" })).toBe(false);
    expect(showsTvSlot({ ...upcoming, status: "SCHEDULED" })).toBe(true);
  });

  it("a highlight is offered only for a finished match", () => {
    const highlight = {
      url: "https://www.youtube.com/watch?v=abc",
      title: "Resumo",
      channel: "Canal",
    };
    expect(highlightOf({ ...upcoming, status: "FINISHED", highlight })).toEqual(highlight);
    expect(highlightOf({ ...upcoming, status: "SCHEDULED", highlight })).toBeUndefined();
    expect(highlightOf({ ...upcoming, status: "FINISHED" })).toBeUndefined();
  });

  it("abroad channels alone are enough; none at all is not", () => {
    const { tvPt: _tvPt, ...abroadOnly } = upcoming;
    expect(hasTvDetail(abroadOnly)).toBe(true);
    const { tvAbroad: _tvAbroad, ...ptOnly } = upcoming;
    expect(hasTvDetail(ptOnly)).toBe(true);
    expect(hasTvDetail(makeMatch("t2", "2026-11-25T20:00:00Z"))).toBe(false);
  });

  it("the all-goals toggle never opens a TV panel; only its own flip does", () => {
    expect(isMatchDetailOpen(upcoming, true, new Set())).toBe(false);
    expect(isMatchDetailOpen(upcoming, false, new Set(["t1"]))).toBe(true);
    // A flip while the toggle is on still opens it (not an XOR).
    expect(isMatchDetailOpen(upcoming, true, new Set(["t1"]))).toBe(true);
  });

  it("a match without a TV panel keeps the goal-detail logic", () => {
    const plain = makeMatch("t3", "2026-11-25T20:00:00Z");
    expect(isMatchDetailOpen(plain, true, new Set())).toBe(true);
    expect(isMatchDetailOpen(plain, true, new Set(["t3"]))).toBe(false);
  });

  it("the hover text lists each country on its own line and marks likely ones", () => {
    expect(tvTitle(upcoming, "en")).toBe(
      "Portugal: Sport TV\nUK: Sky Sports / TNT Sports (likely)\nUS: USA Net",
    );
    expect(tvTitle(upcoming, "pt")).toBe(
      "Portugal: Sport TV\nReino Unido: Sky Sports / TNT Sports (provável)\nEUA: USA Net",
    );
  });

  it("the hover text shows a dash when there is no PT channel", () => {
    const { tvPt: _tvPt, ...abroadOnly } = upcoming;
    expect(tvTitle(abroadOnly, "pt").split("\n")[0]).toBe("Portugal: —");
  });

  it("the line shows the first channel short, with a plus when there are more", () => {
    expect(shortChannels({ channels: ["Sport TV"], confidence: "confirmed" })).toBe("STV");
    expect(shortChannels({ channels: ["Sky Sports"], confidence: "likely" })).toBe("SS");
    expect(shortChannels({ channels: ["DAZN"], confidence: "confirmed" })).toBe("DAZN");
    expect(shortChannels({ channels: ["Sport TV", "DAZN"], confidence: "confirmed" })).toBe("D/S");
    expect(shortChannels({ channels: ["DAZN", "Sport TV"], confidence: "confirmed" })).toBe("D/S");
    expect(shortChannels({ channels: ["DAZN", "BTV"], confidence: "confirmed" })).toBe("DAZN+");
  });

  it("channels join with a slash", () => {
    expect(channelsText({ channels: ["A", "B"], confidence: "likely" })).toBe("A / B");
  });
});

describe("big knockout matches", () => {
  function phaseOf(competitionId: string, stage: Phase["stage"], matches: Match[]): Phase {
    const phase: Phase = { competitionId, order: 1, name: "Phase", kind: "ties", matches };
    return stage === undefined ? phase : { ...phase, stage };
  }
  const final = makeMatch("final", "2026-11-28T20:00:00Z");
  const quarter = makeMatch("quarter", "2026-10-01T20:00:00Z");
  const other = makeMatch("other", "2026-11-28T20:00:00Z");
  const none = new Set<string>();

  it("collects the matches of a semi-final or final phase of a big competition", () => {
    const phases = [
      phaseOf("libertadores", "final", [final]),
      phaseOf("libertadores", undefined, [quarter]),
      phaseOf("liga-portugal", "final", [other]),
    ];
    expect([...bigMatchIds(phases)]).toEqual(["final"]);
  });

  it("lifts a match with no main team to interest 2, and never lowers one", () => {
    const big = new Set(["final"]);
    expect(matchInterest(final, none, none, big)).toBe(2);
    expect(matchInterest(final, none, none)).toBe(0);
    expect(matchInterest(final, new Set(["a", "b"]), none, big)).toBe(4);
    expect(matchInterest(final, none, new Set(["a"]), big)).toBe(2);
    expect(matchInterest(final, new Set(["a"]), new Set(["b"]), big)).toBe(3);
  });

  it("lets a big match through the main and mainSecondary filters", () => {
    const big = new Set(["final"]);
    expect(passesInterestFilter(final, "main", none, none, big)).toBe(true);
    expect(passesInterestFilter(final, "mainSecondary", none, none, big)).toBe(true);
    expect(passesInterestFilter(other, "main", none, none, big)).toBe(false);
    expect(passesInterestFilter(other, "mainSecondary", none, none, big)).toBe(false);
  });

  it("sorts a big match above a plain one", () => {
    const sorted = sortByInterest([other, final], none, none, new Set(["final"]));
    expect(sorted.map((m) => m.id)).toEqual(["final", "other"]);
  });
});
