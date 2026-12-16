import { describe, expect, it } from "vitest";
import type { Competition, Match, Phase } from "../model.js";
import { nationalStatus, seasonYear } from "./national.js";

const euro: Competition = {
  id: "euro",
  name: "Euro",
  tier: "N",
  type: "tournament",
  season: "2024",
  active: false,
  code: "EU",
  cutLines: [],
  defaultView: "national",
};

function match(id: string, overrides: Partial<Match> = {}): Match {
  return {
    id,
    competitionId: "euro",
    kickoffUtc: "2024-07-14T19:00:00Z",
    status: "FINISHED",
    home: { id: "spain", name: "Spain" },
    away: { id: "england", name: "England" },
    importance: 0,
    source: "espn",
    ...overrides,
  };
}

function phase(round: string | undefined, matches: Match[]): Phase {
  return {
    competitionId: "euro",
    order: 1,
    name: "Final",
    kind: "ties",
    matches,
    ...(round === undefined ? {} : { round }),
  };
}

const now = new Date("2026-12-07T12:00:00Z");

describe("seasonYear", () => {
  it("finds a year or a season span", () => {
    expect(seasonYear("2024")).toBe("2024");
    expect(seasonYear("2026-27")).toBe("2026-27");
    expect(seasonYear("Euro 2024 finals")).toBe("2024");
  });

  it("keeps the whole label when there is no year", () => {
    expect(seasonYear("current")).toBe("current");
  });
});

describe("nationalStatus", () => {
  it("gives the earliest scheduled match after now", () => {
    const later = match("a", { status: "SCHEDULED", kickoffUtc: "2027-06-01T19:00:00Z" });
    const sooner = match("b", { status: "SCHEDULED", kickoffUtc: "2027-03-20T19:00:00Z" });
    const past = match("c", { status: "SCHEDULED", kickoffUtc: "2026-11-01T19:00:00Z" });
    expect(nationalStatus(euro, [phase("final", [later])], [sooner, past], now)).toEqual({
      kind: "next",
      kickoffUtc: "2027-03-20T19:00:00Z",
    });
  });

  it("ignores another competition's matches", () => {
    const other = match("x", {
      competitionId: "nations",
      status: "SCHEDULED",
      kickoffUtc: "2027-03-20T19:00:00Z",
    });
    expect(nationalStatus(euro, [], [other], now)).toEqual({ kind: "season", year: "2024" });
  });

  it("gives a club cup's last final winner too", () => {
    const cwc: Competition = {
      ...euro,
      id: "cwc",
      type: "cup",
      tier: "C",
      season: "2025",
      occasional: true,
    };
    const final = match("f", { competitionId: "cwc", score: { home: 0, away: 3 } });
    const cwcPhase: Phase = { ...phase("final", [final]), competitionId: "cwc" };
    expect(nationalStatus(cwc, [cwcPhase], [], now)).toEqual({
      kind: "winner",
      teamIds: ["england"],
      year: "2025",
    });
    expect(nationalStatus(cwc, [], [], now)).toEqual({ kind: "season", year: "2025" });
  });

  it("gives the winner of the final by the higher score", () => {
    const final = match("f", { score: { home: 2, away: 1 } });
    expect(nationalStatus(euro, [phase("final", [final])], [], now)).toEqual({
      kind: "winner",
      teamIds: ["spain"],
      year: "2024",
    });
  });

  it("prefers the tie winner, then the shoot-out", () => {
    const tie = match("f", { score: { home: 1, away: 1 }, tieWinnerId: "england" });
    expect(nationalStatus(euro, [phase("final", [tie])], [], now)).toMatchObject({
      teamIds: ["england"],
    });
    const pens = match("g", { score: { home: 1, away: 1, pens: { home: 3, away: 4 } } });
    expect(nationalStatus(euro, [phase("final", [pens])], [], now)).toMatchObject({
      teamIds: ["england"],
    });
  });

  it("gives both winners when the final phase has two finals", () => {
    const pathA = match("a", { score: { home: 2, away: 1 }, kickoffUtc: "2026-03-26T19:00:00Z" });
    const pathB = match("b", {
      home: { id: "italy", name: "Italy" },
      away: { id: "wales", name: "Wales" },
      score: { home: 0, away: 1 },
      kickoffUtc: "2026-03-26T19:45:00Z",
    });
    expect(nationalStatus(euro, [phase("final", [pathA, pathB])], [], now)).toEqual({
      kind: "winner",
      teamIds: ["spain", "wales"],
      year: "2024",
    });
  });

  it("finds the winner of the Olympics' gold-medal match", () => {
    const gold = match("g", { score: { home: 1, away: 0 } });
    expect(nationalStatus(euro, [phase("gold-medal-match", [gold])], [], now)).toEqual({
      kind: "winner",
      teamIds: ["spain"],
      year: "2024",
    });
  });

  it("gives a qualifier's season even with a finished final, but still its next match", () => {
    const qualifier: Competition = { ...euro, qualifier: true };
    const final = match("f", { score: { home: 2, away: 1 } });
    expect(nationalStatus(qualifier, [phase("final", [final])], [], now)).toEqual({
      kind: "season",
      year: "2024",
    });
    const upcoming = match("n", { status: "SCHEDULED", kickoffUtc: "2027-03-20T19:00:00Z" });
    expect(nationalStatus(qualifier, [phase("final", [final, upcoming])], [], now)).toEqual({
      kind: "next",
      kickoffUtc: "2027-03-20T19:00:00Z",
    });
  });

  it("falls back to the season without a decided final", () => {
    const semi = match("s", { score: { home: 2, away: 1 } });
    expect(nationalStatus(euro, [phase("semi-final", [semi])], [], now)).toEqual({
      kind: "season",
      year: "2024",
    });
    const draw = match("d", { score: { home: 1, away: 1 } });
    expect(nationalStatus(euro, [phase("final", [draw])], [], now).kind).toBe("season");
    expect(nationalStatus(euro, [phase(undefined, [])], [], now).kind).toBe("season");
  });
});
