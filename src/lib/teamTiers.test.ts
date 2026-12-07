import { describe, expect, it } from "vitest";
import type { Competition, StandingRow, Team } from "../model.js";
import {
  effectiveTiers,
  groupTeams,
  matchesSearch,
  parseTeamTiers,
  setTier,
  tierOf,
} from "./teamTiers.js";

function team(id: string, name: string): Team {
  return { id, name, shortName: name, abbreviation: id.slice(0, 3).toUpperCase(), links: {} };
}

function competition(id: string, tier: Competition["tier"], flag: string): Competition {
  return {
    id,
    name: id,
    tier,
    type: "league",
    season: "2026-27",
    active: true,
    code: id.slice(0, 2).toUpperCase(),
    flag,
    cutLines: [],
    defaultView: "main",
  };
}

function row(competitionId: string, teamId: string): StandingRow {
  return {
    competitionId,
    position: 1,
    teamId,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    gd: 0,
    points: 0,
    form: [],
  };
}

describe("parseTeamTiers", () => {
  it("reads a stored choice", () => {
    expect(parseTeamTiers('{"main":["a"],"secondary":["b","c"]}')).toEqual({
      main: ["a"],
      secondary: ["b", "c"],
    });
  });

  it("gives null for nothing stored, broken or foreign values", () => {
    expect(parseTeamTiers(null)).toBeNull();
    expect(parseTeamTiers("not json")).toBeNull();
    expect(parseTeamTiers("[1]")).toBeNull();
    expect(parseTeamTiers('{"main":["a"]}')).toBeNull();
  });

  it("drops non-strings and repeats", () => {
    expect(parseTeamTiers('{"main":["a",3,"a"],"secondary":[null,"b"]}')).toEqual({
      main: ["a"],
      secondary: ["b"],
    });
  });

  it("keeps a team in main when it is in both lists", () => {
    expect(parseTeamTiers('{"main":["a"],"secondary":["a","b"]}')).toEqual({
      main: ["a"],
      secondary: ["b"],
    });
  });
});

describe("effectiveTiers", () => {
  const snapshot = { favourites: ["a", "b"], follow: ["b", "c"] };

  it("uses the snapshot defaults when nothing is stored, main winning a clash", () => {
    expect(effectiveTiers(null, snapshot)).toEqual({ main: ["a", "b"], secondary: ["c"] });
  });

  it("uses the stored choice when there is one", () => {
    const stored = { main: ["x"], secondary: [] };
    expect(effectiveTiers(stored, snapshot)).toEqual(stored);
  });
});

describe("tierOf and setTier", () => {
  const tiers = { main: ["a"], secondary: ["b"] };

  it("reports where a team stands", () => {
    expect(tierOf(tiers, "a")).toBe("main");
    expect(tierOf(tiers, "b")).toBe("secondary");
    expect(tierOf(tiers, "z")).toBe("none");
  });

  it("moves a team without leaving it in two lists", () => {
    expect(setTier(tiers, "a", "secondary")).toEqual({ main: [], secondary: ["b", "a"] });
    expect(setTier(tiers, "b", "main")).toEqual({ main: ["a", "b"], secondary: [] });
    expect(setTier(tiers, "a", "none")).toEqual({ main: [], secondary: ["b"] });
  });
});

describe("groupTeams", () => {
  const teams = [
    team("porto", "Porto"),
    team("benfica", "Benfica"),
    team("arsenal", "Arsenal"),
    team("real", "Real Madrid"),
    team("lone", "Lonely FC"),
  ];
  const competitions = [
    competition("liga", "A", "pt"),
    competition("epl", "A", "gb-eng"),
    competition("ucl", "A", "eu"),
    competition("cup", "B", "pt"),
  ];
  const standings = [
    row("liga", "porto"),
    row("liga", "benfica"),
    row("epl", "arsenal"),
    row("ucl", "porto"),
    row("ucl", "real"),
    row("cup", "lone"),
  ];

  it("groups by tier-A national competition, sorted by name, leftovers last", () => {
    const groups = groupTeams(teams, competitions, standings);
    expect(groups.map((g) => g.key)).toEqual(["liga", "epl", "other"]);
    expect(groups[0]?.teams.map((t) => t.id)).toEqual(["benfica", "porto"]);
    expect(groups[2]?.teams.map((t) => t.id)).toEqual(["lone", "real"]);
  });

  it("lists a team once, in the first group it fits", () => {
    const again = [...standings, row("epl", "porto")];
    const groups = groupTeams(teams, competitions, again);
    expect(groups[1]?.teams.map((t) => t.id)).toEqual(["arsenal"]);
  });

  it("puts national teams in a group of their own, last, and keeps them out of the clubs", () => {
    const nationals = [
      { ...team("spain", "Spain"), national: true },
      { ...team("belgium", "Belgium"), national: true },
    ];
    const groups = groupTeams([...teams, ...nationals], competitions, [
      ...standings,
      row("ucl", "spain"),
    ]);
    expect(groups.map((g) => g.key)).toEqual(["liga", "epl", "other", "national"]);
    expect(groups[2]?.teams.map((t) => t.id)).toEqual(["lone", "real"]);
    expect(groups[3]?.national).toBe(true);
    expect(groups[3]?.teams.map((t) => t.id)).toEqual(["belgium", "spain"]);
  });
});

describe("matchesSearch", () => {
  const atletico = team("atletico", "Atlético Madrid");

  it("ignores case and accents", () => {
    expect(matchesSearch(atletico, "atletico")).toBe(true);
    expect(matchesSearch(atletico, "  MADRID ")).toBe(true);
    expect(matchesSearch(atletico, "porto")).toBe(false);
  });

  it("matches everyone for an empty search", () => {
    expect(matchesSearch(atletico, "")).toBe(true);
  });
});
