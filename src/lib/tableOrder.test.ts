import { describe, expect, it } from "vitest";
import type { StandingRow } from "../model.js";
import { placeMovers } from "./tableOrder.js";

function rowOf(teamId: string, position: number, points: number, gd: number): StandingRow {
  return {
    competitionId: "liga",
    position,
    teamId,
    played: 10,
    won: 5,
    drawn: 3,
    lost: 2,
    gf: 10 + gd,
    ga: 10,
    gd,
    points,
    form: [],
  };
}

function idsOf(rows: StandingRow[]): string[] {
  return rows.map((row) => row.teamId);
}

describe("placeMovers", () => {
  it("keeps ESPN's order for teams that are not movers, though our sort disagrees", () => {
    // ESPN has b above c on 10 points; by goal difference c is ahead. Only d moves.
    const rows = [
      rowOf("a", 1, 12, 5),
      rowOf("b", 2, 10, 1),
      rowOf("c", 3, 10, 4),
      rowOf("d", 4, 3, -5),
    ];
    const out = placeMovers(rows, new Set(["d"]), undefined, []);
    expect(idsOf(out)).toEqual(["a", "b", "c", "d"]);
  });

  it("inserts a mover before the first row our sort ranks below it", () => {
    // d has 11 points: our sort puts it between a and b, so it goes before b.
    const rows = [
      rowOf("a", 1, 12, 5),
      rowOf("b", 2, 10, 1),
      rowOf("c", 3, 10, 4),
      rowOf("d", 4, 11, 0),
    ];
    const out = placeMovers(rows, new Set(["d"]), undefined, []);
    expect(idsOf(out)).toEqual(["a", "d", "b", "c"]);
  });

  it("returns a new array and leaves the rows and their positions alone", () => {
    const rows = [rowOf("a", 1, 5, 0), rowOf("b", 2, 9, 0)];
    const out = placeMovers(rows, new Set(["b"]), undefined, []);
    expect(idsOf(out)).toEqual(["b", "a"]);
    expect(idsOf(rows)).toEqual(["a", "b"]);
    expect(rows.map((row) => row.position)).toEqual([1, 2]);
  });
});
