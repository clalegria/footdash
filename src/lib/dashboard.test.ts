import { describe, expect, it } from "vitest";
import type { LiveClock, Match, SourceStatus, StandingRow } from "../model.js";
import {
  ageMinutes,
  bucketMatches,
  CHECK_LATE_MINUTES,
  canShiftWindow,
  channelsText,
  freshnessWarning,
  goalLines,
  hasGoalDetail,
  hasTvDetail,
  highlightOf,
  initialAndSurname,
  isGoalDetailOpen,
  isMatchDetailOpen,
  liveMinuteLabel,
  matchDayRange,
  matchInterest,
  minuteOrder,
  passesInterestFilter,
  pickTableLines,
  shortChannels,
  showsTvSlot,
  sortByInterest,
  surname,
  teamMatches,
  tvTitle,
  withClockStatus,
} from "./dashboard.js";
import { DICTIONARY } from "./i18n.js";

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

describe("minuteOrder", () => {
  it("orders a minute, its stoppage time and the next minute", () => {
    expect(minuteOrder("45'")).toBe(45);
    expect(minuteOrder("45'+1'")).toBeCloseTo(45.01);
    expect(minuteOrder("90'+12'")).toBeCloseTo(90.12);
    expect(minuteOrder("45'")).toBeLessThan(minuteOrder("45'+1'"));
    expect(minuteOrder("45'+9'")).toBeLessThan(minuteOrder("46'"));
    expect(minuteOrder("90'+6'")).toBeGreaterThan(minuteOrder("90'"));
  });

  it("is Infinity for text it cannot read", () => {
    expect(minuteOrder("")).toBe(Number.POSITIVE_INFINITY);
    expect(minuteOrder("half-time")).toBe(Number.POSITIVE_INFINITY);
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

describe("ageMinutes", () => {
  it("measures whole minutes and never goes negative", () => {
    expect(ageMinutes("2026-11-22T09:00:00Z", "2026-11-22T12:30:59Z")).toBe(210);
    expect(ageMinutes("2026-11-22T12:00:00Z", "2026-11-22T11:00:00Z")).toBe(0);
  });
});

describe("freshnessWarning", () => {
  const generated = "2026-11-22T09:00:00Z";
  const now = new Date("2026-11-22T12:00:00Z");
  const minutesBefore = (minutes: number): string =>
    new Date(now.getTime() - minutes * 60000).toISOString();
  const fresh = (competitionId: string): SourceStatus => ({
    competitionId,
    provider: "espn",
    lastSuccessUtc: generated,
    stale: false,
  });
  const stale = (competitionId: string, lastSuccessUtc: string): SourceStatus => ({
    competitionId,
    provider: "football-data",
    lastSuccessUtc,
    stale: true,
  });

  it("is null when nothing is stale and the check is recent", () => {
    const checked = minutesBefore(CHECK_LATE_MINUTES / 2);
    expect(freshnessWarning([fresh("a"), fresh("b")], generated, checked, now)).toBeNull();
  });

  it("says stale, with the oldest stale lastSuccessUtc", () => {
    const sources = [
      fresh("a"),
      stale("b", "2026-11-22T03:00:00Z"),
      stale("c", "2026-11-21T03:00:00Z"),
    ];
    expect(freshnessWarning(sources, generated, minutesBefore(5), now)).toEqual({
      reason: "stale",
      dataUtc: "2026-11-21T03:00:00Z",
    });
  });

  it("says late, with the generated time, when the last check is over the limit", () => {
    const checked = minutesBefore(CHECK_LATE_MINUTES + 60);
    expect(freshnessWarning([fresh("a")], generated, checked, now)).toEqual({
      reason: "late",
      dataUtc: generated,
    });
  });

  it("falls back to generatedUtc when there is no checkedUtc", () => {
    const old = minutesBefore(CHECK_LATE_MINUTES + 1);
    expect(freshnessWarning([fresh("a")], old, undefined, now)).toEqual({
      reason: "late",
      dataUtc: old,
    });
    expect(freshnessWarning([fresh("a")], minutesBefore(5), undefined, now)).toBeNull();
  });

  it("lets a stale source win over a late check", () => {
    const sources = [stale("a", "2026-11-22T03:00:00Z")];
    const checked = minutesBefore(CHECK_LATE_MINUTES + 60);
    expect(freshnessWarning(sources, generated, checked, now)?.reason).toBe("stale");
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

describe("initialAndSurname", () => {
  it("puts the first initial before the surname", () => {
    expect(initialAndSurname("Kylian Mbappé")).toBe("K. Mbappé");
    expect(initialAndSurname("Cristian Cásseres Jr.")).toBe("C. Cásseres Jr.");
  });

  it("adds no initial when the surname is the whole name", () => {
    expect(initialAndSurname("Pedro Neto")).toBe("Pedro Neto");
    expect(initialAndSurname("Vinícius Júnior")).toBe("Vinícius Júnior");
    expect(initialAndSurname("Pepê")).toBe("Pepê");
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

  const teams = { home: "Liverpool", away: "Man Utd" };

  it("builds one line per goal with initial and surname, tags, assists and a tip", () => {
    const lines = goalLines(finished, "en", teams);
    expect(lines).toEqual([
      {
        minute: "13'",
        side: "home",
        kind: "goal",
        scorer: "M. Salah",
        assist: "T. Alexander-Arnold",
        score: "1-0",
        tip: "Goal for Liverpool (1-0), minute 13, scored by Mohamed Salah, assisted by Trent Alexander-Arnold",
      },
      {
        minute: "45+1'",
        side: "away",
        kind: "goal",
        scorer: "B. Fernandes (pen.)",
        score: "1-1",
        tip: "Goal for Man Utd (1-1), minute 45+1, penalty scored by Bruno Fernandes",
      },
      {
        minute: "80'",
        side: "home",
        kind: "goal",
        scorer: "H. Maguire (o.g.)",
        score: "2-1",
        tip: "Goal for Liverpool (2-1), minute 80, own goal by Harry Maguire",
      },
    ]);
  });

  it("tags and tips follow the language", () => {
    const lines = goalLines(finished, "pt", teams);
    expect(lines[1]?.scorer).toBe("B. Fernandes (g.p.)");
    expect(lines[2]?.scorer).toBe("H. Maguire (a.g.)");
    expect(lines[0]?.tip).toBe(
      "Golo: Liverpool (1-0), minuto 13, marcado por Mohamed Salah, assistência de Trent Alexander-Arnold",
    );
  });

  it("counts the score in match order, whatever order the goals are listed in", () => {
    const reversed: Match = { ...finished, goals: [...(finished.goals ?? [])].reverse() };
    expect(goalLines(reversed, "en", teams).map((l) => l.tip.split(",")[0])).toEqual([
      "Goal for Liverpool (1-0)",
      "Goal for Man Utd (1-1)",
      "Goal for Liverpool (2-1)",
    ]);
  });

  it("keeps a one-word name whole and names the teams from the match by default", () => {
    const pepe: Match = {
      ...finished,
      goals: [{ minute: "5'", side: "home", scorer: "Pepê", ownGoal: false, penalty: false }],
    };
    const [line] = goalLines(pepe, "en");
    expect(line?.scorer).toBe("Pepê");
    expect(line?.tip).toBe(`Goal for ${finished.home.name} (1-0), minute 5, scored by Pepê`);
  });

  it("has no lines without goals", () => {
    expect(goalLines(makeMatch("g2", "2026-11-21T15:00:00Z"), "pt")).toEqual([]);
  });

  it("only a finished match with goals has detail", () => {
    expect(hasGoalDetail(finished)).toBe(true);
    expect(hasGoalDetail({ ...finished, goals: [] })).toBe(false);
    const { goals: _goals, ...noGoals } = finished;
    expect(hasGoalDetail(noGoals)).toBe(false);
    expect(hasGoalDetail({ ...finished, status: "LIVE" })).toBe(true);
    expect(hasGoalDetail({ ...finished, status: "SCHEDULED" })).toBe(false);
  });

  it("a 0-0 with a red card has detail", () => {
    const redOnly: Match = {
      ...finished,
      score: { home: 0, away: 0 },
      goals: [],
      redCards: [{ minute: "12'", side: "home", player: "Thomas Meunier" }],
    };
    expect(hasGoalDetail(redOnly)).toBe(true);
    expect(hasGoalDetail({ ...redOnly, redCards: [] })).toBe(false);
    expect(hasGoalDetail({ ...redOnly, status: "LIVE" })).toBe(true);
  });

  it("merges red cards into the goals in match order, stoppage time included", () => {
    const merged: Match = {
      ...finished,
      redCards: [
        { minute: "90+6'", side: "away", player: "Justin Kluivert" },
        { minute: "45+1'", side: "home", player: "Leny Yoro" },
        { minute: "80'", side: "away", player: "Marcus Tavernier" },
      ],
    };
    const lines = goalLines(merged, "en");
    expect(lines.map((l) => [l.minute, l.kind])).toEqual([
      ["13'", "goal"],
      ["45+1'", "goal"],
      ["45+1'", "red"],
      ["80'", "goal"],
      ["80'", "red"],
      ["90+6'", "red"],
    ]);
    expect(lines.find((l) => l.minute === "45+1'" && l.kind === "red")).toEqual({
      minute: "45+1'",
      side: "home",
      kind: "red",
      scorer: "L. Yoro",
      tip: `Red card to Leny Yoro (${finished.home.name}), minute 45+1`,
    });
  });

  it("a red line has the initial and surname, a tip and never an assist", () => {
    const lines = goalLines(
      {
        ...finished,
        goals: [],
        redCards: [{ minute: "12'", side: "home", player: "Thomas Meunier" }],
      },
      "pt",
      teams,
    );
    expect(lines).toEqual([
      {
        minute: "12'",
        side: "home",
        kind: "red",
        scorer: "T. Meunier",
        tip: "Cartão vermelho: Thomas Meunier (Liverpool), minuto 12",
      },
    ]);
  });

  it("puts a goal before a red card on the same minute, whichever list holds it first", () => {
    const tie: Match = {
      ...finished,
      goals: [
        { minute: "80'", side: "home", scorer: "Harry Maguire", ownGoal: false, penalty: false },
      ],
      redCards: [{ minute: "80'", side: "away", player: "Somebody Else" }],
    };
    expect(goalLines(tie, "en").map((l) => l.kind)).toEqual(["goal", "red"]);
  });

  it("a red card with no goals list still gives lines", () => {
    const { goals: _goals, ...noGoals } = finished;
    const lines = goalLines(
      { ...noGoals, redCards: [{ minute: "5'", side: "home", player: "Thomas Meunier" }] },
      "en",
    );
    expect(lines.map((l) => l.kind)).toEqual(["red"]);
  });

  it("skips an unnamed red card (a coach's, in an older snapshot)", () => {
    const { goals: _goals, ...noGoals } = finished;
    const coachOnly: Match = { ...noGoals, redCards: [{ minute: "56'", side: "home" }] };
    expect(goalLines(coachOnly, "en")).toEqual([]);
    expect(hasGoalDetail(coachOnly)).toBe(false);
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
    // A live match with goals opens its goals, not the TV panel.
    const liveWithGoal: Match = {
      ...upcoming,
      status: "LIVE",
      goals: [{ minute: "12'", side: "home", scorer: "A. Silva", ownGoal: false, penalty: false }],
    };
    expect(hasTvDetail(liveWithGoal)).toBe(false);
    expect(hasGoalDetail(liveWithGoal)).toBe(true);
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

describe("round matches", () => {
  const final = makeMatch("final", "2026-11-28T20:00:00Z");
  const other = makeMatch("other", "2026-11-28T20:00:00Z");
  const none = new Set<string>();
  const mainRound = { main: new Set(["final"]), secondary: new Set<string>() };
  const secondaryRound = { main: new Set<string>(), secondary: new Set(["final"]) };

  it("lifts a match in a main round to interest 2, and never lowers one", () => {
    expect(matchInterest(final, none, none, mainRound)).toBe(2);
    expect(matchInterest(final, none, none)).toBe(0);
    expect(matchInterest(final, new Set(["a", "b"]), none, mainRound)).toBe(4);
    expect(matchInterest(final, none, new Set(["a"]), mainRound)).toBe(2);
    expect(matchInterest(final, new Set(["a"]), new Set(["b"]), mainRound)).toBe(3);
  });

  it("lifts a match in a secondary round to interest 1, and never lowers one", () => {
    expect(matchInterest(final, none, none, secondaryRound)).toBe(1);
    expect(matchInterest(final, new Set(["a"]), none, secondaryRound)).toBe(2);
  });

  it("lets a main round through both filters, a secondary round only through mainSecondary", () => {
    expect(passesInterestFilter(final, "main", none, none, mainRound)).toBe(true);
    expect(passesInterestFilter(final, "mainSecondary", none, none, mainRound)).toBe(true);
    expect(passesInterestFilter(final, "main", none, none, secondaryRound)).toBe(false);
    expect(passesInterestFilter(final, "mainSecondary", none, none, secondaryRound)).toBe(true);
    expect(passesInterestFilter(other, "main", none, none, mainRound)).toBe(false);
    expect(passesInterestFilter(other, "mainSecondary", none, none, mainRound)).toBe(false);
  });

  it("sorts a round match above a plain one", () => {
    const sorted = sortByInterest([other, final], none, none, secondaryRound);
    expect(sorted.map((m) => m.id)).toEqual(["final", "other"]);
  });
});

describe("liveMinuteLabel", () => {
  const t = DICTIONARY.en;
  const checked = "2026-11-29T15:50:00Z";
  const clock = (over: Partial<LiveClock>): LiveClock => ({
    period: 2,
    minute: 67,
    addedMinutes: 0,
    checkedUtc: checked,
    ...over,
  });
  const at = (minutes: number) => new Date(new Date(checked).getTime() + minutes * 60000);

  it("shows the minute and ticks it forward by whole minutes", () => {
    expect(liveMinuteLabel(clock({}), at(0), t)).toBe("67'");
    expect(liveMinuteLabel(clock({}), at(5), t)).toBe("72'");
    expect(liveMinuteLabel(clock({}), new Date(at(5).getTime() + 59000), t)).toBe("72'");
  });

  it("never goes back when now is before the check", () => {
    expect(liveMinuteLabel(clock({}), at(-3), t)).toBe("67'");
  });

  it("shows the pause label and does not tick", () => {
    const pause = clock({ period: 1, minute: 45, pause: "half-time" });
    expect(liveMinuteLabel(pause, at(4), t)).toBe("HT");
    expect(liveMinuteLabel({ ...pause, pause: "extra-time-break" }, at(4), t)).toBe("ET");
    expect(liveMinuteLabel({ ...pause, pause: "shoot-out" }, at(4), t)).toBe("Pens");
    expect(liveMinuteLabel(pause, at(4), DICTIONARY.pt)).toBe("Int.");
  });

  it("caps at the end of the half with a plus once the minute runs past it", () => {
    expect(liveMinuteLabel(clock({ minute: 88 }), at(2), t)).toBe("90'");
    expect(liveMinuteLabel(clock({ minute: 88 }), at(3), t)).toBe("90+'");
    expect(liveMinuteLabel(clock({ period: 1, minute: 44 }), at(5), t)).toBe("45+'");
    expect(liveMinuteLabel(clock({ period: 3, minute: 104 }), at(2), t)).toBe("105+'");
    expect(liveMinuteLabel(clock({ period: 4, minute: 119 }), at(2), t)).toBe("120+'");
  });

  it("counts added time forward, up to 15 minutes", () => {
    const added = clock({ minute: 90, addedMinutes: 2 });
    expect(liveMinuteLabel(added, at(0), t)).toBe("90+2'");
    expect(liveMinuteLabel(added, at(3), t)).toBe("90+5'");
    expect(liveMinuteLabel(added, at(13), t)).toBe("90+15'");
    expect(liveMinuteLabel(added, at(14), t)).toBe("90+'");
  });
});

describe("withClockStatus", () => {
  const match = makeMatch("c1", "2026-11-29T15:00:00Z");

  it("keeps a match before kick-off scheduled", () => {
    expect(withClockStatus(match, "2026-11-29T14:59:00Z").status).toBe("SCHEDULED");
  });

  it("shows a kicked-off scheduled match as live for two hours", () => {
    expect(withClockStatus(match, "2026-11-29T15:00:00Z").status).toBe("LIVE");
    expect(withClockStatus(match, "2026-11-29T16:59:00Z").status).toBe("LIVE");
    expect(withClockStatus(match, "2026-11-29T17:00:00Z").status).toBe("SCHEDULED");
  });

  it("never changes a status the snapshot already moved on", () => {
    const finished = { ...match, status: "FINISHED" as const };
    expect(withClockStatus(finished, "2026-11-29T15:30:00Z")).toBe(finished);
    const postponed = { ...match, status: "POSTPONED" as const };
    expect(withClockStatus(postponed, "2026-11-29T15:30:00Z").status).toBe("POSTPONED");
  });
});
