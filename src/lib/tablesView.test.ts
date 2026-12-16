import { describe, expect, it } from "vitest";
import type { Competition, Match, TablesView } from "../model.js";
import {
  calendarMatches,
  LINES_PER_COLUMN,
  LINES_PER_COLUMN_COMPACT,
  lineColumnCount,
  MAX_STACK,
  mainCount,
  miniColumnCount,
  orderCompetitions,
  parseOrder,
  parseOverrides,
  parseView,
  SCROLL_STACK,
  splitForView,
  stackFit,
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
      const split = splitForView(withFriendlies, {}, view);
      const shown = [
        ...split.full,
        ...split.minis,
        ...split.lines,
        ...split.ageGroupFull,
        ...split.ageGroupLines,
      ];
      expect(shown.map((c) => c.id)).not.toContain("friendlies");
    }
    expect(mainCount([...withFriendlies], { friendlies: "main" })).toBe(mainCount(all, {}));
  });

  it("makes secondary leagues mini cards and cups full columns, in config order", () => {
    expect(splitForView(all, {}, "secondary")).toEqual({
      full: [uel],
      minis: [eredivisie],
      lines: [],
      ageGroupFull: [],
      ageGroupLines: [],
    });
  });

  it("puts active occasional competitions first and inactive ones in lines, in the secondary view", () => {
    const cwc: Competition = {
      ...competition("cwc", "C", "secondary"),
      type: "cup",
      occasional: true,
    };
    const icc: Competition = {
      ...competition("icc", "C", "secondary"),
      type: "cup",
      occasional: true,
    };
    const idle: Competition = { ...cwc, active: false };
    const split = splitForView([uel, eredivisie, cwc, icc], {}, "secondary");
    expect(split.full).toEqual([cwc, icc, uel]);
    expect(split.minis).toEqual([eredivisie]);
    expect(split.lines).toEqual([]);
    const resting = splitForView(
      [uel, idle, eredivisie, { ...icc, active: false }],
      {},
      "secondary",
    );
    expect(resting.full).toEqual([uel]);
    expect(resting.lines.map((c) => c.id)).toEqual(["cwc", "icc"]);
    // inProgress is Tier N only: it does not make an occasional competition a column.
    expect(splitForView([{ ...idle, inProgress: true }], {}, "secondary").lines).toEqual([
      { ...idle, inProgress: true },
    ]);
  });

  it("treats an occasional competition moved to main as an ordinary column", () => {
    const idle: Competition = {
      ...competition("cwc", "C", "secondary"),
      type: "cup",
      occasional: true,
      active: false,
    };
    const split = splitForView([premier, idle], { cwc: "main" }, "main");
    expect(split.full).toEqual([premier, idle]);
    expect(split.lines).toEqual([]);
  });

  it("makes everything in the main view a full column", () => {
    expect(splitForView(all, {}, "main")).toEqual({
      full: [premier],
      minis: [],
      lines: [],
      ageGroupFull: [],
      ageGroupLines: [],
    });
  });

  it("follows the overrides: the view decides, not the tier", () => {
    const moved = { eredivisie: "main", "premier-league": "secondary" } as const;
    // A Tier B league moved to main is a full column; a Tier A league moved down is a mini.
    expect(splitForView(all, moved, "main")).toEqual({
      full: [eredivisie],
      minis: [],
      lines: [],
      ageGroupFull: [],
      ageGroupLines: [],
    });
    expect(splitForView(all, moved, "secondary")).toEqual({
      full: [uel],
      minis: [premier],
      lines: [],
      ageGroupFull: [],
      ageGroupLines: [],
    });
  });

  it("lists active national competitions as full columns, only in the national view", () => {
    expect(splitForView(all, {}, "national")).toEqual({
      full: [worldCup],
      minis: [],
      lines: [],
      ageGroupFull: [],
      ageGroupLines: [],
    });
    expect(splitForView(all, {}, "main").full).not.toContain(worldCup);
  });

  it("gives inactive national competitions as lines, in order", () => {
    const euro: Competition = { ...competition("euro", "N", "national"), active: false };
    const nations: Competition = { ...competition("nations", "N", "national"), active: false };
    const split = splitForView([euro, worldCup, nations, premier], {}, "national");
    expect(split.full).toEqual([worldCup]);
    expect(split.lines).toEqual([euro, nations]);
    // Other views never have lines.
    expect(splitForView([euro, premier], {}, "main").lines).toEqual([]);
    expect(splitForView([euro, eredivisie], {}, "secondary").lines).toEqual([]);
  });

  it("keeps an inactive national competition in progress as a full column", () => {
    const nations: Competition = {
      ...competition("nations", "N", "national"),
      active: false,
      inProgress: true,
    };
    const euro: Competition = { ...competition("euro", "N", "national"), active: false };
    const split = splitForView([euro, nations], {}, "national");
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
    const split = splitForView([u19, euro, olympics, worldCup, u21, premier], {}, "national");
    expect(split.full).toEqual([worldCup]);
    expect(split.lines).toEqual([euro]);
    expect(split.ageGroupFull).toEqual([u19, u21]);
    expect(split.ageGroupLines).toEqual([olympics]);
    // The other views have no age-group groups.
    expect(splitForView([u21, premier], {}, "main").ageGroupFull).toEqual([]);
    expect(splitForView([u21, eredivisie], {}, "secondary").ageGroupLines).toEqual([]);
  });

  describe("with many main competitions", () => {
    const mains = Array.from({ length: 7 }, (_, i) => competition(`m${i}`, "A", "main"));
    const cup: Competition = { ...competition("cup", "A", "secondary"), type: "cup" };
    const league = competition("minor", "B", "secondary");
    const list = [...mains, cup, league];

    it("shows every main competition in main, never overflowing into secondary", () => {
      expect(splitForView(list, {}, "main").full).toEqual(mains);
    });

    it("keeps main competitions out of secondary", () => {
      const split = splitForView(list, {}, "secondary");
      expect(split.full).toEqual([cup]);
      expect(split.minis).toEqual([league]);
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
    expect(miniColumnCount(2, 0, 7, MAX_STACK)).toBe(0);
  });

  it("takes the columns the full tables leave", () => {
    expect(miniColumnCount(2, 9, 7, MAX_STACK)).toBe(5);
    expect(miniColumnCount(2, 9, 6, MAX_STACK)).toBe(4);
  });

  it("stacks 2 high in extra columns when stacks of 3 do not fit (the view scrolls)", () => {
    expect(miniColumnCount(2, 9, 4, MAX_STACK)).toBe(5);
    expect(miniColumnCount(4, 9, 5, MAX_STACK)).toBe(5);
  });

  it("needs more columns when only 2 fit a column, and scrolls with stacks of 2", () => {
    expect(miniColumnCount(2, 9, 7, 2)).toBe(5);
    expect(miniColumnCount(2, 9, 6, 2)).toBe(5);
  });

  it("stacks 1 high when only 1 fits a column", () => {
    expect(miniColumnCount(2, 4, 8, 1)).toBe(4);
    expect(miniColumnCount(2, 4, 4, 1)).toBe(4);
  });

  it("is never more than the number of minis", () => {
    expect(miniColumnCount(2, 3, 7, MAX_STACK)).toBe(3);
  });

  it("is at least 1 even when the full tables fill the columns", () => {
    expect(miniColumnCount(7, 2, 7, MAX_STACK)).toBe(1);
    expect(miniColumnCount(5, 2, 3, MAX_STACK)).toBe(1);
  });
});

describe("stackFit", () => {
  it("counts the minis that fit with their gaps", () => {
    expect(stackFit(380, 183, 8)).toBe(2);
    expect(stackFit(390, 183, 8)).toBe(2);
    expect(stackFit(574, 183, 8)).toBe(3);
  });

  it("is at most MAX_STACK and at least 1", () => {
    expect(stackFit(2000, 183, 8)).toBe(MAX_STACK);
    expect(stackFit(100, 183, 8)).toBe(1);
  });

  it("gives SCROLL_STACK while the size is unknown", () => {
    expect(stackFit(0, 183, 8)).toBe(SCROLL_STACK);
    expect(stackFit(500, 0, 8)).toBe(SCROLL_STACK);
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

  it("is no column or mini card", () => {
    const split = splitForView(all, {}, "main");
    expect(split.full.map((c) => c.id)).toEqual(["premier-league"]);
    const secondary = splitForView(all, {}, "secondary");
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
