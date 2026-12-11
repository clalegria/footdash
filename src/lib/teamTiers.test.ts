import { describe, expect, it } from "vitest";
import type { Competition, StandingRow, Team } from "../model.js";
import {
  effectiveTiers,
  groupTeams,
  isCustomised,
  isYouthNational,
  parseTeamTiers,
  pickedTeams,
  searchTeams,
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
    { ...competition("cup", "B", "pt"), type: "cup" as const },
    competition("second", "B", "pt"),
  ];
  const standings = [
    row("liga", "porto"),
    row("liga", "benfica"),
    row("epl", "arsenal"),
    row("ucl", "porto"),
    row("ucl", "real"),
    row("cup", "lone"),
    row("second", "lone"),
  ];

  it("groups by national league of any tier (not cups), sorted by name, leftovers last", () => {
    const groups = groupTeams(teams, competitions, standings);
    expect(groups.map((g) => g.key)).toEqual(["liga", "epl", "second", "other"]);
    expect(groups[0]?.teams.map((t) => t.id)).toEqual(["benfica", "porto"]);
    expect(groups[2]?.teams.map((t) => t.id)).toEqual(["lone"]);
    expect(groups[3]?.teams.map((t) => t.id)).toEqual(["real"]);
  });

  it("lists a team once, in the first group it fits", () => {
    const again = [...standings, row("epl", "porto")];
    const groups = groupTeams(teams, competitions, again);
    expect(groups[1]?.teams.map((t) => t.id)).toEqual(["arsenal"]);
  });

  it("puts national teams in a group of their own, then the youth sides last, out of the clubs", () => {
    const nationals = [
      { ...team("spain", "Spain"), national: true },
      { ...team("belgium", "Belgium"), national: true },
      { ...team("spain-u21", "Spain U21"), national: true },
      { ...team("belgium-u19", "Belgium U19"), national: true },
    ];
    const groups = groupTeams([...teams, ...nationals], competitions, [
      ...standings,
      row("ucl", "spain"),
    ]);
    expect(groups.map((g) => g.key)).toEqual([
      "liga",
      "epl",
      "second",
      "other",
      "national",
      "youth",
    ]);
    expect(groups[3]?.teams.map((t) => t.id)).toEqual(["real"]);
    expect(groups[4]?.national).toBe(true);
    expect(groups[4]?.teams.map((t) => t.id)).toEqual(["belgium", "spain"]);
    expect(groups[5]?.youth).toBe(true);
    expect(groups[5]?.teams.map((t) => t.id)).toEqual(["belgium-u19", "spain-u21"]);
  });
});

describe("isYouthNational", () => {
  it("goes by the id, whatever the name", () => {
    expect(isYouthNational({ ...team("portugal-u21", "Portugal Sub-21"), national: true })).toBe(
      true,
    );
    expect(isYouthNational({ ...team("france-u23", "France"), national: true })).toBe(true);
    expect(isYouthNational({ ...team("portugal", "Portugal U21"), national: true })).toBe(false);
    expect(isYouthNational(team("porto-u19", "Porto B"))).toBe(false);
  });
});

describe("searchTeams", () => {
  const liga = competition("liga", "A", "pt");
  const groups = [
    {
      key: "liga",
      competition: liga,
      teams: [team("sporting", "Sporting CP"), team("porto", "Porto")],
    },
    {
      key: "other",
      teams: [team("atletico", "Atlético Madrid"), team("sportinghuelva", "Real Sporting")],
    },
  ];

  it("puts names starting with the search before names containing it, ignoring accents", () => {
    const ids = searchTeams(groups, "SPORT", 10).map((m) => m.team.id);
    expect(ids).toEqual(["sporting", "sportinghuelva"]);
    expect(searchTeams(groups, "atletico", 10).map((m) => m.team.id)).toEqual(["atletico"]);
  });

  it("keeps the group order within each rank", () => {
    const ids = searchTeams(groups, "po", 10).map((m) => m.team.id);
    expect(ids).toEqual(["porto", "sporting", "sportinghuelva"]);
  });

  it("carries the group's competition, absent for other", () => {
    const found = searchTeams(groups, "porto", 10);
    expect(found[0]?.competition).toBe(liga);
    const other = searchTeams(groups, "atletico", 10);
    expect(other[0]?.competition).toBeUndefined();
  });

  it("returns at most the limit, and nothing for an empty search", () => {
    const limit = 2;
    expect(searchTeams(groups, "po", limit)).toHaveLength(limit);
    expect(searchTeams(groups, "  ", limit)).toEqual([]);
  });
});

describe("pickedTeams", () => {
  it("sorts the picked teams A-Z and skips unknown ids", () => {
    const teams = [team("b", "Benfica"), team("a", "Arsenal"), team("c", "Chelsea")];
    expect(pickedTeams(teams, ["c", "a", "gone"]).map((t) => t.id)).toEqual(["a", "c"]);
  });
});

describe("isCustomised", () => {
  const snapshot = { favourites: ["a", "b"], follow: ["c"] };

  it("is false for the defaults, even in a different order", () => {
    expect(isCustomised({ main: ["b", "a"], secondary: ["c"] }, snapshot)).toBe(false);
  });

  it("is true when a pick changed", () => {
    expect(isCustomised({ main: ["a"], secondary: ["c", "b"] }, snapshot)).toBe(true);
    expect(isCustomised({ main: ["a", "b"], secondary: [] }, snapshot)).toBe(true);
  });
});
