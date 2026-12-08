import { describe, expect, it } from "vitest";
import type { Competition, Match, TablesView } from "../model.js";
import {
  calendarMatches,
  LINES_PER_COLUMN,
  LINES_PER_COLUMN_COMPACT,
  lineColumnCount,
  mainCount,
  miniColumnCount,
  orderCompetitions,
  orderForMoveToMain,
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
    expect(parseView("feeds")).toBe("feeds");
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

  it("leaves out a noCard competition from every view", () => {
    const friendlies: Competition = { ...competition("friendlies", "N", "national"), noCard: true };
    const withFriendlies = [...all, friendlies];
    for (const view of ["main", "secondary", "national"] as const) {
      const split = splitForView(withFriendlies, {}, view, 7);
      const shown = [
        ...split.full,
        ...split.minis,
        ...split.lines,
        ...split.ageGroupFull,
        ...split.ageGroupLines,
        ...split.overflow,
      ];
      expect(shown.map((c) => c.id)).not.toContain("friendlies");
    }
    expect(mainCount([...withFriendlies], { friendlies: "main" })).toBe(mainCount(all, {}));
  });

  it("makes secondary leagues mini cards and cups full columns, in config order", () => {
    expect(splitForView(all, {}, "secondary", 7)).toEqual({
      full: [uel],
      minis: [eredivisie],
      lines: [],
      ageGroupFull: [],
      ageGroupLines: [],
      overflow: [],
    });
  });

  it("makes everything in the main view a full column", () => {
    expect(splitForView(all, {}, "main", 7)).toEqual({
      full: [premier],
      minis: [],
      lines: [],
      ageGroupFull: [],
      ageGroupLines: [],
      overflow: [],
    });
  });

  it("follows the overrides: the view decides, not the tier", () => {
    const moved = { eredivisie: "main", "premier-league": "secondary" } as const;
    // A Tier B league moved to main is a full column; a Tier A league moved down is a mini.
    expect(splitForView(all, moved, "main", 7)).toEqual({
      full: [eredivisie],
      minis: [],
      lines: [],
      ageGroupFull: [],
      ageGroupLines: [],
      overflow: [],
    });
    expect(splitForView(all, moved, "secondary", 7)).toEqual({
      full: [uel],
      minis: [premier],
      lines: [],
      ageGroupFull: [],
      ageGroupLines: [],
      overflow: [],
    });
  });

  it("lists active national competitions as full columns, only in the national view", () => {
    expect(splitForView(all, {}, "national", 7)).toEqual({
      full: [worldCup],
      minis: [],
      lines: [],
      ageGroupFull: [],
      ageGroupLines: [],
      overflow: [],
    });
    expect(splitForView(all, {}, "main", 7).full).not.toContain(worldCup);
  });

  it("gives inactive national competitions as lines, in order", () => {
    const euro: Competition = { ...competition("euro", "N", "national"), active: false };
    const nations: Competition = { ...competition("nations", "N", "national"), active: false };
    const split = splitForView([euro, worldCup, nations, premier], {}, "national", 7);
    expect(split.full).toEqual([worldCup]);
    expect(split.lines).toEqual([euro, nations]);
    // Other views never have lines.
    expect(splitForView([euro, premier], {}, "main", 7).lines).toEqual([]);
    expect(splitForView([euro, eredivisie], {}, "secondary", 7).lines).toEqual([]);
  });

  it("keeps an inactive national competition in progress as a full column", () => {
    const nations: Competition = {
      ...competition("nations", "N", "national"),
      active: false,
      inProgress: true,
    };
    const euro: Competition = { ...competition("euro", "N", "national"), active: false };
    const split = splitForView([euro, nations], {}, "national", 7);
    expect(split.full).toEqual([nations]);
    expect(split.lines).toEqual([euro]);
  });

  it("splits the national view into senior and age-group, active and lines, in the order given", () => {
    const young = (id: string, active: boolean): Competition => ({
      ...competition(id, "N", "national"),
      active,
      ageGroup: true,
    });
    const euro: Competition = { ...competition("euro", "N", "national"), active: false };
    const u21 = young("u21", true);
    const olympics = young("olympics", false);
    const u19 = young("u19", true);
    const split = splitForView([u19, euro, olympics, worldCup, u21, premier], {}, "national", 7);
    expect(split.full).toEqual([worldCup]);
    expect(split.lines).toEqual([euro]);
    expect(split.ageGroupFull).toEqual([u19, u21]);
    expect(split.ageGroupLines).toEqual([olympics]);
    // The other views have no age-group groups.
    expect(splitForView([u21, premier], {}, "main", 7).ageGroupFull).toEqual([]);
    expect(splitForView([u21, eredivisie], {}, "secondary", 7).ageGroupLines).toEqual([]);
  });

  describe("with more main competitions than columns", () => {
    const mains = Array.from({ length: 7 }, (_, i) => competition(`m${i}`, "A", "main"));
    const cup: Competition = { ...competition("cup", "A", "secondary"), type: "cup" };
    const league = competition("minor", "B", "secondary");
    const list = [...mains, cup, league];

    it("shows the first `columns` in main and overflows the rest", () => {
      const split = splitForView(list, {}, "main", 5);
      expect(split.full).toEqual(mains.slice(0, 5));
      expect(split.overflow).toEqual(mains.slice(5));
    });

    it("puts overflowed leagues first among the minis in secondary", () => {
      const split = splitForView(list, {}, "secondary", 5);
      expect(split.full).toEqual([cup]);
      expect(split.minis).toEqual([...mains.slice(5), league]);
      expect(split.overflow).toEqual(mains.slice(5));
    });

    it("keeps an overflowed cup a full column, first", () => {
      const mainCup: Competition = { ...competition("ucl", "A", "main"), type: "tournament" };
      const split = splitForView([...mains.slice(0, 5), mainCup, cup, league], {}, "secondary", 5);
      expect(split.full).toEqual([mainCup, cup]);
      expect(split.minis).toEqual([league]);
    });

    it("has no overflow when the columns fit every main competition", () => {
      expect(splitForView(list, {}, "main", 7).overflow).toEqual([]);
      expect(splitForView(list, {}, "secondary", 7).full).toEqual([cup]);
    });
  });
});

describe("lineColumnCount", () => {
  it("is 0 without lines", () => {
    expect(lineColumnCount(0, 16)).toBe(0);
  });

  it("needs one column up to the capacity, then one more per started column", () => {
    expect(lineColumnCount(1, 16)).toBe(1);
    expect(lineColumnCount(16, 16)).toBe(1);
    expect(lineColumnCount(17, 16)).toBe(2);
    expect(lineColumnCount(LINES_PER_COLUMN_COMPACT + 1, LINES_PER_COLUMN_COMPACT)).toBe(2);
    expect(lineColumnCount(LINES_PER_COLUMN, LINES_PER_COLUMN)).toBe(1);
  });

  it("deals into balanced columns with stackMinis", () => {
    const lines = Array.from({ length: 7 }, (_, i) => competition(`l${i}`, "N", "national"));
    const stacks = stackMinis(lines, lineColumnCount(lines.length, LINES_PER_COLUMN_COMPACT));
    expect(stacks.map((s) => s.length)).toEqual([3, 2, 2]);
  });
});

describe("miniColumnCount", () => {
  it("is 0 without minis", () => {
    expect(miniColumnCount(2, 0, 7)).toBe(0);
  });

  it("takes the columns the full tables leave", () => {
    expect(miniColumnCount(2, 9, 7)).toBe(5);
    expect(miniColumnCount(2, 9, 6)).toBe(4);
  });

  it("stacks 2 high in extra columns when stacks of 3 don't fit (the view scrolls)", () => {
    expect(miniColumnCount(2, 9, 4)).toBe(5);
    expect(miniColumnCount(4, 9, 5)).toBe(5);
  });

  it("is never more than the number of minis", () => {
    expect(miniColumnCount(2, 3, 7)).toBe(3);
  });

  it("is at least 1 even when the full tables fill the columns", () => {
    expect(miniColumnCount(7, 2, 7)).toBe(1);
    expect(miniColumnCount(5, 2, 3)).toBe(1);
  });
});

describe("orderForMoveToMain", () => {
  const a = competition("a", "A", "main");
  const b = competition("b", "A", "main");
  const c = competition("c", "A", "main");
  const d = competition("d", "B", "secondary");
  const e = competition("e", "B", "secondary");
  const ordered = [a, b, c, d, e];

  it("puts the moved competition just before the last shown main column", () => {
    // Main shows 3 (a, b, c); e becomes the third column and c drops to overflow.
    expect(orderForMoveToMain(ordered, {}, "e", 3)).toEqual(["a", "b", "e", "c", "d"]);
  });

  it("works when main already overflows", () => {
    expect(orderForMoveToMain(ordered, {}, "e", 2)).toEqual(["a", "e", "b", "c", "d"]);
  });

  it("leaves the order alone when main has room", () => {
    expect(orderForMoveToMain(ordered, {}, "e", 4)).toEqual(["a", "b", "c", "d", "e"]);
  });

  it("follows overrides when deciding what is in main", () => {
    // d was moved to main: main is a, b, c, d; e goes before the third (c).
    expect(orderForMoveToMain(ordered, { d: "main" }, "e", 3)).toEqual(["a", "b", "e", "c", "d"]);
  });

  it("ignores an unknown id", () => {
    expect(orderForMoveToMain(ordered, {}, "zzz", 3)).toEqual(["a", "b", "c", "d", "e"]);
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

  it("shows a match in a round counted as main or secondary", () => {
    expect(ids(calendarMatches([inUel], all, {}, [], null, new Set(["m1"])))).toEqual(["m1"]);
    expect(ids(calendarMatches([inUel], all, {}, [], null, new Set(["other"])))).toEqual([]);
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

  it("hides a national competition flagged calendarSecondary, unless a chosen team plays or it is filtered", () => {
    const youth: Competition = {
      ...competition("u21-euros", "N", "national"),
      calendarSecondary: true,
    };
    const inYouth = match("y1", "u21-euros", "x", "y");
    const withTeam = match("y2", "u21-euros", "portugal-u21", "y");
    const list = [inYouth, withTeam];
    expect(ids(calendarMatches(list, [youth], {}, [], null))).toEqual([]);
    expect(ids(calendarMatches(list, [youth], {}, ["portugal-u21"], null))).toEqual(["y2"]);
    expect(ids(calendarMatches(list, [youth], {}, [], "u21-euros"))).toEqual(["y1", "y2"]);
    expect(ids(calendarMatches(list, [youth], {}, [], null, new Set(["y1"])))).toEqual(["y1"]);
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

describe("a cup hosted by a league", () => {
  const faCup: Competition = {
    ...competition("fa-cup", "A", "main"),
    type: "cup",
    hostId: "premier-league",
  };
  const all = [premier, faCup, eredivisie];

  it("is no column, mini card or overflow", () => {
    const split = splitForView(all, {}, "main", 7);
    expect(split.full.map((c) => c.id)).toEqual(["premier-league"]);
    const secondary = splitForView(all, {}, "secondary", 7);
    expect(secondary.full).toEqual([]);
    expect(secondary.minis.map((c) => c.id)).toEqual(["eredivisie"]);
  });

  it("is not counted in main nor ordered", () => {
    expect(mainCount(all, {})).toBe(1);
    expect(orderCompetitions(all, ["fa-cup"]).map((c) => c.id)).toEqual([
      "premier-league",
      "eredivisie",
    ]);
  });

  it("is secondary in the calendar, even while its host is main", () => {
    const m = match("m1", "fa-cup", "x", "y");
    expect(calendarMatches([m], all, {}, [], null).map((x) => x.id)).toEqual([]);
    expect(
      calendarMatches([m], all, { "premier-league": "secondary" }, [], null).map((x) => x.id),
    ).toEqual([]);
  });

  it("shows in the calendar for a chosen team, a chosen round or its own filter", () => {
    const m = match("m1", "fa-cup", "x", "y");
    expect(calendarMatches([m], all, {}, ["x"], null).map((x) => x.id)).toEqual(["m1"]);
    expect(calendarMatches([m], all, {}, [], null, new Set(["m1"])).map((x) => x.id)).toEqual([
      "m1",
    ]);
    expect(calendarMatches([m], all, {}, [], "fa-cup").map((x) => x.id)).toEqual(["m1"]);
  });
});
