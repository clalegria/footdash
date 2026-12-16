/**
 * ESPN's site API (no key): the only file of the ingest that talks to the network.
 * Per competition it fetches the scoreboard for every month from the season's
 * start (so form can be computed), the standings and the leaders, validates each
 * response and hands back the canonical model. A Tier C cup has no table and no form:
 * it fetches only the months of the active window (all months while it has no phases), and no
 * standings or leaders. Any failure comes back as a value.
 * A competition with `card: false` (friendlies) is fetched like a Tier C cup, with no phases.
 * Two more read match summaries for the goals and assists of finished matches: one for the
 * week window's matches, one for the slow backfill of older matches.
 */
import type { Goal, Match, Phase, Team } from "../../../../src/model.js";
import type { CompetitionConfig } from "../../../lib/config.js";
import { httpGet, parseJson, sleep } from "../../../probe/http.js";
import {
  cupMonths,
  monthOf,
  monthsToFetch,
  nationalMonths,
  qualifyingMonths,
} from "../../months.js";
import { type TeamResolver, uniqueTeams } from "../../teamIdentity.js";
import type { Parsed, ProviderCompetition } from "../../types.js";
import {
  asQualifyingPhases,
  groupRoundsAsTables,
  joinQualifyingPhases,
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
/** ESPN's scoreboard returns at most 100 events unless told otherwise (a qualifying month can have 150). */
const SCOREBOARD_LIMIT = "limit=1000";

async function getJson(url: string): Promise<Parsed<unknown>> {
  const parsed = parseJson(await httpGet(url));
  await sleep(GAP_MS);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  return { ok: true, data: parsed.json };
}

/**
 * The qualifying competition's scoreboard: the current month first (calendar and season
 * start), then the months from its season start to the earlier of now + futureDays and the
 * end of its calendar. Matches carry the main competition's id. `data` is its season label
 * and merged phases, matches and teams; any failed request fails it.
 */
async function fetchQualifying(
  slug: string,
  config: CompetitionConfig,
  now: Date,
  futureDays: number,
  resolver: TeamResolver,
  currentMonth: string,
): Promise<Parsed<{ season: string; phases: Phase[]; matches: Match[]; teams: Team[] }>> {
  const current = await getJson(
    `${SITE}/${slug}/scoreboard?dates=${currentMonth}&${SCOREBOARD_LIMIT}`,
  );
  if (!current.ok)
    return { ok: false, error: `qualifying scoreboard ${currentMonth}: ${current.error}` };
  const first = normalizeScoreboard(current.data, config.id, resolver, config.type);
  if (!first.ok) return first;
  const boards = [first.data];
  const months = qualifyingMonths(
    first.data.seasonStartUtc,
    first.data.calendarEndUtc,
    now,
    futureDays,
  );
  for (const month of months.filter((m) => m !== currentMonth)) {
    const response = await getJson(`${SITE}/${slug}/scoreboard?dates=${month}&${SCOREBOARD_LIMIT}`);
    if (!response.ok)
      return { ok: false, error: `qualifying scoreboard ${month}: ${response.error}` };
    const board = normalizeScoreboard(response.data, config.id, resolver, config.type);
    if (!board.ok) return board;
    boards.push(board.data);
  }
  return {
    ok: true,
    data: {
      season: first.data.season,
      phases: mergePhases(boards.map((board) => board.phases)),
      matches: boards.flatMap((board) => board.matches),
      teams: boards.flatMap((board) => board.teams),
    },
  };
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
  const current = await getJson(
    `${SITE}/${slug}/scoreboard?dates=${currentMonth}&${SCOREBOARD_LIMIT}`,
  );
  if (!current.ok) return { ok: false, error: `scoreboard ${currentMonth}: ${current.error}` };
  const firstBoard = normalizeScoreboard(current.data, config.id, resolver, config.type);
  if (!firstBoard.ok) return firstBoard;
  const boards = [firstBoard.data];

  const matches: Match[] = [...firstBoard.data.matches];
  const matchTeams = [...firstBoard.data.teams];
  // A cup has no form to compute: the window's months, unless it still needs its earlier rounds.
  const noCard = config.card === false;
  const isCup = config.tier === "C" || noCard;
  // A Tier N season may be over: stop at the end of its calendar.
  let months: string[];
  if (isCup) {
    // Friendlies never have phases, so they would always look like they need their whole season.
    const wholeSeason = fullHistory && !noCard;
    months = cupMonths(
      firstBoard.data.seasonStartUtc,
      now,
      pastDays,
      futureDays,
      wholeSeason,
      firstBoard.data.calendarEndUtc,
    );
  } else if (config.tier === "N") {
    months = nationalMonths(
      firstBoard.data.seasonStartUtc,
      firstBoard.data.calendarEndUtc,
      firstBoard.data.calendarEntryEndsUtc,
      now,
      futureDays,
    );
  } else {
    months = monthsToFetch(firstBoard.data.seasonStartUtc, now, futureDays);
  }
  const otherMonths = months.filter((month) => month !== currentMonth);
  for (const month of otherMonths) {
    const response = await getJson(`${SITE}/${slug}/scoreboard?dates=${month}&${SCOREBOARD_LIMIT}`);
    if (!response.ok) return { ok: false, error: `scoreboard ${month}: ${response.error}` };
    const board = normalizeScoreboard(response.data, config.id, resolver, config.type);
    if (!board.ok) return board;
    boards.push(board.data);
    matches.push(...board.data.matches);
    matchTeams.push(...board.data.teams);
  }

  // Friendlies have no meaningful phases.
  let phases = noCard ? [] : mergePhases(boards.map((board) => board.phases));
  // Only national competitions: their qualifier group rounds can look like knockout rounds.
  if (config.tier === "N" && !noCard) phases = groupRoundsAsTables(phases);

  // UEFA qualifying joins as the first phases, when it is the same edition as the main board.
  const qualifyingSlug = config.providers.espn_qualifying;
  if (qualifyingSlug !== undefined) {
    const qualifying = await fetchQualifying(
      qualifyingSlug,
      config,
      now,
      futureDays,
      resolver,
      currentMonth,
    );
    if (!qualifying.ok) return qualifying;
    if (qualifying.data.season === firstBoard.data.season) {
      phases = joinQualifyingPhases(asQualifyingPhases(qualifying.data.phases), phases);
      matches.push(...qualifying.data.matches);
      matchTeams.push(...qualifying.data.teams);
    }
  }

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
  let standings = normalizeStandings(standingsResponse.data, config.id, resolver);
  // Some national competitions (OFC qualifiers) answer with no `children` at all: no tables,
  // not a failure. Any other bad answer still fails, keeping the last good tables.
  const noTables =
    typeof standingsResponse.data === "object" &&
    standingsResponse.data !== null &&
    !("children" in standingsResponse.data);
  if (!standings.ok && config.tier === "N" && noTables) {
    console.warn(`${config.id}: no ESPN standings (${standings.error})`);
    standings = { ok: true, data: { rows: [], teams: [] } };
  }
  if (!standings.ok) return standings;

  const statisticsResponse = await getJson(`${SITE}/${slug}/statistics`);
  if (!statisticsResponse.ok) {
    return { ok: false, error: `statistics: ${statisticsResponse.error}` };
  }
  let leaders = normalizeLeaders(statisticsResponse.data, config.id, resolver);
  // Some national competitions (Euro qualifiers) have no leaderboards: no leaders, not a failure.
  if (!leaders.ok && config.tier === "N") {
    console.warn(`${config.id}: no ESPN leaders (${leaders.error})`);
    leaders = {
      ok: true,
      data: { leaders: { competitionId: config.id, goals: [], assists: [] }, teams: [] },
    };
  }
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

/**
 * What `fetchEspnBackfill` brings back: goals by match id, the ids whose summary arrived but
 * could not be read, and whether it stopped early.
 */
export type BackfillResult = { goals: Map<string, Goal[]>; unreadable: string[]; stopped: boolean };

/**
 * The same summary request as `fetchEspnGoalDetails`, for older matches, with a longer
 * `gapMs` between calls. It stops at the first request that fails (a network error, a bad
 * status, a body that is not JSON): that is probably ESPN pushing back, and the rest waits
 * for the next run. A summary that arrives but does not read (its goals do not add up to the
 * score) goes in `unreadable` and the backfill carries on. Never throws.
 */
export async function fetchEspnBackfill(
  slug: string,
  matches: Match[],
  gapMs: number,
): Promise<BackfillResult> {
  const goals = new Map<string, Goal[]>();
  const unreadable: string[] = [];
  for (const match of matches) {
    try {
      const eventId = match.id.replace(/^espn-/, "");
      const parsed = parseJson(await httpGet(`${SITE}/${slug}/summary?event=${eventId}`));
      await sleep(gapMs);
      if (!parsed.ok) return { goals, unreadable, stopped: true };
      const normalized = normalizeSummaryGoals(parsed.json, match);
      if (normalized.ok) goals.set(match.id, normalized.data);
      else unreadable.push(match.id);
    } catch {
      return { goals, unreadable, stopped: true };
    }
  }
  return { goals, unreadable, stopped: false };
}
