import { describe, expect, it } from "vitest";
import { rollbackKey } from "./r2.js";

describe("rollbackKey", () => {
  it("is the checkedUtc with colons replaced, under snapshots/", () => {
    expect(rollbackKey("2026-11-28T14:17:03Z")).toBe("snapshots/2026-11-28T14-17-03Z.json");
  });
});
