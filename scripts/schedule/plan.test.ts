import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Match } from "../../src/model.js";
import {
  HIGHLIGHT_MAX_AGE_HOURS,
  HIGHLIGHT_MIN_AGE_HOURS,
  planRun,
  RESULT_MIN_AGE_HOURS,
} from "./plan.js";

const FIXTURE_PATH = join(
  import.meta.dirname,
  "..",
  "..",
  "tests",
  "fixtures",
  "schedule",
  "matches.json",
);
const fixture: Match[] = JSON.parse(readFileSync(FIXTURE_PATH, "utf8"));

const NOW = new Date("2026-11-22T12:00:00Z");
const HOUR_MS = 60 * 60 * 1000;
const PRIORITY = ["arsenal", "fc-porto"];
const COVERED = ["premier-league", "primeira-liga"];
// Every configured competition is in the snapshot, unless a test says otherwise.
const CONFIGURED = ["premier-league", "primeira-liga", "serie-a", "fa-cup"];

// fixture[0]: Arsenal - Chelsea (premier-league), fixture[1]: Brentford - Everton
// (premier-league), fixture[2]: FC Porto - Braga (primeira-liga), fixture[3]:
// Arsenal - Genoa (serie-a, no highlight channel).
function match(index: number, hoursAgo: number, changes: Partial<Match> = {}): Match {
  const base = fixture[index];
  if (base === undefined) throw new Error(`no fixture match ${index}`);
  const kickoffUtc = new Date(NOW.getTime() - hoursAgo * HOUR_MS).toISOString();
  return { ...base, kickoffUtc, ...changes };
}

function plan(matches: Match[], snapshotCompetitions: string[] = CONFIGURED) {
  return planRun({
    matches,
    priorityTeams: PRIORITY,
    highlightCompetitions: COVERED,
    configuredCompetitions: CONFIGURED,
    snapshotCompetitions,
    now: NOW,
  });
}

const withHighlight = { highlight: { url: "https://example.com/v", title: "t", channel: "c" } };

describe("planRun results", () => {
  it("is due at exactly the minimum age", () => {
    expect(plan([match(1, RESULT_MIN_AGE_HOURS)]).competitions).toEqual(["premier-league"]);
  });

  it("is not due just before the minimum age", () => {
    expect(plan([match(1, RESULT_MIN_AGE_HOURS - 0.01)]).competitions).toEqual([]);
  });

  it("is still due long after kickoff, so a missed run is caught by the next", () => {
    expect(plan([match(1, 30)]).competitions).toEqual(["premier-league"]);
  });

  it("is not due when the match is FINISHED", () => {
    expect(plan([match(1, 3, { status: "FINISHED" })]).competitions).toEqual([]);
  });

  it("ignores postponed and cancelled matches", () => {
    const result = plan([
      match(1, 3, { status: "POSTPONED" }),
      match(0, 3, { status: "CANCELLED" }),
    ]);
    expect(result.competitions).toEqual([]);
  });

  it("lists each competition once, sorted", () => {
    const result = plan([match(2, 3), match(1, 3), match(0, 4), match(3, 3)]);
    expect(result.competitions).toEqual(["premier-league", "primeira-liga", "serie-a"]);
  });

  it("explains the cause in one line", () => {
    const result = plan([match(0, 2.5)]);
    expect(result.reasons[0]).toBe(
      "premier-league: Arsenal - Chelsea kicked off 2h30 ago, not FINISHED in the snapshot",
    );
  });
});

describe("planRun highlights", () => {
  it("is not due for a non-priority match without a highlight", () => {
    const result = plan([match(1, 10, { status: "FINISHED" })]);
    expect(result.highlights).toBe(false);
  });

  it("is due for a priority match without a highlight inside the window", () => {
    const result = plan([match(0, 10, { status: "FINISHED" })]);
    expect(result.highlights).toBe(true);
    expect(result.competitions).toEqual([]);
  });

  it("checks the window edges", () => {
    const atMin = plan([match(0, HIGHLIGHT_MIN_AGE_HOURS, { status: "FINISHED" })]);
    const beforeMin = plan([match(0, HIGHLIGHT_MIN_AGE_HOURS - 0.01, { status: "FINISHED" })]);
    const atMax = plan([match(0, HIGHLIGHT_MAX_AGE_HOURS, { status: "FINISHED" })]);
    const pastMax = plan([match(0, HIGHLIGHT_MAX_AGE_HOURS + 0.01, { status: "FINISHED" })]);
    expect([atMin.highlights, beforeMin.highlights, atMax.highlights, pastMax.highlights]).toEqual([
      true,
      false,
      true,
      false,
    ]);
  });

  it("is not due when the match already has a highlight", () => {
    const result = plan([match(0, 10, { status: "FINISHED", ...withHighlight })]);
    expect(result.highlights).toBe(false);
  });

  it("is not due for a competition without a highlight channel", () => {
    const result = plan([match(3, 10, { status: "FINISHED" })]);
    expect(result.highlights).toBe(false);
  });

  it("is due whenever results are due", () => {
    // Non-priority match, so only the results rule can switch highlights on.
    const result = plan([match(1, 3)]);
    expect(result.competitions).toEqual(["premier-league"]);
    expect(result.highlights).toBe(true);
  });

  it("plans nothing for an empty snapshot", () => {
    expect(plan([])).toEqual({ competitions: [], highlights: false, reasons: [] });
  });
});

describe("planRun new competitions", () => {
  const withoutFaCup = ["premier-league", "primeira-liga", "serie-a"];

  it("is due when configured but not in the snapshot, with its reason", () => {
    const result = plan([], withoutFaCup);
    expect(result.competitions).toEqual(["fa-cup"]);
    expect(result.reasons).toContain("fa-cup: in config, not in the snapshot yet");
    expect(result.highlights).toBe(true);
  });

  it("is not due for a configured competition that is in the snapshot", () => {
    expect(plan([], CONFIGURED).competitions).toEqual([]);
  });

  it("ignores a snapshot competition that is no longer configured", () => {
    const result = plan([], [...CONFIGURED, "old-cup"]);
    expect(result.competitions).toEqual([]);
    expect(result.reasons).toEqual([]);
  });

  it("lists a missing competition once, sorted, with a due match", () => {
    const result = plan([match(1, 3), match(1, 4)], withoutFaCup);
    expect(result.competitions).toEqual(["fa-cup", "premier-league"]);
  });
});
