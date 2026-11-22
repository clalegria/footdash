import { describe, expect, it } from "vitest";
import type { Match, SourceStatus, StandingRow } from "../model.js";
import {
  ageMinutes,
  bucketMatches,
  formatAge,
  freshnessText,
  LONG_TABLE_ROWS,
  pickTableLines,
  providerFreshness,
  surname,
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

function positionsOf(rows: StandingRow[], cuts: number[]): (number | string)[] {
  return pickTableLines(rows, cuts).map((l) => (l.kind === "row" ? l.row.position : "gap"));
}

describe("pickTableLines", () => {
  it("shows a short table whole, marking the cut lines", () => {
    const rows = makeRows(LONG_TABLE_ROWS - 2);
    const lines = pickTableLines(rows, [4, 15]);
    expect(lines.length).toBe(rows.length);
    const cuts = lines.flatMap((l) => (l.kind === "row" && l.cutAfter ? [l.row.position] : []));
    expect(cuts).toEqual([4, 15]);
  });

  it("shows a long table whole when it has fewer than 2 cut lines", () => {
    const rows = makeRows(LONG_TABLE_ROWS + 16);
    expect(pickTableLines(rows, [8]).length).toBe(rows.length);
    expect(pickTableLines(rows, []).length).toBe(rows.length);
  });

  it("collapses a long table around both cut lines", () => {
    const rows = makeRows(LONG_TABLE_ROWS + 16);
    const first = 8;
    const second = 24;
    const topEnd = first + 4;
    const bottomStart = second - 2;
    const bottomEnd = second + 3;
    const expected: (number | string)[] = [];
    for (let p = 1; p <= topEnd; p++) expected.push(p);
    expected.push("gap");
    for (let p = bottomStart; p <= bottomEnd; p++) expected.push(p);
    expect(positionsOf(rows, [first, second])).toEqual(expected);
  });

  it("describes the hidden range in the gap line", () => {
    const rows = makeRows(LONG_TABLE_ROWS + 16);
    const first = 8;
    const second = 24;
    const gap = pickTableLines(rows, [first, second]).find((l) => l.kind === "gap");
    expect(gap).toEqual({ kind: "gap", from: first + 5, to: second - 3 });
  });

  it("keeps both cut lines visible after collapsing", () => {
    const rows = makeRows(LONG_TABLE_ROWS + 16);
    const lines = pickTableLines(rows, [8, 24]);
    const cuts = lines.flatMap((l) => (l.kind === "row" && l.cutAfter ? [l.row.position] : []));
    expect(cuts).toEqual([8, 24]);
  });

  it("sorts by position even if the rows arrive shuffled", () => {
    const rows = makeRows(6).reverse();
    expect(positionsOf(rows, [2, 5])).toEqual([1, 2, 3, 4, 5, 6]);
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
