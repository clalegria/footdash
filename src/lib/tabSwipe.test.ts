import { describe, expect, it } from "vitest";
import { swipeTarget } from "./tabSwipe.js";

const tabs = ["table", "players", "matches"];

describe("swipeTarget", () => {
  it("swipe left goes to the next tab, right to the previous", () => {
    expect(swipeTarget(tabs, "players", -80, 5, null)).toBe("matches");
    expect(swipeTarget(tabs, "players", 80, -5, null)).toBe("table");
  });

  it("does not wrap at the ends", () => {
    expect(swipeTarget(tabs, "matches", -80, 0, null)).toBeNull();
    expect(swipeTarget(tabs, "table", 80, 0, null)).toBeNull();
  });

  it("ignores a short swipe", () => {
    expect(swipeTarget(tabs, "players", -49, 0, null)).toBeNull();
    expect(swipeTarget(tabs, "players", -50, 0, null)).toBe("matches");
  });

  it("ignores a mostly vertical drag", () => {
    expect(swipeTarget(tabs, "players", -80, 60, null)).toBeNull();
    expect(swipeTarget(tabs, "players", -80, 50, null)).toBe("matches");
  });

  it("does nothing with a single tab or an unknown current tab", () => {
    expect(swipeTarget(["table"], "table", -80, 0, null)).toBeNull();
    expect(swipeTarget(["table"], "table", 80, 0, null)).toBeNull();
    expect(swipeTarget(tabs, "nope", -80, 0, null)).toBeNull();
  });

  it("inside a sideways scroller, only switches from its edge", () => {
    const middle = { atStart: false, atEnd: false };
    const atStart = { atStart: true, atEnd: false };
    const atEnd = { atStart: false, atEnd: true };
    expect(swipeTarget(tabs, "players", -80, 0, middle)).toBeNull();
    expect(swipeTarget(tabs, "players", 80, 0, middle)).toBeNull();
    expect(swipeTarget(tabs, "players", -80, 0, atStart)).toBeNull();
    expect(swipeTarget(tabs, "players", -80, 0, atEnd)).toBe("matches");
    expect(swipeTarget(tabs, "players", 80, 0, atEnd)).toBeNull();
    expect(swipeTarget(tabs, "players", 80, 0, atStart)).toBe("table");
  });
});
