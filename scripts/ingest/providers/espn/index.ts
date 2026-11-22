/**
 * ESPN's site API (no key): the only file of the ingest that talks to the network.
 * Per competition it fetches the scoreboard for every month from the season's
 * start (so form can be computed), the standings and the leaders, validates each
 * response and hands back the canonical model. Any failure comes back as a value.
 */
import type { Match } from "../../../../src/model.js";
import type { CompetitionConfig } from "../../../lib/config.js";
import { httpGet, parseJson, sleep } from "../../../probe/http.js";
import { monthOf, monthsToFetch } from "../../months.js";
import { type TeamResolver, uniqueTeams } from "../../teamIdentity.js";
import type { Parsed, ProviderCompetition } from "../../types.js";
import { normalizeLeaders, normalizeScoreboard, normalizeStandings } from "./normalize.js";

const SITE = "https://site.api.espn.com/apis/site/v2/sports/soccer";
const STANDINGS = "https://site.api.espn.com/apis/v2/sports/soccer";
/** Politeness gap between calls; ESPN publishes no limit. */
const GAP_MS = 300;

async function getJson(url: string): Promise<Parsed<unknown>> {
  const parsed = parseJson(await httpGet(url));
  await sleep(GAP_MS);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  return { ok: true, data: parsed.json };
}

/**
 * Fetches one competition. `futureDays` is how far ahead matches matter, so the
 * months fetched run to now + futureDays.
 */
export async function fetchEspnCompetition(
  config: CompetitionConfig,
  now: Date,
  futureDays: number,
  resolver: TeamResolver,
): Promise<Parsed<ProviderCompetition>> {
  const slug = config.providers.espn;
  if (slug === undefined) return { ok: false, error: "no ESPN slug in config" };

  // The current month first: its response tells us when the season started.
  const currentMonth = monthOf(now);
  const current = await getJson(`${SITE}/${slug}/scoreboard?dates=${currentMonth}`);
  if (!current.ok) return { ok: false, error: `scoreboard ${currentMonth}: ${current.error}` };
  const firstBoard = normalizeScoreboard(current.data, config.id, resolver);
  if (!firstBoard.ok) return firstBoard;

  const matches: Match[] = [...firstBoard.data.matches];
  const matchTeams = [...firstBoard.data.teams];
  const otherMonths = monthsToFetch(firstBoard.data.seasonStartUtc, now, futureDays).filter(
    (month) => month !== currentMonth,
  );
  for (const month of otherMonths) {
    const response = await getJson(`${SITE}/${slug}/scoreboard?dates=${month}`);
    if (!response.ok) return { ok: false, error: `scoreboard ${month}: ${response.error}` };
    const board = normalizeScoreboard(response.data, config.id, resolver);
    if (!board.ok) return board;
    matches.push(...board.data.matches);
    matchTeams.push(...board.data.teams);
  }

  const standingsResponse = await getJson(`${STANDINGS}/${slug}/standings`);
  if (!standingsResponse.ok) {
    return { ok: false, error: `standings: ${standingsResponse.error}` };
  }
  const standings = normalizeStandings(standingsResponse.data, config.id, resolver);
  if (!standings.ok) return standings;

  const statisticsResponse = await getJson(`${SITE}/${slug}/statistics`);
  if (!statisticsResponse.ok) {
    return { ok: false, error: `statistics: ${statisticsResponse.error}` };
  }
  const leaders = normalizeLeaders(statisticsResponse.data, config.id, resolver);
  if (!leaders.ok) return leaders;

  // One match per ESPN event, oldest first.
  const matchesById = new Map<string, Match>();
  for (const match of matches) matchesById.set(match.id, match);
  const sortedMatches = [...matchesById.values()].sort((a, b) =>
    a.kickoffUtc.localeCompare(b.kickoffUtc),
  );

  return {
    ok: true,
    data: {
      season: firstBoard.data.season,
      matches: sortedMatches,
      standings: standings.data.rows,
      leaders: leaders.data.leaders,
      // Standings first: their team records are the fullest.
      teams: uniqueTeams([...standings.data.teams, ...matchTeams, ...leaders.data.teams]),
    },
  };
}
