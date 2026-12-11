import { describe, expect, it } from "vitest";
import { SETTINGS_TABS, settingsSearch } from "./settingsTabs.js";

it("lists Display first, where /settings lands", () => {
  expect(SETTINGS_TABS[0]).toBe("display");
});

describe("settingsSearch", () => {
  it("keeps each known tab", () => {
    for (const tab of SETTINGS_TABS) {
      expect(settingsSearch({ tab })).toEqual({ tab });
    }
  });

  it("drops an unknown tab, so the page shows Display", () => {
    expect(settingsSearch({ tab: "nope" })).toEqual({});
    expect(settingsSearch({ tab: 3 })).toEqual({});
  });

  it("drops a missing tab", () => {
    expect(settingsSearch({})).toEqual({});
  });
});
