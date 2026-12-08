import { describe, expect, it } from "vitest";
import type { Competition, Match, Phase } from "../model.js";
import {
  effectiveRoundTiers,
  groupOfferedCompetitions,
  offeredCompetitions,
  offeredRounds,
  parseRoundTiers,
  roundMatches,
  roundTierOf,
  setRoundTier,
} from "./roundTiers.js";

function competition(
  id: string,
  type: Competition["type"],
  tier: Competition["tier"],
  roundInterest?: Competition["roundInterest"],
): Competition {
  const base: Competition = {
    id,
    name: id,
    tier,
    type,
    season: "2026-27",
    active: true,
    code: id.slice(0, 2).toUpperCase(),
    flag: id,
    cutLines: [],
    defaultView: "main",
  };
  return roundInterest === undefined ? base : { ...base, roundInterest };
}

function match(id: string): Match {
  return {
    id,
    competitionId: "x",
    kickoffUtc: "2026-11-28T20:00:00Z",
    status: "SCHEDULED",
    home: { id: "a", name: "a" },
    away: { id: "b", name: "b" },
    importance: 0,
    source: "test",
  };
}

function phase(competitionId: string, round: Phase["round"], matches: Match[]): Phase {
  const base: Phase = { competitionId, order: 1, name: "Phase", kind: "ties", matches };
  return round === undefined ? base : { ...base, round };
}

describe("parseRoundTiers", () => {
  it("reads a valid choice", () => {
    const raw = JSON.stringify({ libertadores: { final: "main", "semi-final": "secondary" } });
    expect(parseRoundTiers(raw)).toEqual({
      libertadores: { final: "main", "semi-final": "secondary" },
    });
  });

  it("keeps an empty competition: all its rounds were turned off", () => {
    expect(parseRoundTiers('{"libertadores":{}}')).toEqual({ libertadores: {} });
  });

  it("keeps any round id with a valid tier, drops bad tiers and non-object entries", () => {
    const raw = JSON.stringify({
      a: { final: "main", "third-place": "main", playoff: "none", "round-of-16": 3 },
      b: "x",
      c: ["final"],
    });
    expect(parseRoundTiers(raw)).toEqual({ a: { final: "main", "third-place": "main" } });
  });

  it("gives null for nothing, broken JSON and non-objects", () => {
    expect(parseRoundTiers(null)).toBeNull();
    expect(parseRoundTiers("{nope")).toBeNull();
    expect(parseRoundTiers("[1]")).toBeNull();
    expect(parseRoundTiers('"x"')).toBeNull();
  });
});

describe("effectiveRoundTiers", () => {
  const competitions = [
    competition("libertadores", "cup", "A", { final: "main" }),
    competition("premier-league", "league", "A"),
  ];

  it("uses each competition's defaults when nothing is stored", () => {
    expect(effectiveRoundTiers(null, competitions)).toEqual({ libertadores: { final: "main" } });
  });

  it("keeps the defaults of a competition the owner has not set", () => {
    expect(effectiveRoundTiers({}, competitions)).toEqual({ libertadores: { final: "main" } });
  });

  it("replaces a competition's defaults with the stored choice, even an empty one", () => {
    expect(effectiveRoundTiers({ libertadores: {} }, competitions)).toEqual({ libertadores: {} });
  });
});

describe("roundTierOf and setRoundTier", () => {
  const tiers = { libertadores: { final: "main" as const } };

  it("reads a round, and none for one not listed", () => {
    expect(roundTierOf(tiers, "libertadores", "final")).toBe("main");
    expect(roundTierOf(tiers, "libertadores", "semi-final")).toBe("none");
    expect(roundTierOf(tiers, "other", "final")).toBe("none");
  });

  it("returns a changed copy and leaves the original alone", () => {
    const next = setRoundTier(tiers, "libertadores", "semi-final", "secondary");
    expect(next).toEqual({ libertadores: { final: "main", "semi-final": "secondary" } });
    expect(tiers).toEqual({ libertadores: { final: "main" } });
  });

  it("none removes the round, and a new competition is added", () => {
    expect(setRoundTier(tiers, "libertadores", "final", "none")).toEqual({ libertadores: {} });
    expect(setRoundTier(tiers, "europa-league", "final", "main")).toEqual({
      libertadores: { final: "main" },
      "europa-league": { final: "main" },
    });
  });
});

describe("roundMatches", () => {
  const phases = [
    phase("libertadores", "final", [match("final")]),
    phase("libertadores", "semi-final", [match("semi1"), match("semi2")]),
    phase("libertadores", "quarter-final", [match("quarter")]),
    phase("libertadores", undefined, [match("group")]),
    phase("europa-league", "final", [match("uel-final")]),
  ];
  const tiers = { libertadores: { final: "main" as const, "semi-final": "secondary" as const } };

  it("collects match ids by the tier of their phase's round, per competition", () => {
    const result = roundMatches(phases, [], tiers);
    expect([...result.main]).toEqual(["final"]);
    expect([...result.secondary]).toEqual(["semi1", "semi2"]);
  });

  it("is empty with no choice", () => {
    const result = roundMatches(phases, [], {});
    expect(result.main.size).toBe(0);
    expect(result.secondary.size).toBe(0);
  });
});

describe("roundMatches, the group stage", () => {
  function inRound(id: string, competitionId: string, round: string | undefined): Match {
    const base = { ...match(id), competitionId };
    return round === undefined ? base : { ...base, round };
  }
  const phases: Phase[] = [
    { competitionId: "ucl", order: 1, name: "League Phase", kind: "table", matches: [] },
    { competitionId: "ucl", order: 2, name: "Final", kind: "ties", round: "final", matches: [] },
    { competitionId: "uel", order: 1, name: "League Phase", kind: "table", matches: [] },
  ];
  const matches = [
    inRound("ucl-lp", "ucl", "League Phase"),
    inRound("ucl-final", "ucl", "Final"),
    inRound("ucl-none", "ucl", undefined),
    inRound("uel-lp", "uel", "League Phase"),
    inRound("other-lp", "libertadores", "League Phase"),
  ];

  it("picks a competition's matches whose round is the name of its table phase", () => {
    const result = roundMatches(phases, matches, { ucl: { "group-stage": "secondary" } });
    expect([...result.secondary]).toEqual(["ucl-lp"]);
    expect(result.main.size).toBe(0);
  });

  it("uses the tier set for group-stage, per competition", () => {
    const result = roundMatches(phases, matches, {
      ucl: { "group-stage": "main" },
      uel: { "group-stage": "secondary" },
    });
    expect([...result.main]).toEqual(["ucl-lp"]);
    expect([...result.secondary]).toEqual(["uel-lp"]);
  });
});

describe("offeredRounds and offeredCompetitions", () => {
  const phases = [
    phase("libertadores", "semi-final", []),
    phase("libertadores", "round-of-16", []),
    phase("libertadores", undefined, []),
  ];

  it("lists the competition's rounds in their order, then extras, shared ones in playing order", () => {
    const lib = competition("libertadores", "cup", "A", { final: "main", "semi-final": "main" });
    expect(offeredRounds(lib, phases).map((r) => r.id)).toEqual([
      "round-of-16",
      "semi-final",
      "final",
    ]);
  });

  it("uses rounds as given, and adds a phase round it leaves out", () => {
    const cup: Competition = {
      ...competition("taca", "cup", "A"),
      rounds: [
        { id: "first-round", name: "First Round" },
        { id: "final", name: "Final" },
      ],
    };
    const result = offeredRounds(cup, [phase("taca", "semi-final", [])]);
    expect(result.map((r) => r.id)).toEqual(["first-round", "final", "semi-final"]);
  });

  it("names an extra round from its phase, or the shared name, once", () => {
    const lib = competition("lib", "cup", "A", { final: "main" });
    const named = { ...phase("lib", "final", []), name: "The Final" };
    expect(offeredRounds(lib, [named])).toEqual([{ id: "final", name: "Final" }]);
    expect(offeredRounds(competition("lib", "cup", "A"), [named])).toEqual([
      { id: "final", name: "The Final" },
    ]);
  });

  it("offers the group stage first when the competition has a table phase, named after it", () => {
    const lib = competition("lib", "cup", "A", { final: "main" });
    const table: Phase = {
      competitionId: "lib",
      order: 1,
      name: "League Phase",
      kind: "table",
      matches: [],
    };
    expect(offeredRounds(lib, [phase("lib", "semi-final", []), table])).toEqual([
      { id: "group-stage", name: "League Phase" },
      { id: "semi-final", name: "Phase" },
      { id: "final", name: "Final" },
    ]);
  });

  it("offers the group stage, named Group, when only the defaults set it", () => {
    const cup = competition("euros", "tournament", "N", { "group-stage": "main", final: "main" });
    expect(offeredRounds(cup, []).map((r) => r.id)).toEqual(["group-stage", "final"]);
    expect(offeredRounds(cup, [])[0]?.name).toBe("Group");
  });

  it("offers cups and tournaments of every tier with a round, in snapshot order", () => {
    const competitions = [
      competition("premier-league", "league", "A", { final: "main" }),
      competition("libertadores", "cup", "A"),
      competition("world-cup", "tournament", "A", { final: "main" }),
      competition("fa-cup", "cup", "N", { final: "main" }),
      competition("europa-league", "cup", "B"),
    ];
    expect(offeredCompetitions(competitions, phases).map((c) => c.id)).toEqual([
      "libertadores",
      "world-cup",
      "fa-cup",
    ]);
  });

  it("leaves out a noCard competition", () => {
    const friendlies: Competition = {
      ...competition("libertadores", "cup", "A", { final: "main" }),
      noCard: true,
    };
    expect(offeredCompetitions([friendlies], phases)).toEqual([]);
  });
});

describe("groupOfferedCompetitions", () => {
  function flagged(c: Competition, flag: string, hostId?: string): Competition {
    const base = { ...c, flag };
    return hostId === undefined ? base : { ...base, hostId };
  }
  const all = [
    flagged(competition("liga", "league", "A"), "pt"),
    flagged(competition("premier", "league", "A"), "gb-eng"),
    flagged(competition("other-league", "league", "B"), "de"),
    flagged(competition("libertadores", "cup", "A"), "conmebol"),
    flagged(competition("taca", "cup", "A"), "pt", "liga"),
    flagged(competition("fa-cup", "cup", "A"), "gb-eng", "premier"),
    flagged(competition("ucl", "cup", "A"), "eu-ucl"),
    flagged(competition("world-cup", "tournament", "A"), "world"),
  ];
  const offered = all.filter((c) => c.type !== "league");

  it("puts UEFA first, then host countries in league order, then CONMEBOL, then the rest", () => {
    const groups = groupOfferedCompetitions(offered, all);
    expect(groups.map((g) => g.key)).toEqual(["uefa", "liga", "premier", "conmebol", "other"]);
    expect(groups[1]?.flag).toBe("pt");
    expect(groups[1]?.competitions.map((c) => c.id)).toEqual(["taca"]);
    expect(groups[4]?.competitions.map((c) => c.id)).toEqual(["world-cup"]);
  });

  it("puts tier N last, in its own group, even with an eu flag", () => {
    const nations = flagged(competition("nations-league", "tournament", "N"), "eu");
    const groups = groupOfferedCompetitions([...offered, nations], all);
    expect(groups.map((g) => g.key)).toEqual([
      "uefa",
      "liga",
      "premier",
      "conmebol",
      "other",
      "national",
    ]);
    expect(groups[0]?.competitions.map((c) => c.id)).toEqual(["ucl"]);
    expect(groups[5]?.kind).toBe("national");
    expect(groups[5]?.competitions.map((c) => c.id)).toEqual(["nations-league"]);
  });

  it("leaves out empty groups", () => {
    const groups = groupOfferedCompetitions([offered[0] as Competition], all);
    expect(groups.map((g) => g.key)).toEqual(["conmebol"]);
  });
});
