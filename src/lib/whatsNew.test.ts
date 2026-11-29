import { describe, expect, it } from "vitest";
import { parseReleases, RELEASES } from "./whatsNew.js";

describe("parseReleases", () => {
  it("accepts entries newest first", () => {
    const releases = parseReleases([
      { date: "2026-11-29", items: [{ en: "b", pt: "b" }] },
      { date: "2026-11-28", items: [{ en: "a", pt: "a" }] },
    ]);
    expect(releases).toHaveLength(2);
  });

  it("rejects a day that is not real", () => {
    expect(() => parseReleases([{ date: "2026-02-30", items: [{ en: "a", pt: "a" }] }])).toThrow(
      /not valid/,
    );
  });

  it("rejects a bad date format and empty lines", () => {
    expect(() => parseReleases([{ date: "29/11/2026", items: [{ en: "a", pt: "a" }] }])).toThrow(
      /not valid/,
    );
    expect(() => parseReleases([{ date: "2026-11-29", items: [] }])).toThrow(/not valid/);
    expect(() => parseReleases([{ date: "2026-11-29", items: [{ en: "  ", pt: "a" }] }])).toThrow(
      /not valid/,
    );
  });

  it("rejects an item missing a language or with an extra key", () => {
    expect(() => parseReleases([{ date: "2026-11-29", items: [{ en: "a" }] }])).toThrow(
      /not valid/,
    );
    expect(() =>
      parseReleases([{ date: "2026-11-29", items: [{ en: "a", pt: "a", fr: "a" }] }]),
    ).toThrow(/not valid/);
  });

  it("rejects entries that are not newest first, or share a day", () => {
    expect(() =>
      parseReleases([
        { date: "2026-11-28", items: [{ en: "a", pt: "a" }] },
        { date: "2026-11-29", items: [{ en: "b", pt: "b" }] },
      ]),
    ).toThrow(/newest first/);
    expect(() =>
      parseReleases([
        { date: "2026-11-29", items: [{ en: "a", pt: "a" }] },
        { date: "2026-11-29", items: [{ en: "b", pt: "b" }] },
      ]),
    ).toThrow(/one entry per day/);
  });
});

describe("whatsNew.json", () => {
  it("loads and has entries", () => {
    expect(RELEASES.length).toBeGreaterThan(0);
  });
});
