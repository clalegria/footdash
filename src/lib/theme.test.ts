import { describe, expect, it } from "vitest";
import { DEFAULT_THEME, parseTheme, THEMES, toneOf } from "./theme.js";

describe("parseTheme", () => {
  it("accepts every known theme", () => {
    for (const theme of THEMES) {
      expect(parseTheme(theme)).toBe(theme);
    }
  });

  it("falls back to the default for anything else", () => {
    expect(parseTheme(null)).toBe(DEFAULT_THEME);
    expect(parseTheme("purple")).toBe(DEFAULT_THEME);
  });
});

describe("toneOf", () => {
  it("puts dark and dim in the dark family, the rest in light", () => {
    expect(toneOf("dark")).toBe("dark");
    expect(toneOf("dim")).toBe("dark");
    expect(toneOf("light")).toBe("light");
    expect(toneOf("blue")).toBe("light");
    expect(toneOf("sand")).toBe("light");
  });
});
