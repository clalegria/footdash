import { describe, expect, it } from "vitest";
import { parseArgs, unknownIds } from "./args.js";

function data(argv: string[]) {
  const parsed = parseArgs(argv);
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.data;
}

function error(argv: string[]): string {
  const parsed = parseArgs(argv);
  if (parsed.ok) throw new Error("expected an error");
  return parsed.error;
}

describe("parseArgs", () => {
  it("is a full fetch with no arguments", () => {
    expect(data([])).toEqual({
      local: false,
      competitions: null,
      only: null,
      fullHistory: false,
    });
  });

  it("reads --local", () => {
    expect(data(["--local"]).local).toBe(true);
  });

  it("reads --competitions as a list, with a space or an equals sign", () => {
    expect(data(["--competitions", "a,b"]).competitions).toEqual(["a", "b"]);
    expect(data(["--competitions=a, b,"]).competitions).toEqual(["a", "b"]);
  });

  it("reads --only, alone or with --competitions", () => {
    expect(data(["--only", "goals"]).only).toBe("goals");
    expect(data(["--only", "highlights"]).only).toBe("highlights");
    expect(data(["--only=goals", "--competitions", "a"])).toEqual({
      local: false,
      competitions: ["a"],
      only: "goals",
      fullHistory: false,
    });
  });

  it("reads --full-history, alone or with --competitions", () => {
    expect(data(["--full-history"]).fullHistory).toBe(true);
    expect(data(["--full-history", "--competitions", "a"])).toEqual({
      local: false,
      competitions: ["a"],
      only: null,
      fullHistory: true,
    });
  });

  it("rejects --full-history with a value, --local or --only", () => {
    expect(error(["--full-history=x"])).toContain("takes no value");
    expect(error(["--full-history", "--local"])).toContain("--full-history");
    expect(error(["--full-history", "--only", "goals"])).toContain("--full-history");
  });

  it("ignores a lone --", () => {
    expect(data(["--", "--local"]).local).toBe(true);
  });

  it("rejects an unknown flag, naming it", () => {
    expect(error(["--fast"])).toContain("--fast");
  });

  it("rejects an unknown --only kind, listing the known ones", () => {
    const message = error(["--only", "weather"]);
    expect(message).toContain("weather");
    expect(message).toContain("goals");
  });

  it("rejects a flag with no value", () => {
    expect(error(["--competitions"])).toContain("needs a value");
    expect(error(["--only", "--local"])).toContain("needs a value");
    expect(error(["--competitions", ","])).toContain("at least one id");
  });

  it("rejects --local with --only or --competitions", () => {
    expect(error(["--local", "--only", "goals"])).toContain("--local");
    expect(error(["--local", "--competitions", "a"])).toContain("--local");
  });
});

describe("unknownIds", () => {
  it("lists the ids that are not known", () => {
    expect(unknownIds(["a", "x", "y"], ["a", "b"])).toEqual(["x", "y"]);
    expect(unknownIds(["a"], ["a"])).toEqual([]);
  });
});
