import { describe, expect, it } from "vitest";
import { ABOUT_TABS, aboutSearch } from "./aboutTabs.js";

describe("aboutSearch", () => {
  it("keeps each known tab", () => {
    for (const tab of ABOUT_TABS) {
      expect(aboutSearch({ tab })).toEqual({ tab });
    }
  });

  it("drops an unknown tab, so the page shows About", () => {
    expect(aboutSearch({ tab: "nope" })).toEqual({});
    expect(aboutSearch({ tab: 3 })).toEqual({});
  });

  it("drops a missing tab", () => {
    expect(aboutSearch({})).toEqual({});
  });
});
