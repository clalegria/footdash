import { describe, expect, it } from "vitest";
import { parseHidden } from "./hiddenCompetitions.js";

describe("parseHidden", () => {
  it("reads a stored list of ids", () => {
    expect(parseHidden('["premier-league","la-liga"]')).toEqual(["premier-league", "la-liga"]);
  });

  it("gives an empty list for nothing stored", () => {
    expect(parseHidden(null)).toEqual([]);
  });

  it("gives an empty list for broken or foreign values", () => {
    expect(parseHidden("not json")).toEqual([]);
    expect(parseHidden('{"a":1}')).toEqual([]);
  });

  it("drops entries that are not strings", () => {
    expect(parseHidden('["a",3,null,"b"]')).toEqual(["a", "b"]);
  });
});
