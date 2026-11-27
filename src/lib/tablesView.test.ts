import { describe, expect, it } from "vitest";
import type { Competition, Match, TablesView } from "../model.js";
import {
  calendarMatches,
  mainCount,
  miniColumnCount,
  orderCompetitions,
  parseLegacyHidden,
  parseOrder,
  parseOverrides,
  parseView,
  splitForView,
  stackMinis,
  swapInOrder,
  viewOf,
} from "./tablesView.js";

function competition(id: string, tier: Competition["tier"], defaultView: TablesView): Competition {
  return {
    id,
    name: id,
    tier,
    type: "league",
    season: "2026-27",
    active: true,
    code: id.slice(0, 2).toUpperCase(),
    cutLines: [],
    defaultView,
  };
}

const premier = competition("premier-league", "A", "main");
const uel: Competition = { ...competition("uel", "A", "secondary"), type: "cup" };
const eredivisie = competition("eredivisie", "B", "secondary");
const worldCup = competition("world-cup", "N", "national");

describe("parseView", () => {
  it("reads the three views", () => {
    expect(parseView("main")).toBe("main");
    expect(parseView("secondary")).toBe("secondary");
    expect(parseView("national")).toBe("national");
  });

  it("falls back to main", () => {
    expect(parseView(null)).toBe("main");
    expect(parseView("other")).toBe("main");
  });
});

describe("parseOverrides", () => {
  it("reads a stored map", () => {
    expect(parseOverrides('{"a":"main","b":"secondary"}')).toEqual({ a: "main", b: "secondary" });
  });

  it("gives {} for nothing, broken or foreign values", () => {
    expect(parseOverrides(null)).toEqual({});
    expect(parseOverrides("not json")).toEqual({});
    expect(parseOverrides('["a"]')).toEqual({});
  });

  it("drops entries that are not a known view", () => {
    expect(parseOverrides('{"a":"main","b":"national","c":3}')).toEqual({ a: "main" });
  });
});

describe("parseLegacyHidden", () => {
  it("turns hidden ids into secondary overrides", () => {
    expect(parseLegacyHidden('["la-liga",3,"serie-a"]')).toEqual({
      "la-liga": "secondary",
      "serie-a": "secondary",
    });
  });

  it("gives {} for nothing or broken values", () => {
    expect(parseLegacyHidden(null)).toEqual({});
    expect(parseLegacyHidden("{")).toEqual({});
    expect(parseLegacyHidden('{"a":1}')).toEqual({});
  });
});

describe("viewOf", () => {
  it("uses the default without an override", () => {
    expect(viewOf(premier, {})).toBe("main");
    expect(viewOf(uel, {})).toBe("secondary");
  });

  it("uses the override for club competitions", () => {
    expect(viewOf(premier, { "premier-league": "secondary" })).toBe("secondary");
    expect(viewOf(eredivisie, { eredivisie: "main" })).toBe("main");
  });

  it("never moves a national competition", () => {
    expect(viewOf(worldCup, { "world-cup": "main" })).toBe("national");
  });
});

describe("splitForView", () => {
  const all = [premier, uel, eredivisie, worldCup];

  it("makes secondary leagues mini cards and cups full columns, in config order", () => {
    expect(splitForView(all, {}, "secondary")).toEqual({ full: [uel], minis: [eredivisie] });
  });

  it("makes everything in the main view a full column", () => {
    expect(splitForView(all, {}, "main")).toEqual({ full: [premier], minis: [] });
  });

  it("follows the overrides: the view decides, not the tier", () => {
    const moved = { eredivisie: "main", "premier-league": "secondary" } as const;
    // A Tier B league moved to main is a full column; a Tier A league moved down is a mini.
    expect(splitForView(all, moved, "main")).toEqual({ full: [eredivisie], minis: [] });
    expect(splitForView(all, moved, "secondary")).toEqual({
      full: [uel],
      minis: [premier],
    });
  });

  it("lists national competitions as full columns, only in the national view", () => {
    expect(splitForView(all, {}, "national")).toEqual({ full: [worldCup], minis: [] });
    expect(splitForView(all, {}, "main").full).not.toContain(worldCup);
  });
});

describe("miniColumnCount", () => {
  it("is 0 without minis", () => {
    expect(miniColumnCount(2, 0)).toBe(0);
  });

  it("takes the 7 columns the full tables leave", () => {
    expect(miniColumnCount(2, 9)).toBe(5);
  });

  it("is never more than the number of minis", () => {
    expect(miniColumnCount(2, 3)).toBe(3);
  });

  it("is at least 1 even when the full tables fill 7", () => {
    expect(miniColumnCount(7, 2)).toBe(1);
  });
});

describe("stackMinis", () => {
  const minis = Array.from({ length: 9 }, (_, i) => competition(`c${i}`, "B", "secondary"));

  it("spreads 9 over 5 as 2,2,2,2,1", () => {
    expect(stackMinis(minis, 5).map((stack) => stack.length)).toEqual([2, 2, 2, 2, 1]);
  });

  it("keeps config order, column by column", () => {
    expect(stackMinis(minis, 5)[0]?.map((c) => c.id)).toEqual(["c0", "c1"]);
    expect(stackMinis(minis, 5)[4]?.map((c) => c.id)).toEqual(["c8"]);
  });

  it("gives no columns for 0", () => {
    expect(stackMinis(minis, 0)).toEqual([]);
  });
});

function match(id: string, competitionId: string, homeId: string, awayId: string): Match {
  return {
    id,
    competitionId,
    kickoffUtc: "2026-11-28T15:00:00Z",
    status: "SCHEDULED",
    home: { id: homeId, name: homeId },
    away: { id: awayId, name: awayId },
    importance: 0,
    source: "test",
  };
}

describe("calendarMatches", () => {
  const all = [premier, uel, eredivisie, worldCup];
  const inUel = match("m1", "uel", "x", "y");
  const inPremier = match("m2", "premier-league", "x", "y");
  const inEredivisie = match("m3", "eredivisie", "x", "y");
  const inWorldCup = match("m4", "world-cup", "x", "y");
  const ids = (list: Match[]) => list.map((m) => m.id);

  it("hides a match of a secondary competition", () => {
    expect(ids(calendarMatches([inUel], all, {}, [], null))).toEqual([]);
  });

  it("shows it when the home or away team is chosen", () => {
    const home = match("h", "uel", "porto", "y");
    const away = match("a", "uel", "x", "porto");
    expect(ids(calendarMatches([home, away], all, {}, ["porto"], null))).toEqual(["h", "a"]);
  });

  it("shows it for a secondary-tier chosen team too", () => {
    // The caller passes main and secondary tier ids together.
    const m = match("s", "uel", "x", "benfica");
    expect(ids(calendarMatches([m], all, {}, ["porto", "benfica"], null))).toEqual(["s"]);
  });

  it("shows it when the calendar is filtered to that competition", () => {
    expect(ids(calendarMatches([inUel], all, {}, [], "uel"))).toEqual(["m1"]);
  });

  it("does not show it when filtered to another competition", () => {
    expect(ids(calendarMatches([inUel], all, {}, [], "premier-league"))).toEqual([]);
  });

  it("keeps main and national matches", () => {
    expect(ids(calendarMatches([inPremier, inWorldCup], all, {}, [], null))).toEqual(["m2", "m4"]);
  });

  it("shows a Tier B league moved to main", () => {
    expect(ids(calendarMatches([inEredivisie], all, { eredivisie: "main" }, [], null))).toEqual([
      "m3",
    ]);
  });

  it("hides a Tier A league moved to secondary", () => {
    expect(
      ids(calendarMatches([inPremier], all, { "premier-league": "secondary" }, [], null)),
    ).toEqual([]);
  });
});

describe("mainCount", () => {
  const all = [premier, uel, eredivisie, worldCup];

  it("counts the competitions in the main view, national ones never", () => {
    expect(mainCount(all, {})).toBe(1);
  });

  it("follows the overrides", () => {
    expect(mainCount(all, { eredivisie: "main", "premier-league": "secondary" })).toBe(1);
    expect(mainCount(all, { eredivisie: "main", uel: "main" })).toBe(3);
  });
});

describe("parseOrder", () => {
  it("reads a list of ids", () => {
    expect(parseOrder('["a","b"]')).toEqual(["a", "b"]);
  });

  it("keeps only strings", () => {
    expect(parseOrder('["a",1,null,"b"]')).toEqual(["a", "b"]);
  });

  it("gives [] for null, a non-list or broken JSON", () => {
    expect(parseOrder(null)).toEqual([]);
    expect(parseOrder('{"a":1}')).toEqual([]);
    expect(parseOrder("not json")).toEqual([]);
  });
});

describe("orderCompetitions", () => {
  const all = [premier, uel, eredivisie, worldCup];

  it("puts the ordered ids first, then the rest in config order", () => {
    const ids = orderCompetitions(all, ["eredivisie", "premier-league"]).map((c) => c.id);
    expect(ids).toEqual(["eredivisie", "premier-league", "uel", "world-cup"]);
  });

  it("ignores unknown ids and repeats", () => {
    const ids = orderCompetitions(all, ["gone", "uel", "uel"]).map((c) => c.id);
    expect(ids).toEqual(["uel", "premier-league", "eredivisie", "world-cup"]);
  });

  it("keeps config order with no saved order", () => {
    expect(orderCompetitions(all, [])).toEqual(all);
  });
});

describe("swapInOrder", () => {
  const all = [premier, uel, eredivisie];

  it("swaps two ids in the full list", () => {
    expect(swapInOrder(all, "premier-league", "eredivisie")).toEqual([
      "eredivisie",
      "uel",
      "premier-league",
    ]);
  });

  it("changes nothing for an unknown id", () => {
    expect(swapInOrder(all, "premier-league", "gone")).toEqual(all.map((c) => c.id));
  });
});
