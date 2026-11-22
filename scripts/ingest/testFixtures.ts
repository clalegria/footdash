/**
 * Helpers for tests only: load a recorded ESPN response from tests/fixtures/espn/
 * and run it through the real normalizers. Never touches the network.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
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
    standings: standings.data.rows,
    leaders: leaders.data.leaders,
    teams: uniqueTeams([...standings.data.teams, ...board.data.teams, ...leaders.data.teams]),
  };
}
