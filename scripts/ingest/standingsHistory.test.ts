import { describe, expect, it } from "vitest";
import type { StandingRow } from "../../src/model.js";
import {
  emptyHistory,
  HISTORY_KEEP_DAYS,
  parseStandingsHistory,
  recordStandings,
  type StandingsHistory,
  withHistoryPositions,
} from "./standingsHistory.js";

function row(teamId: string, position: number, extra: Partial<StandingRow> = {}): StandingRow {
  return {
    competitionId: "liga",
    position,
    teamId,
    played: 10,
    won: 5,
    drawn: 3,
    lost: 2,
    gf: 15,
    ga: 10,
    gd: 5,
    points: 18,
    form: [],
    ...extra,
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;

describe("withHistoryPositions", () => {
  const history: StandingsHistory = {
    tables: {
      "liga|": [
        { sinceUtc: "2026-12-01T10:00:00Z", positions: { a: 1, b: 2 } },
        { sinceUtc: "2026-12-05T10:00:00Z", positions: { a: 2, b: 1 } },
      ],
    },
  };
  const today = [row("a", 1), row("b", 2), row("c", 3, { previousPosition: 9 })];

  it("covers a table whose first entry is exactly at `at`", () => {
    const out = withHistoryPositions(today, history, new Date("2026-12-01T10:00:00Z"));
    expect(out.map((r) => r.previousPosition)).toEqual([1, 2, undefined]);
  });

  it("leaves a table alone when its first entry is just after `at`", () => {
    const out = withHistoryPositions(today, history, new Date("2026-12-01T09:59:59Z"));
    expect(out).toEqual(today);
    expect(out[2]?.previousPosition).toBe(9);
  });

  it("uses the last entry in force at `at`", () => {
    const out = withHistoryPositions(today, history, new Date("2026-12-07T00:00:00Z"));
    expect(out.map((r) => r.previousPosition)).toEqual([2, 1, undefined]);
  });

  it("removes previousPosition for a team missing from the entry", () => {
    const out = withHistoryPositions(today, history, new Date("2026-12-07T00:00:00Z"));
    expect(out[2] && "previousPosition" in out[2]).toBe(false);
  });

  it("leaves a table the history does not know unchanged", () => {
    const other = [row("x", 1, { competitionId: "other", previousPosition: 4 })];
    expect(withHistoryPositions(other, history, new Date("2026-12-07T00:00:00Z"))).toEqual(other);
  });

  it("keeps groups apart and does not mutate its input", () => {
    const grouped: StandingsHistory = {
      tables: {
        "cl|A": [{ sinceUtc: "2026-12-01T00:00:00Z", positions: { a: 2 } }],
        "cl|B": [{ sinceUtc: "2026-12-01T00:00:00Z", positions: { a: 1 } }],
      },
    };
    const rows = [row("a", 1, { competitionId: "cl", group: "A" })];
    const out = withHistoryPositions(rows, grouped, new Date("2026-12-02T00:00:00Z"));
    expect(out[0]?.previousPosition).toBe(2);
    expect(rows[0]?.previousPosition).toBeUndefined();
  });
});

describe("recordStandings", () => {
  const now = new Date("2026-12-10T05:41:54.321Z");

  it("starts a table with one entry, in the snapshot's time style", () => {
    const out = recordStandings(emptyHistory(), [row("a", 1), row("b", 2)], now);
    expect(out.tables["liga|"]).toEqual([
      { sinceUtc: "2026-12-10T05:41:54Z", positions: { a: 1, b: 2 } },
    ]);
  });

  it("adds no entry when the positions are unchanged", () => {
    const first = recordStandings(emptyHistory(), [row("a", 1), row("b", 2)], now);
    const later = new Date(now.getTime() + 3600_000);
    const out = recordStandings(first, [row("a", 1), row("b", 2)], later);
    expect(out.tables["liga|"]).toHaveLength(1);
  });

  it("adds an entry when a team moves, joins or leaves", () => {
    const first = recordStandings(emptyHistory(), [row("a", 1), row("b", 2)], now);
    const later = new Date(now.getTime() + 3600_000);
    const moved = recordStandings(first, [row("b", 1), row("a", 2)], later);
    expect(moved.tables["liga|"]).toHaveLength(2);
    const joined = recordStandings(first, [row("a", 1), row("b", 2), row("c", 3)], later);
    expect(joined.tables["liga|"]).toHaveLength(2);
    const left = recordStandings(first, [row("a", 1)], later);
    expect(left.tables["liga|"]).toHaveLength(2);
  });

  it("keeps groups as separate tables and does not mutate its input", () => {
    const rows = [
      row("a", 1, { competitionId: "cl", group: "A" }),
      row("a", 2, { competitionId: "cl", group: "B" }),
    ];
    const start = emptyHistory();
    const out = recordStandings(start, rows, now);
    expect(Object.keys(out.tables).sort()).toEqual(["cl|A", "cl|B"]);
    expect(start.tables).toEqual({});
  });

  it("prunes old entries but keeps the newest one at or before the cutoff", () => {
    const day = (n: number) =>
      `${new Date(now.getTime() - n * DAY_MS).toISOString().slice(0, 19)}Z`;
    const history: StandingsHistory = {
      tables: {
        "liga|": [
          { sinceUtc: day(30), positions: { a: 3 } },
          { sinceUtc: day(20), positions: { a: 2 } },
          { sinceUtc: day(HISTORY_KEEP_DAYS), positions: { a: 4 } },
          { sinceUtc: day(5), positions: { a: 1 } },
        ],
      },
    };
    const out = recordStandings(history, [row("a", 1)], now);
    expect(out.tables["liga|"]?.map((e) => e.positions.a)).toEqual([4, 1]);
    expect(history.tables["liga|"]).toHaveLength(4);
  });

  it("drops a table absent from the standings whose last entry is older than the cutoff", () => {
    const old = new Date(now.getTime() - 20 * DAY_MS).toISOString();
    const recent = new Date(now.getTime() - 2 * DAY_MS).toISOString();
    const history: StandingsHistory = {
      tables: {
        "old|": [{ sinceUtc: old, positions: { a: 1 } }],
        "recent|": [{ sinceUtc: recent, positions: { a: 1 } }],
      },
    };
    const out = recordStandings(history, [row("a", 1)], now);
    expect(Object.keys(out.tables).sort()).toEqual(["liga|", "recent|"]);
  });
});

describe("parseStandingsHistory", () => {
  it("reads what it wrote", () => {
    const history = recordStandings(
      emptyHistory(),
      [row("a", 1)],
      new Date("2026-12-10T00:00:00Z"),
    );
    expect(parseStandingsHistory(JSON.stringify(history))).toEqual(history);
  });

  it("returns null for bad JSON or the wrong shape", () => {
    expect(parseStandingsHistory("not json")).toBeNull();
    expect(parseStandingsHistory("{}")).toBeNull();
    expect(parseStandingsHistory('{"tables":{"a":[{"sinceUtc":1}]}}')).toBeNull();
    expect(
      parseStandingsHistory('{"tables":{"a":[{"sinceUtc":"x","positions":{"t":"1"}}]}}'),
    ).toBeNull();
  });
});
