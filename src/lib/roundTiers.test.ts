import { describe, expect, it } from "vitest";
import type { Competition, Match, Phase } from "../model.js";
import {
  convertOldRoundTiers,
  effectiveRoundTiers,
  groupOfferedCompetitions,
  offeredCompetitions,
  offeredRounds,
  parseOldRoundTiers,
  parseRoundTiers,
  roundMatches,
  roundTierOf,
  setOnlyRoundTier,
  setRoundThreshold,
} from "./roundTiers.js";

function competition(
  id: string,
  type: Competition["type"],
  tier: Competition["tier"],
  roundThresholds?: Competition["roundThresholds"],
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
  return roundThresholds === undefined ? base : { ...base, roundThresholds };
}

/** A cup that offers exactly these rounds, in this order. */
function cupWith(
  id: string,
  roundIds: string[],
  thresholds?: Competition["roundThresholds"],
): Competition {
  const base = competition(id, "cup", "A", thresholds);
  return { ...base, rounds: roundIds.map((roundId) => ({ id: roundId, name: roundId })) };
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
    const raw = JSON.stringify({
      libertadores: { secondaryFrom: "round-of-16", mainFrom: "final" },
    });
    expect(parseRoundTiers(raw)).toEqual({
      libertadores: { secondaryFrom: "round-of-16", mainFrom: "final" },
    });
  });

  it("keeps an empty competition: both thresholds are off", () => {
    expect(parseRoundTiers('{"libertadores":{}}')).toEqual({ libertadores: {} });
  });

  it("drops thresholds that are not strings, unknown keys and non-object entries", () => {
    const raw = JSON.stringify({
      a: { mainFrom: "final", secondaryFrom: 3, other: "x" },
      b: "x",
      c: ["final"],
    });
    expect(parseRoundTiers(raw)).toEqual({ a: { mainFrom: "final" } });
  });

  it("gives null for nothing, broken JSON and non-objects", () => {
    expect(parseRoundTiers(null)).toBeNull();
    expect(parseRoundTiers("{nope")).toBeNull();
    expect(parseRoundTiers("[1]")).toBeNull();
    expect(parseRoundTiers('"x"')).toBeNull();
  });
});

describe("the move from per-round tiers", () => {
  const cups = [
    cupWith("lib", ["round-of-16", "quarter-final", "semi-final", "final"]),
    cupWith("taca", ["quarter-final", "semi-final", "final"]),
  ];

  it("parses the old shape: a tier per round, bad tiers dropped", () => {
    const raw = JSON.stringify({ lib: { final: "main", "semi-final": "none" }, x: "y" });
    expect(parseOldRoundTiers(raw)).toEqual({ lib: { final: "main" } });
    expect(parseOldRoundTiers(null)).toBeNull();
    expect(parseOldRoundTiers("[1]")).toBeNull();
  });

  it("takes the earliest round at each tier, in the competition's order", () => {
    const old = {
      lib: { final: "main", "semi-final": "main", "quarter-final": "secondary" },
      taca: { final: "main" },
    } as const;
    expect(convertOldRoundTiers(old, cups, [])).toEqual({
      lib: { secondaryFrom: "quarter-final", mainFrom: "semi-final" },
      taca: { mainFrom: "final" },
    });
  });

  it("turns an empty map into {}: everything was off", () => {
    expect(convertOldRoundTiers({ lib: {} }, cups, [])).toEqual({ lib: {} });
  });

  it("keeps a main round that comes before a secondary one; main still wins", () => {
    const old = { lib: { "semi-final": "main", final: "secondary" } } as const;
    const converted = convertOldRoundTiers(old, cups, []);
    expect(converted).toEqual({ lib: { secondaryFrom: "final", mainFrom: "semi-final" } });
    expect(roundTierOf(converted, cups[0] as Competition, [], "final")).toBe("main");
  });

  it("drops a competition the snapshot lacks and a round it does not offer", () => {
    const old = {
      gone: { final: "main" },
      taca: { "round-of-16": "main", final: "secondary" },
    } as const;
    expect(convertOldRoundTiers(old, cups, [])).toEqual({ taca: { secondaryFrom: "final" } });
  });
});

describe("effectiveRoundTiers", () => {
  const competitions = [
    competition("libertadores", "cup", "A", { mainFrom: "final" }),
    competition("premier-league", "league", "A"),
  ];

  it("uses each competition's defaults when nothing is stored", () => {
    expect(effectiveRoundTiers(null, competitions)).toEqual({
      libertadores: { mainFrom: "final" },
    });
  });

  it("keeps the defaults of a competition the owner has not set", () => {
    expect(effectiveRoundTiers({}, competitions)).toEqual({ libertadores: { mainFrom: "final" } });
  });

  it("replaces a competition's defaults with the stored choice, even an empty one", () => {
    expect(effectiveRoundTiers({ libertadores: {} }, competitions)).toEqual({ libertadores: {} });
  });
});

describe("roundTierOf and the setters", () => {
  const cup = cupWith("lib", ["round-of-16", "quarter-final", "semi-final", "final"]);
  const tierOf = (tiers: Parameters<typeof roundTierOf>[0], roundId: string) =>
    roundTierOf(tiers, cup, [], roundId);

  it("a round counts from its threshold on, main over secondary", () => {
    const tiers = { lib: { secondaryFrom: "quarter-final", mainFrom: "final" } };
    expect(tierOf(tiers, "round-of-16")).toBe("none");
    expect(tierOf(tiers, "quarter-final")).toBe("secondary");
    expect(tierOf(tiers, "semi-final")).toBe("secondary");
    expect(tierOf(tiers, "final")).toBe("main");
  });

  it("main wins where the thresholds overlap", () => {
    const tiers = { lib: { secondaryFrom: "round-of-16", mainFrom: "quarter-final" } };
    expect(tierOf(tiers, "round-of-16")).toBe("secondary");
    expect(tierOf(tiers, "semi-final")).toBe("main");
  });

  it("an off threshold counts nothing; a threshold the competition does not offer is off", () => {
    expect(tierOf({ lib: { mainFrom: "semi-final" } }, "quarter-final")).toBe("none");
    expect(tierOf({ lib: { secondaryFrom: "semi-final" } }, "final")).toBe("secondary");
    expect(tierOf({ lib: { secondaryFrom: "playoff", mainFrom: "final" } }, "semi-final")).toBe(
      "none",
    );
    expect(tierOf({ lib: {} }, "final")).toBe("none");
    expect(tierOf({}, "final")).toBe("none");
  });

  it("a round the competition does not offer is none", () => {
    expect(tierOf({ lib: { mainFrom: "round-of-16" } }, "playoff")).toBe("none");
  });

  it("setRoundThreshold returns a changed copy and leaves the original alone", () => {
    const tiers = { lib: { mainFrom: "final" } };
    const next = setRoundThreshold(tiers, "lib", "secondaryFrom", "semi-final");
    expect(next).toEqual({ lib: { mainFrom: "final", secondaryFrom: "semi-final" } });
    expect(tiers).toEqual({ lib: { mainFrom: "final" } });
  });

  it("null turns a threshold off, and a new competition is added", () => {
    const tiers = { lib: { mainFrom: "final" } };
    expect(setRoundThreshold(tiers, "lib", "mainFrom", null)).toEqual({ lib: {} });
    expect(setRoundThreshold(tiers, "uel", "mainFrom", "final")).toEqual({
      lib: { mainFrom: "final" },
      uel: { mainFrom: "final" },
    });
  });

  it("setOnlyRoundTier sets a single round to none, secondary or main", () => {
    const tiers = { lib: { mainFrom: "final" } };
    expect(setOnlyRoundTier(tiers, "lib", "final", "none")).toEqual({ lib: {} });
    expect(setOnlyRoundTier(tiers, "lib", "final", "secondary")).toEqual({
      lib: { secondaryFrom: "final" },
    });
    expect(setOnlyRoundTier({}, "lib", "final", "main")).toEqual({ lib: { mainFrom: "final" } });
  });
});

describe("roundMatches", () => {
  const competitions = [
    cupWith("libertadores", ["quarter-final", "semi-final", "final"]),
    cupWith("europa-league", ["final"]),
  ];
  const phases = [
    phase("libertadores", "final", [match("final")]),
    phase("libertadores", "semi-final", [match("semi1"), match("semi2")]),
    phase("libertadores", "quarter-final", [match("quarter")]),
    phase("libertadores", undefined, [match("group")]),
    phase("europa-league", "final", [match("uel-final")]),
  ];
  const tiers = { libertadores: { secondaryFrom: "semi-final", mainFrom: "final" } };

  it("collects match ids by the tier of their phase's round, per competition", () => {
    const result = roundMatches(competitions, phases, [], tiers);
    expect([...result.main]).toEqual(["final"]);
    expect([...result.secondary]).toEqual(["semi1", "semi2"]);
  });

  it("is empty with no choice", () => {
    const result = roundMatches(competitions, phases, [], {});
    expect(result.main.size).toBe(0);
    expect(result.secondary.size).toBe(0);
  });
});

describe("roundMatches, the group stage", () => {
  function inRound(id: string, competitionId: string, round: string | undefined): Match {
    const base = { ...match(id), competitionId };
    return round === undefined ? base : { ...base, round };
  }
  const competitions = [
    cupWith("ucl", ["playoff", "final"]),
    cupWith("uel", ["playoff", "final"]),
    cupWith("libertadores", ["final"]),
  ];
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
    const result = roundMatches(competitions, phases, matches, {
      ucl: { secondaryFrom: "group-stage", mainFrom: "final" },
    });
    expect([...result.secondary]).toEqual(["ucl-lp"]);
    expect(result.main.size).toBe(0);
  });

  it("uses the threshold set from group-stage, per competition", () => {
    const result = roundMatches(competitions, phases, matches, {
      ucl: { mainFrom: "group-stage" },
      uel: { secondaryFrom: "group-stage" },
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
    const lib = competition("libertadores", "cup", "A", {
      secondaryFrom: "semi-final",
      mainFrom: "final",
    });
    expect(offeredRounds(lib, phases).map((r) => r.id)).toEqual([
      "round-of-16",
      "semi-final",
      "final",
    ]);
  });

  it("sorts round-of-32 before round-of-16, and the 3rd-place and bronze matches before the final", () => {
    const cup = competition("world-cup", "tournament", "N", {
      secondaryFrom: "round-of-16",
      mainFrom: "gold-medal-match",
    });
    const extra = [
      phase("world-cup", "final", []),
      phase("world-cup", "bronze-medal-match", []),
      phase("world-cup", "3rd-place-match", []),
      phase("world-cup", "round-of-32", []),
    ];
    expect(offeredRounds(cup, extra).map((r) => r.id)).toEqual([
      "round-of-32",
      "round-of-16",
      "3rd-place-match",
      "bronze-medal-match",
      "final",
      "gold-medal-match",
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
    const lib = competition("lib", "cup", "A", { mainFrom: "final" });
    const named = { ...phase("lib", "final", []), name: "The Final" };
    expect(offeredRounds(lib, [named])).toEqual([{ id: "final", name: "Final" }]);
    expect(offeredRounds(competition("lib", "cup", "A"), [named])).toEqual([
      { id: "final", name: "The Final" },
    ]);
  });

  it("offers the group stage first when the competition has a table phase, named after it", () => {
    const lib = competition("lib", "cup", "A", { mainFrom: "final" });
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
    const cup = competition("euros", "tournament", "N", {
      secondaryFrom: "group-stage",
      mainFrom: "final",
    });
    expect(offeredRounds(cup, []).map((r) => r.id)).toEqual(["group-stage", "final"]);
    expect(offeredRounds(cup, [])[0]?.name).toBe("Group");
  });

  it("offers cups and tournaments of every tier with a round, in snapshot order", () => {
    const competitions = [
      competition("premier-league", "league", "A", { mainFrom: "final" }),
      competition("libertadores", "cup", "A"),
      competition("world-cup", "tournament", "A", { mainFrom: "final" }),
      competition("fa-cup", "cup", "N", { mainFrom: "final" }),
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
      ...competition("libertadores", "cup", "A", { mainFrom: "final" }),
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
