/**
 * ESPN's site API (no key): the only file of the ingest that talks to the network.
 * Per competition it fetches the scoreboard for every month from the season's
 * start (so form can be computed), the standings and the leaders, validates each
 * response and hands back the canonical model. A Tier C cup has no table and no form:
 * it fetches only the months of the active window (all months while it has no phases), and no
 * standings or leaders. Any failure comes back as a value.
 * A second function reads match summaries for the goals and assists of finished matches.
 */
import type { Goal, Match } from "../../../../src/model.js";
import type { CompetitionConfig } from "../../../lib/config.js";
import { httpGet, parseJson, sleep } from "../../../probe/http.js";
import { cupMonths, monthOf, monthsToFetch } from "../../months.js";
import { type TeamResolver, uniqueTeams } from "../../teamIdentity.js";
import type { Parsed, ProviderCompetition } from "../../types.js";
import {
  mergePhases,
  normalizeLeaders,
  normalizeScoreboard,
  normalizeStandings,
  normalizeSummaryGoals,
} from "./normalize.js";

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
 * months fetched run to now + futureDays; `pastDays` is how far back a Tier C cup goes once
 * it has phases; `fullHistory` (a Tier C cup with no phases yet) fetches from the season start.
 */
export async function fetchEspnCompetition(
  config: CompetitionConfig,
  now: Date,
  pastDays: number,
  futureDays: number,
  resolver: TeamResolver,
  fullHistory = false,
): Promise<Parsed<ProviderCompetition>> {
  const slug = config.providers.espn;
  if (slug === undefined) return { ok: false, error: "no ESPN slug in config" };

  // The current month first: its response tells us when the season started.
  const currentMonth = monthOf(now);
  const current = await getJson(`${SITE}/${slug}/scoreboard?dates=${currentMonth}`);
  if (!current.ok) return { ok: false, error: `scoreboard ${currentMonth}: ${current.error}` };
  const firstBoard = normalizeScoreboard(current.data, config.id, resolver, config.type);
  if (!firstBoard.ok) return firstBoard;
  const boards = [firstBoard.data];

  const matches: Match[] = [...firstBoard.data.matches];
  const matchTeams = [...firstBoard.data.teams];
  // A cup has no form to compute: the window's months, unless it still needs its earlier rounds.
  const isCup = config.tier === "C";
  const months = isCup
    ? cupMonths(firstBoard.data.seasonStartUtc, now, pastDays, futureDays, fullHistory)
    : monthsToFetch(firstBoard.data.seasonStartUtc, now, futureDays);
  const otherMonths = months.filter((month) => month !== currentMonth);
  for (const month of otherMonths) {
    const response = await getJson(`${SITE}/${slug}/scoreboard?dates=${month}`);
    if (!response.ok) return { ok: false, error: `scoreboard ${month}: ${response.error}` };
    const board = normalizeScoreboard(response.data, config.id, resolver, config.type);
    if (!board.ok) return board;
    boards.push(board.data);
    matches.push(...board.data.matches);
    matchTeams.push(...board.data.teams);
  }

  const phases = mergePhases(boards.map((board) => board.phases));

  // One match per ESPN event, oldest first.
  const matchesById = new Map<string, Match>();
  for (const match of matches) matchesById.set(match.id, match);
  const sortedMatches = [...matchesById.values()].sort((a, b) =>
    a.kickoffUtc.localeCompare(b.kickoffUtc),
  );

  if (isCup) {
    return {
      ok: true,
      data: {
        season: firstBoard.data.season,
        matches: sortedMatches,
        phases,
        standings: [],
        leaders: { competitionId: config.id, goals: [], assists: [] },
        teams: uniqueTeams(matchTeams),
      },
    };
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

  return {
    ok: true,
    data: {
      season: firstBoard.data.season,
      matches: sortedMatches,
      phases,
      standings: standings.data.rows,
      leaders: leaders.data.leaders,
      // Standings first: their team records are the fullest.
      teams: uniqueTeams([...standings.data.teams, ...matchTeams, ...leaders.data.teams]),
    },
  };
}

/** What `fetchEspnGoalDetails` brings back: goals by match id, and how many matches failed. */
export type GoalDetails = { goals: Map<string, Goal[]>; failed: number };

/**
 * One summary request per match (~450 KB each) for goals with assists. A match whose
 * request, JSON or goals fail is left out of `goals` and counted in `failed`: the
 * caller keeps what it had and the next run tries again. Never throws.
 */
export async function fetchEspnGoalDetails(slug: string, matches: Match[]): Promise<GoalDetails> {
  const goals = new Map<string, Goal[]>();
  let failed = 0;
  for (const match of matches) {
    try {
      const eventId = match.id.replace(/^espn-/, "");
      const response = await getJson(`${SITE}/${slug}/summary?event=${eventId}`);
      if (!response.ok) {
        failed += 1;
        continue;
      }
      const normalized = normalizeSummaryGoals(response.data, match);
      if (normalized.ok) goals.set(match.id, normalized.data);
      else failed += 1;
    } catch {
      failed += 1;
    }
  }
  return { goals, failed };
}
