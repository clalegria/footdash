/**
 * Helpers for tests only: load a recorded ESPN (or TheSportsDB) response from
 * tests/fixtures/ and run it through the real normalizers. Never touches the network.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Match } from "../../src/model.js";
import {
  mergePhases,
  normalizeLeaders,
  normalizeScoreboard,
  normalizeStandings,
} from "./providers/espn/normalize.js";
import { type TeamResolver, uniqueTeams } from "./teamIdentity.js";
import type { ProviderCompetition } from "./types.js";

const FIXTURE_DIR = join(import.meta.dirname, "..", "..", "tests", "fixtures", "espn");

/** The raw JSON of tests/fixtures/espn/<name>.json. */
export function loadEspnFixture(name: string): unknown {
  return JSON.parse(readFileSync(join(FIXTURE_DIR, `${name}.json`), "utf8"));
}

const TSDB_FIXTURE_DIR = join(import.meta.dirname, "..", "..", "tests", "fixtures", "thesportsdb");

/** The raw JSON of tests/fixtures/thesportsdb/<name>.json. */
export function loadTheSportsDbFixture(name: string): unknown {
  return JSON.parse(readFileSync(join(TSDB_FIXTURE_DIR, `${name}.json`), "utf8"));
}

/** What the ESPN provider would return for one competition, built from fixtures. */
export function providerCompetitionFromFixtures(
  competitionId: string,
  prefix: "por1" | "ucl",
  resolver: TeamResolver,
): ProviderCompetition {
  const board = normalizeScoreboard(
    loadEspnFixture(`${prefix}-scoreboard-202611`),
    competitionId,
    resolver,
  );
  const standings = normalizeStandings(
    loadEspnFixture(`${prefix}-standings`),
    competitionId,
    resolver,
  );
  const leaders = normalizeLeaders(
    loadEspnFixture(`${prefix}-statistics`),
    competitionId,
    resolver,
  );
  if (!board.ok || !standings.ok || !leaders.ok) {
    throw new Error(`fixtures for ${prefix} did not normalize`);
  }
  return {
    season: board.data.season,
    matches: board.data.matches,
    phases: board.data.phases,
    standings: standings.data.rows,
    leaders: leaders.data.leaders,
    teams: uniqueTeams([...standings.data.teams, ...board.data.teams, ...leaders.data.teams]),
  };
}

/**
 * What the ESPN provider would return for the Copa Libertadores (a cup with phases), from the
 * October and November scoreboards. There is no Libertadores table fixture: `withTable` borrows
 * the Primeira Liga rows, played games or not, so a table phase can be kept or dropped.
 */
export function libertadoresFromFixtures(
  resolver: TeamResolver,
  withTable: "played" | "unplayed" | "none",
): ProviderCompetition {
  const boards = ["202610", "202611"].map((month) => {
    const board = normalizeScoreboard(
      loadEspnFixture(`lib-scoreboard-${month}`),
      "libertadores",
      resolver,
    );
    if (!board.ok) throw new Error(board.error);
    return board.data;
  });
  const standings = normalizeStandings(loadEspnFixture("por1-standings"), "libertadores", resolver);
  if (!standings.ok) throw new Error(standings.error);
  const matches: Match[] = boards
    .flatMap((board) => board.matches)
    .sort((a, b) => a.kickoffUtc.localeCompare(b.kickoffUtc));
  const rows = standings.data.rows.map((row) =>
    withTable === "unplayed" ? { ...row, played: 0 } : row,
  );
  return {
    season: "2026",
    matches,
    phases: mergePhases(boards.map((board) => board.phases)),
    standings: withTable === "none" ? [] : rows,
    leaders: { competitionId: "libertadores", goals: [], assists: [] },
    teams: uniqueTeams([...boards.flatMap((board) => board.teams), ...standings.data.teams]),
  };
}
