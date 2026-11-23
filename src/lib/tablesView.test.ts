import { describe, expect, it } from "vitest";
import type { Competition, TablesView } from "../model.js";
import {
  miniColumnCount,
  parseLegacyHidden,
  parseOverrides,
  parseView,
  splitForView,
  stackMinis,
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
const uel = competition("uel", "A", "secondary");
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

  it("splits Tier A from the rest, in config order", () => {
    expect(splitForView(all, {}, "secondary")).toEqual({ full: [uel], minis: [eredivisie] });
    expect(splitForView(all, {}, "main")).toEqual({ full: [premier], minis: [] });
  });

  it("follows the overrides", () => {
    const moved = { eredivisie: "main", "premier-league": "secondary" } as const;
    expect(splitForView(all, moved, "main")).toEqual({ full: [], minis: [eredivisie] });
    expect(splitForView(all, moved, "secondary").full).toEqual([premier, uel]);
  });

  it("lists national competitions only in the national view", () => {
    expect(splitForView(all, {}, "national").minis).toEqual([worldCup]);
    expect(splitForView(all, {}, "main").minis).toEqual([]);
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
